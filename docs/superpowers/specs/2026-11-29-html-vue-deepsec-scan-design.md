# HTML/Vue DeepSec 脚本扫描设计

## 目标

让 `anothereden` 项目中 HTML 内嵌脚本和 Vue 单文件组件脚本也能够交给
DeepSec 的 L1/L2 规则检查，并生成包含原生源码与 HTML/Vue 内嵌脚本结果的
HTML 报告。

## 非目标

- 不扫描 HTML 标签、Vue 模板指令或 `v-html` 风险。
- 不修改 DeepSec 安装目录或它支持的文件扩展名。
- 不启用会把源码发送到外部模型的 L3 远程分析。
- 不修改 `package.json` 或增加第三方依赖。

## 方案

新增一个 Node ESM 扫描脚本。脚本递归查找 `.html` 和 `.vue` 文件，提取无需
`src` 引用的 `<script>` 内容，跳过 JSON 等非 JavaScript 脚本，并根据
`lang="ts"` 或 `lang="tsx"` 选择临时文件扩展名。

每个临时文件通过空行和首行缩进保留脚本在原始文件中的起始行与列。脚本生成
临时文件到系统临时目录，运行 DeepSec 原生项目扫描和临时脚本扫描，再把
DeepSec 返回的临时路径映射回原始 HTML/Vue 文件和行号。

最终结果合并为一份 HTML 报告。临时目录和 DeepSec 临时 JSON 会在扫描结束后
清理；报告保存到用户级目录，避免把扫描产物写进项目。

## 接口

命令行：

```powershell
node scripts/scan-html-vue.mjs <path> `
  [--include-tests] `
  [--deepsec <deepsec executable>] `
  [--html-report <report path>]
```

默认参数：

- 项目路径：当前目录。
- DeepSec：优先使用 `%USERPROFILE%\.local\deepsec\Scripts\deepsec.exe`，
  不存在时使用 PATH 中的 `deepsec`。
- 报告：`%USERPROFILE%\.local\deepsec-reports\anothereden-html-vue-<timestamp>.html`。
- 测试和示例目录默认跳过；传入 `--include-tests` 时包含。
- DeepSec 层级固定为 `all`，并显式关闭远程 L3。

## 输出

终端按严重程度输出合并后的发现。HTML 报告至少包含：

- 严重程度
- 来源类型（源码或 HTML/Vue 内嵌脚本）
- 原始文件路径
- 原始行号
- DeepSec 规则名
- 问题描述
- 修复建议（存在时）

如果 DeepSec 或报告生成失败，脚本以非零状态退出，并保留明确的错误信息。
