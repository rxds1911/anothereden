# HTML/Vue DeepSec Scan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract HTML/Vue script blocks, scan both native and extracted sources with DeepSec, and generate one mapped HTML report.

**Architecture:** A Node ESM CLI owns discovery, extraction, temporary-file mapping, DeepSec invocation, and report generation. Pure extraction and finding-mapping helpers are unit tested with Vitest; one integration run proves the real DeepSec output and report.

**Tech Stack:** Node.js ESM, Vitest, DeepSec CLI, built-in filesystem/process APIs.

**Spec:** `docs/superpowers/specs/2026-11-29-html-vue-deepsec-scan-design.md`

## Global Constraints

- Do not modify `package.json`.
- Do not add dependencies.
- Do not scan HTML markup, Vue templates, or `v-html`.
- Do not send source to remote L3 analysis.
- Keep temporary scan files outside the project and clean them after scanning.
- Keep the final report outside the project unless `--html-report` explicitly selects another path.
- Do not create a Git commit unless the user explicitly requests one.

## Review Focus

- Multiple `<script>` blocks in one HTML/Vue file must remain separate findings.
- Vue `<script setup lang="ts">` must be scanned as TypeScript.
- `<script src="...">`, JSON script blocks, and non-JavaScript MIME types must be skipped.
- DeepSec temporary paths must map back to the correct original line and column.
- Missing DeepSec, invalid paths, and report-write failures must produce a non-zero exit.

---

### Task 1: Inline Script Extraction

**Files:**
- Create: `scripts/scan-html-vue.mjs`
- Create: `tests/scripts/scan-html-vue.test.js`

**Interfaces:**
- Produces: `extractInlineScripts(source: string, relativePath: string) -> { blocks: ScriptBlock[], skippedExternal: number, skippedNonJavaScript: number }`
- Produces: `ScriptBlock = { relativePath, index, language: "js" | "ts" | "tsx", code, startLine, startColumn }`

- [x] **Step 1: Write failing extraction tests**

Add tests covering one `type="module"` HTML script, one skipped external
script, one skipped `application/json` script, and two Vue scripts where
`<script setup lang="ts">` becomes TypeScript.

```js
const result = extractInlineScripts(source, 'src/example.vue')
expect(result.blocks.map((block) => block.language)).toEqual(['ts', 'js'])
expect(result.skippedExternal).toBe(0)
```

- [x] **Step 2: Run the extraction tests and verify failure**

Run: `npm test -- tests/scripts/scan-html-vue.test.js`

Expected: FAIL because `scripts/scan-html-vue.mjs` does not exist.

- [x] **Step 3: Implement extraction and position preservation**

Create the ESM script with a `main()` guard. Match script tags, inspect
attributes without executing them, calculate one-based `startLine` and
`startColumn`, skip external/non-JavaScript blocks, and export
`extractInlineScripts`.

- [x] **Step 4: Run extraction tests**

Run: `npm test -- tests/scripts/scan-html-vue.test.js`

Expected: PASS for HTML, Vue, TypeScript, skip, and position cases.

### Task 2: Discovery, Temporary Files, and DeepSec Invocation

**Files:**
- Modify: `scripts/scan-html-vue.mjs`
- Modify: `tests/scripts/scan-html-vue.test.js`

**Interfaces:**
- Produces: `collectSourceFiles(root, includeTests) -> string[]`
- Produces: `writeScriptFixtures(blocks, tempRoot) -> { fixtureFiles, mapping }`
- Produces: `rewriteFindings(findings, mapping) -> Finding[]`
- Produces: `runNativeScan(options) -> Finding[]`
- Produces: `runExtractedScan(options) -> Finding[]`

- [x] **Step 1: Write failing unit tests for discovery and mapping**

Use a temporary directory under `os.tmpdir()` containing one production
HTML file and one test HTML file. Assert that default discovery excludes the
test file and `--include-tests` includes it. Add a fake finding whose
`target` is a fixture path and assert that `rewriteFindings` returns the
original relative source path and line.

- [x] **Step 2: Run tests and verify failure**

Run: `npm test -- tests/scripts/scan-html-vue.test.js`

Expected: FAIL because discovery and mapping helpers are not implemented.

- [x] **Step 3: Implement CLI parsing, discovery, fixtures, and DeepSec calls**

Support positional project path and `--include-tests`, `--deepsec`, and
`--html-report`. Skip `node_modules`, `dist`, `.git`, `coverage`, `.vite`,
and test/example directories unless requested. Write fixture files to
`os.tmpdir()`, run DeepSec with JSON output into that temporary directory,
parse findings, and rewrite fixture paths through the mapping.

- [x] **Step 4: Run focused tests**

Run: `npm test -- tests/scripts/scan-html-vue.test.js`

Expected: PASS.

### Task 3: Combined HTML Report

**Files:**
- Modify: `scripts/scan-html-vue.mjs`
- Modify: `tests/scripts/scan-html-vue.test.js`

**Interfaces:**
- Produces: `renderHtmlReport(findings, metadata) -> string`
- Produces: `normalizeFinding(finding, sourceType) -> Finding`
- Finding fields: `severity`, `sourceType`, `file`, `line`, `rule`, `title`, `suggestion`

- [x] **Step 1: Write failing report tests**

Assert that the rendered report contains the report title, scan timestamp,
file count, finding count, an `HTML/Vue 内嵌脚本` row, an escaped original
path, the rule name, and no temporary directory path.

- [x] **Step 2: Run tests and verify failure**

Run: `npm test -- tests/scripts/scan-html-vue.test.js`

Expected: FAIL because `renderHtmlReport` is not implemented.

- [x] **Step 3: Implement report rendering and output writing**

Generate a self-contained HTML page with inline CSS and a findings table.
Escape all dynamic text. Merge native and extracted findings, sort by
severity and original path, write the report to the requested user-level
path, and remove temporary scan files in a `finally` block.

- [x] **Step 4: Run the full test suite**

Run: `npm test`

Expected: All existing and new tests pass.

### Task 4: Real Project Integration and Verification

**Files:**
- No source changes expected.

- [x] **Step 1: Run the new scanner against the project**

Run:

```powershell
node scripts/scan-html-vue.mjs . --include-tests
```

Expected: DeepSec scans native files and extracted HTML/Vue scripts,
prints mapped findings, and returns `0` or `1` depending on findings.

- [x] **Step 2: Verify the generated report**

Open the report path printed by the command. Confirm that it contains the
expected source types and that no temporary path appears in the HTML.

- [x] **Step 3: Verify project cleanliness**

Run: `git status --short`

Expected: Only the planned scanner, tests, and documentation appear.

