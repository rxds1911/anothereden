import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import {
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
} from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_TAG_PATTERN = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi
const JAVASCRIPT_TYPES = new Set([
  'module',
  'text/javascript',
  'application/javascript',
])
const SOURCE_EXTENSIONS = new Set(['.html', '.vue'])
const ALWAYS_EXCLUDED_DIRECTORIES = new Set([
  '.git',
  '.superpowers',
  '.vite',
  'coverage',
  'dist',
  'node_modules',
])
const TEST_DIRECTORIES = new Set([
  '__tests__',
  'example',
  'examples',
  'fixture',
  'fixtures',
  'test',
  'tests',
])

function readAttribute(attributes, name) {
  const pattern = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    'i',
  )
  const match = attributes.match(pattern)
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null
}

function detectLanguage(attributes) {
  const language = readAttribute(attributes, 'lang')?.toLowerCase()
  if (language === 'ts' || language === 'typescript') return 'ts'
  if (language === 'tsx') return 'tsx'
  return 'js'
}

export function extractInlineScripts(source, relativePath) {
  const blocks = []
  let skippedExternal = 0
  let skippedNonJavaScript = 0

  for (const match of source.matchAll(SCRIPT_TAG_PATTERN)) {
    const [fullMatch, attributes, code] = match
    if (readAttribute(attributes, 'src') !== null) {
      skippedExternal += 1
      continue
    }

    const type = readAttribute(attributes, 'type')?.toLowerCase()
    if (type && !JAVASCRIPT_TYPES.has(type)) {
      skippedNonJavaScript += 1
      continue
    }
    if (!code.trim()) continue

    const contentStart = match.index + fullMatch.indexOf('>') + 1
    const precedingSource = source.slice(0, contentStart)
    const startLine = precedingSource.split('\n').length
    const lastNewline = precedingSource.lastIndexOf('\n')
    const startColumn = contentStart - lastNewline

    blocks.push({
      relativePath,
      index: blocks.length,
      language: detectLanguage(attributes),
      code,
      startLine,
      startColumn,
    })
  }

  return { blocks, skippedExternal, skippedNonJavaScript }
}

export function collectSourceFiles(root, includeTests = false) {
  const files = []

  function visit(directory) {
    const entries = readdirSync(directory, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name))

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const name = entry.name.toLowerCase()
        if (ALWAYS_EXCLUDED_DIRECTORIES.has(name)) continue
        if (!includeTests && TEST_DIRECTORIES.has(name)) continue
        visit(join(directory, entry.name))
        continue
      }

      if (entry.isFile() && SOURCE_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
        files.push(join(directory, entry.name))
      }
    }
  }

  visit(resolve(root))
  return files
}

function normalizePath(filePath) {
  const normalized = resolve(filePath)
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

export function writeScriptFixtures(blocks, tempRoot) {
  const fixtureRoot = join(tempRoot, 'extracted-scripts')
  mkdirSync(fixtureRoot, { recursive: true })

  const fixtureFiles = []
  const mapping = new Map()

  for (const block of blocks) {
    const safeSourceName = block.relativePath.replaceAll(/[\\/:*?"<>|]/g, '_')
    const sourceHash = createHash('sha256')
      .update(block.relativePath)
      .digest('hex')
      .slice(0, 10)
    const fixturePath = join(
      fixtureRoot,
      `${safeSourceName}.${sourceHash}.script-${block.index}.${block.language}`,
    )
    const prefix = '\n'.repeat(Math.max(0, block.startLine - 1))
      + ' '.repeat(Math.max(0, block.startColumn - 1))
    writeFileSync(fixturePath, prefix + block.code, 'utf8')
    fixtureFiles.push(fixturePath)
    mapping.set(normalizePath(fixturePath), {
      relativePath: block.relativePath,
      startLine: block.startLine,
      startColumn: block.startColumn,
      language: block.language,
      index: block.index,
    })
  }

  return { fixtureFiles, fixtureRoot, mapping }
}

export function rewriteFindings(findings, mapping) {
  return findings.map((finding) => {
    const target = finding.target || finding.file
    const source = mapping.get(normalizePath(target))
    if (!source) return finding

    return {
      ...finding,
      target: source.relativePath,
      file: source.relativePath,
      sourceType: 'html-vue-script',
    }
  })
}

export function parseCliArguments(argv) {
  const options = {
    root: process.cwd(),
    includeTests: false,
    deepsecPath: null,
    htmlReport: null,
  }
  let projectPathSeen = false

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--include-tests') {
      options.includeTests = true
      continue
    }
    if (argument === '--deepsec') {
      const value = argv[index + 1]
      if (!value) throw new Error('--deepsec 需要提供可执行文件路径')
      options.deepsecPath = value
      index += 1
      continue
    }
    if (argument === '--html-report') {
      const value = argv[index + 1]
      if (!value) throw new Error('--html-report 需要提供报告路径')
      options.htmlReport = resolve(value)
      index += 1
      continue
    }
    if (argument.startsWith('-')) {
      throw new Error(`未知参数: ${argument}`)
    }
    if (projectPathSeen) {
      throw new Error(`只能指定一个项目路径: ${argument}`)
    }
    options.root = resolve(argument)
    projectPathSeen = true
  }

  return options
}

export function defaultDeepSecPath() {
  const userProfile = process.env.USERPROFILE || homedir()
  const windowsPath = join(userProfile, '.local', 'deepsec', 'Scripts', 'deepsec.exe')
  return existsSync(windowsPath) ? windowsPath : 'deepsec'
}

function runDeepSec(target, reportPath, options = {}) {
  const command = options.deepsecPath || defaultDeepSecPath()
  const args = [
    'shield',
    'scan',
    target,
    '--layer',
    'all',
    '--no-remote-l3',
    '--format',
    'json',
    '--output',
    reportPath,
  ]
  if (options.includeTests) args.push('--include-tests')

  const result = spawnSync(command, args, {
    encoding: 'utf8',
    windowsHide: true,
  })

  if (result.error) {
    throw new Error(`无法启动 DeepSec: ${result.error.message}`)
  }
  if (!existsSync(reportPath)) {
    const details = (result.stderr || result.stdout || '').trim()
    throw new Error(`DeepSec 未生成 JSON 报告${details ? `: ${details}` : ''}`)
  }

  try {
    return JSON.parse(readFileSync(reportPath, 'utf8'))
  } catch (error) {
    throw new Error(`DeepSec JSON 报告无法解析: ${error.message}`)
  }
}

export function runNativeScan(root, options = {}) {
  const reportPath = join(options.tempRoot, 'native-scan.json')
  const report = runDeepSec(root, reportPath, options)
  return (report.findings || []).map((finding) => ({
    ...finding,
    sourceType: 'source',
  }))
}

export function collectProjectScripts(root, includeTests = false) {
  const blocks = []
  const skippedExternal = []
  const skippedNonJavaScript = []

  for (const filePath of collectSourceFiles(root, includeTests)) {
    const relativePath = relative(root, filePath).replaceAll('\\', '/')
    const extracted = extractInlineScripts(readFileSync(filePath, 'utf8'), relativePath)
    blocks.push(...extracted.blocks)
    if (extracted.skippedExternal) skippedExternal.push(relativePath)
    if (extracted.skippedNonJavaScript) skippedNonJavaScript.push(relativePath)
  }

  return { blocks, skippedExternal, skippedNonJavaScript }
}

export function runExtractedScan(root, tempRoot, options = {}) {
  const extracted = collectProjectScripts(root, Boolean(options.includeTests))
  if (extracted.blocks.length === 0) {
    return { findings: [], skippedExternal: extracted.skippedExternal, skippedNonJavaScript: extracted.skippedNonJavaScript, fixtureCount: 0 }
  }

  const { fixtureFiles, fixtureRoot, mapping } = writeScriptFixtures(extracted.blocks, tempRoot)
  const reportPath = join(tempRoot, 'extracted-scan.json')
  const report = runDeepSec(fixtureRoot, reportPath, {
    ...options,
    includeTests: true,
  })
  return {
    findings: rewriteFindings(report.findings || [], mapping),
    skippedExternal: extracted.skippedExternal,
    skippedNonJavaScript: extracted.skippedNonJavaScript,
    fixtureCount: fixtureFiles.length,
  }
}

export function normalizeFinding(finding, sourceType = finding.sourceType || 'source') {
  return {
    severity: finding.severity || 'unknown',
    sourceType,
    file: finding.file || finding.target || '',
    line: Number(finding.line || 0),
    column: Number(finding.column || 0),
    rule: finding.detection_rule || finding.rule || '',
    title: finding.title || finding.message || '',
    suggestion: finding.suggestion || '',
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

const SEVERITY_RANK = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
  unknown: 5,
}

function sourceTypeLabel(sourceType) {
  return sourceType === 'html-vue-script' ? 'HTML/Vue 内嵌脚本' : '项目源码'
}

export function renderHtmlReport(findings, metadata = {}) {
  const normalized = findings
    .map((finding) => normalizeFinding(finding))
    .sort((left, right) => (
      (SEVERITY_RANK[left.severity] ?? SEVERITY_RANK.unknown)
      - (SEVERITY_RANK[right.severity] ?? SEVERITY_RANK.unknown)
      || left.file.localeCompare(right.file)
      || left.line - right.line
    ))
  const generatedAt = metadata.generatedAt || new Date().toISOString()
  const sourceFileCount = Number(metadata.sourceFileCount || 0)
  const extractedScriptCount = Number(metadata.extractedScriptCount || 0)
  const root = metadata.root || ''
  const htmlVueFindingCount = normalized.filter(
    (finding) => finding.sourceType === 'html-vue-script',
  ).length
  const htmlVueCoverage = htmlVueFindingCount > 0
    ? `发现 ${htmlVueFindingCount} 个问题`
    : '未发现问题'

  const rows = normalized.length === 0
    ? '<tr><td colspan="6" class="empty">未发现安全问题</td></tr>'
    : normalized.map((finding) => `
      <tr>
        <td><span class="severity severity-${escapeHtml(finding.severity)}">${escapeHtml(finding.severity)}</span></td>
        <td>${escapeHtml(sourceTypeLabel(finding.sourceType))}</td>
        <td><code>${escapeHtml(finding.file)}:${finding.line}${finding.column ? `:${finding.column}` : ''}</code></td>
        <td><code>${escapeHtml(finding.rule)}</code></td>
        <td>${escapeHtml(finding.title)}</td>
        <td>${escapeHtml(finding.suggestion || '—')}</td>
      </tr>`).join('')

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>anothereden DeepSec 扫描报告</title>
  <style>
    :root { color-scheme: light; --ink: #20242b; --muted: #667085; --line: #d9dee7; --bg: #f5f7fa; --card: #fff; --accent: #8a5a00; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px; color: var(--ink); background: var(--bg); font: 14px/1.55 "Segoe UI", "Microsoft YaHei", sans-serif; }
    main { max-width: 1280px; margin: 0 auto; }
    h1 { margin: 0 0 8px; font-size: 28px; }
    .meta { color: var(--muted); margin-bottom: 24px; overflow-wrap: anywhere; }
    .summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 20px; }
    .metric { padding: 14px 16px; background: var(--card); border: 1px solid var(--line); border-radius: 10px; }
    .metric strong { display: block; font-size: 22px; }
    .coverage { margin: 0 0 20px; color: var(--muted); }
    .table-wrap { overflow-x: auto; background: var(--card); border: 1px solid var(--line); border-radius: 12px; }
    table { width: 100%; border-collapse: collapse; min-width: 980px; }
    th, td { padding: 12px 14px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--line); }
    th { background: #eef1f5; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; }
    tr:last-child td { border-bottom: 0; }
    code { font-family: Consolas, "SFMono-Regular", monospace; font-size: 12px; overflow-wrap: anywhere; }
    .severity { display: inline-block; min-width: 72px; padding: 2px 8px; border-radius: 999px; text-align: center; font-weight: 700; }
    .severity-critical, .severity-high { color: #8f1d1d; background: #ffe4e4; }
    .severity-medium { color: #7a4d00; background: #fff1c7; }
    .severity-low, .severity-info { color: #24527a; background: #e2f0ff; }
    .empty { padding: 28px; text-align: center; color: var(--muted); }
  </style>
</head>
<body>
  <main>
    <h1>anothereden DeepSec 扫描报告</h1>
    <div class="meta">
      <div>生成时间：${escapeHtml(generatedAt)}</div>
      <div>扫描目录：${escapeHtml(root)}</div>
    </div>
    <section class="summary">
      <div class="metric"><strong>${sourceFileCount}</strong> 个 HTML/Vue 文件</div>
      <div class="metric"><strong>${extractedScriptCount}</strong> 个内嵌脚本</div>
      <div class="metric"><strong>${normalized.length}</strong> 个发现</div>
    </section>
    <p class="coverage">HTML/Vue 内嵌脚本：已扫描 ${extractedScriptCount} 个，${htmlVueCoverage}</p>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>严重程度</th><th>来源</th><th>位置</th><th>规则</th><th>问题</th><th>建议</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </main>
</body>
</html>
`
}

function reportPathFor(options) {
  if (options.htmlReport) return options.htmlReport
  const reportDirectory = join(homedir(), '.local', 'deepsec-reports')
  const timestamp = new Date().toISOString().replaceAll(/[:.]/g, '-')
  return join(reportDirectory, `anothereden-html-vue-${timestamp}.html`)
}

function toReportPath(filePath, root) {
  return isAbsolute(filePath) ? relative(root, filePath).replaceAll('\\', '/') : filePath
}

export function writeHtmlReport(reportPath, html) {
  try {
    mkdirSync(dirname(reportPath), { recursive: true })
    writeFileSync(reportPath, html, 'utf8')
  } catch (error) {
    throw new Error(`无法写入 HTML 报告: ${error.message}`)
  }
}

export function runScan(options) {
  const root = resolve(options.root)
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`项目路径不存在或不是目录: ${root}`)
  }
  const tempRoot = mkdtempSync(join(tmpdir(), 'anothereden-deepsec-'))

  try {
    const nativeFindings = runNativeScan(root, {
      deepsecPath: options.deepsecPath,
      includeTests: options.includeTests,
      tempRoot,
    })
    const extracted = runExtractedScan(root, tempRoot, {
      deepsecPath: options.deepsecPath,
      includeTests: options.includeTests,
    })
    const findings = [
      ...nativeFindings,
      ...extracted.findings,
    ].map((finding) => normalizeFinding({
      ...finding,
      file: toReportPath(finding.file || finding.target, root),
    }, finding.sourceType))

    const htmlReport = reportPathFor(options)
    const rendered = renderHtmlReport(findings, {
      root,
      sourceFileCount: collectSourceFiles(root, options.includeTests).length,
      extractedScriptCount: extracted.fixtureCount,
    })
    writeHtmlReport(htmlReport, rendered)

    return {
      findings,
      htmlReport,
      extractedScriptCount: extracted.fixtureCount,
      skippedExternal: extracted.skippedExternal,
      skippedNonJavaScript: extracted.skippedNonJavaScript,
    }
  } finally {
    rmSync(tempRoot, { recursive: true, force: true })
  }
}

export async function main(argv = process.argv.slice(2)) {
  try {
    const options = parseCliArguments(argv)
    const result = runScan(options)
    console.log(`HTML 报告: ${result.htmlReport}`)
    console.log(`发现: ${result.findings.length}`)
    console.log(`提取脚本: ${result.extractedScriptCount} 个`)
    for (const finding of result.findings) {
      console.log(`${finding.severity} ${finding.file}:${finding.line} ${finding.rule} ${finding.title}`)
    }
    return result.findings.length > 0 ? 1 : 0
  } catch (error) {
    console.error(`扫描失败: ${error.message}`)
    return 2
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : ''
if (invokedPath && resolve(fileURLToPath(import.meta.url)) === invokedPath) {
  process.exitCode = await main()
}
