import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  collectSourceFiles,
  extractInlineScripts,
  main,
  normalizeFinding,
  parseCliArguments,
  renderHtmlReport,
  rewriteFindings,
  runScan,
  writeHtmlReport,
  writeScriptFixtures,
} from '../../scripts/scan-html-vue.mjs'

const temporaryDirectories = []

function createTemporaryDirectory() {
  const directory = mkdtempSync(join(tmpdir(), 'anothereden-scan-test-'))
  temporaryDirectories.push(directory)
  return directory
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('extractInlineScripts', () => {
  it('extracts JavaScript from HTML while skipping external and JSON scripts', () => {
    const source = [
      '<html>',
      '<head>',
      '<script type="application/json">{"enabled":true}</script>',
      '</head>',
      '<body>',
      '<script type="module">',
      '  const target = document.querySelector("#app")',
      '</script>',
      '<script src="./main.js"></script>',
      '</body>',
      '</html>',
    ].join('\n')

    const result = extractInlineScripts(source, 'src/pages/example/index.html')

    expect(result.blocks).toHaveLength(1)
    expect(result.blocks[0]).toMatchObject({
      relativePath: 'src/pages/example/index.html',
      index: 0,
      language: 'js',
      startLine: 6,
      startColumn: 23,
    })
    expect(result.blocks[0].code).toContain('document.querySelector')
    expect(result.skippedExternal).toBe(1)
    expect(result.skippedNonJavaScript).toBe(1)
  })

  it('extracts Vue script setup as TypeScript and a second script as JavaScript', () => {
    const source = [
      '<template><div /></template>',
      '<script setup lang="ts">',
      "const label: string = '测试'",
      '</script>',
      '<script>',
      'export default { name: "Example" }',
      '</script>',
    ].join('\n')

    const result = extractInlineScripts(source, 'src/components/Example.vue')

    expect(result.blocks.map((block) => block.language)).toEqual(['ts', 'js'])
    expect(result.blocks.map((block) => block.startLine)).toEqual([2, 5])
    expect(result.blocks.map((block) => block.index)).toEqual([0, 1])
    expect(result.skippedExternal).toBe(0)
    expect(result.skippedNonJavaScript).toBe(0)
  })
})

describe('source discovery and finding mapping', () => {
  it('excludes test sources by default and includes them on request', () => {
    const root = createTemporaryDirectory()
    mkdirSync(join(root, 'src'), { recursive: true })
    mkdirSync(join(root, 'tests'), { recursive: true })
    writeFileSync(join(root, 'src', 'page.html'), '<script>const page = true</script>')
    writeFileSync(join(root, 'src', 'Widget.vue'), '<script>export default {}</script>')
    writeFileSync(join(root, 'tests', 'page.test.html'), '<script>const test = true</script>')

    const productionFiles = collectSourceFiles(root, false)
      .map((file) => relative(root, file).replaceAll('\\', '/'))
      .sort()
    const allFiles = collectSourceFiles(root, true)
      .map((file) => relative(root, file).replaceAll('\\', '/'))
      .sort()

    expect(productionFiles).toEqual(['src/Widget.vue', 'src/page.html'])
    expect(allFiles).toEqual(['src/Widget.vue', 'src/page.html', 'tests/page.test.html'])
  })

  it('maps a DeepSec fixture path back to the original Vue script', () => {
    const root = createTemporaryDirectory()
    const tempRoot = join(root, 'fixtures')
    const block = {
      relativePath: 'src/components/Widget.vue',
      index: 0,
      language: 'ts',
      code: '\nconst value = "<img src=x onerror=alert(1)>"\n',
      startLine: 4,
      startColumn: 24,
    }

    const { fixtureFiles, mapping } = writeScriptFixtures([block], tempRoot)
    const rewritten = rewriteFindings([
      {
        target: fixtureFiles[0],
        file: fixtureFiles[0],
        line: 5,
        column: 7,
        rule: 'sast_xss_inner_html',
        title: 'HTML is assigned directly to the DOM.',
      },
    ], mapping)

    expect(fixtureFiles).toHaveLength(1)
    expect(rewritten[0]).toMatchObject({
      target: 'src/components/Widget.vue',
      file: 'src/components/Widget.vue',
      line: 5,
      column: 7,
      sourceType: 'html-vue-script',
    })
  })

  it('creates distinct fixtures when sanitized source paths collide', () => {
    const root = createTemporaryDirectory()
    const common = {
      index: 0,
      language: 'js',
      code: '\nconst value = true\n',
      startLine: 2,
      startColumn: 9,
    }

    const result = writeScriptFixtures([
      { ...common, relativePath: 'src/a_b.vue' },
      { ...common, relativePath: 'src/a/b.vue' },
    ], join(root, 'fixtures'))

    expect(new Set(result.fixtureFiles).size).toBe(2)
    expect([...result.mapping.values()].map((entry) => entry.relativePath).sort())
      .toEqual(['src/a/b.vue', 'src/a_b.vue'])
  })
})

describe('parseCliArguments', () => {
  it('parses the project, DeepSec path, report path, and test toggle', () => {
    const parsed = parseCliArguments([
      'src',
      '--include-tests',
      '--deepsec',
      'C:\\tools\\deepsec.exe',
      '--html-report',
      'reports/scan.html',
    ])

    expect(parsed).toMatchObject({
      root: resolve('src'),
      includeTests: true,
      deepsecPath: 'C:\\tools\\deepsec.exe',
      htmlReport: resolve('reports/scan.html'),
    })
  })

  it('rejects an unknown option', () => {
    expect(() => parseCliArguments(['.', '--unknown'])).toThrow('未知参数')
  })
})

describe('HTML report rendering', () => {
  it('renders escaped source and HTML/Vue findings without temporary paths', () => {
    const finding = normalizeFinding({
      severity: 'high',
      sourceType: 'html-vue-script',
      file: 'src/components/<Widget>.vue',
      line: 12,
      detection_rule: 'sast_xss_inner_html',
      message: 'HTML <unsafe> is assigned.',
      suggestion: 'Use & textContent.',
    })

    const report = renderHtmlReport([finding], {
      root: 'C:\\Users\\XYLT\\Documents\\anothereden',
      generatedAt: '2026-11-29T11:00:00.000Z',
      sourceFileCount: 34,
      extractedScriptCount: 2,
    })

    expect(report).toContain('anothereden DeepSec 扫描报告')
    expect(report).toContain('HTML/Vue 内嵌脚本')
    expect(report).toContain('src/components/&lt;Widget&gt;.vue')
    expect(report).toContain('sast_xss_inner_html')
    const renderedText = new DOMParser().parseFromString(report, 'text/html').body.textContent
    expect(renderedText).toContain('2 个内嵌脚本')
    expect(report).not.toContain('extracted-scripts')
    expect(report).not.toContain('<unsafe>')
  })

  it('states that HTML/Vue scripts were scanned when no findings exist', () => {
    const report = renderHtmlReport([], {
      root: 'C:\\Users\\XYLT\\Documents\\anothereden',
      generatedAt: '2026-11-29T11:00:00.000Z',
      sourceFileCount: 34,
      extractedScriptCount: 31,
    })
    const renderedText = new DOMParser().parseFromString(report, 'text/html').body.textContent

    expect(renderedText).toContain('HTML/Vue 内嵌脚本：已扫描 31 个，未发现问题')
  })
})

describe('failure handling', () => {
  it('returns a non-zero exit code for a missing project path', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const exitCode = await main([
      join(createTemporaryDirectory(), 'missing-project'),
    ])

    expect(exitCode).toBe(2)
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('项目路径不存在'))
    errorSpy.mockRestore()
  })

  it('reports a missing DeepSec executable', () => {
    const root = createTemporaryDirectory()

    expect(() => runScan({
      root,
      includeTests: false,
      deepsecPath: join(root, 'missing-deepsec.exe'),
      htmlReport: join(root, 'report.html'),
    })).toThrow('无法启动 DeepSec')
  })

  it('reports when the HTML report cannot be written', () => {
    const root = createTemporaryDirectory()
    const blocker = join(root, 'blocked')
    writeFileSync(blocker, 'not a directory')

    expect(() => writeHtmlReport(join(blocker, 'report.html'), '<html></html>'))
      .toThrow('无法写入 HTML 报告')
  })
})
