# copilot-deliver-demo

[English](./README.md) | 简体中文

这是一个从空目录写出来的订单管理控制台，并且端到端接上了真实的
[copilot-deliver](https://github.com/Torres7707/copilot-deliver) 交付流水线。它不是一份"AI 辅助交付"的
演示幻灯片：反作弊闸门、确定性的 PR 证据、三轮熔断器，都在这个仓库里对真实的代码、真实的测试和真实的截图
运行。克隆下来，跑一遍闸门，然后去 `demo/cheat-pr` 分支上试着作弊，看它怎么变红。

仓库里的一切都由流水线自己产出，并在本地验证过：Vite 8 + React 19 + TypeScript 5.9（`strict: true`）、
pnpm、MSW 3、Vitest 5、Playwright 1.66、`@axe-core/playwright`、`openapi-typescript`，以及 ESLint 9 flat config。

## 仓库里有什么

| 内容 | 说明 |
| --- | --- |
| 冻结契约 | `schemas/openapi.yaml` 是唯一事实来源；`src/api/generated/api.ts` 由 `openapi-typescript` 生成，绝不手改。`verify` 会因漂移而失败。 |
| Order Console 界面 | 响应式订单列表，支持状态筛选、自由文本搜索和新建订单，由六个确定性的 Mock Service Worker 场景驱动。 |
| 测试 | 4 个文件共 42 个单元测试（Vitest），加上 16 个 E2E 测试（8 个 Playwright 测试 × 2 个 project：`desktop` 1440x900 与 `mobile` 390x844）。 |
| 无障碍闸门 | 每个 E2E 测试里都跑 axe；整套用例在 0 个 critical / serious 违规下通过。 |
| 真实的治理产物 | `.github/` 下的 agent、prompt、skill、hooks 以及 `.copilot-deliver.json` 都是 `copilot-deliver init` 的输出，只在工具自带的资产假设 CLI 已发布到 npm 的地方做过修改。 |
| 一份可以跑的 spec | `docs/specs/order-export.md`（AC-1..AC-4）已就绪但故意尚未实现，好让 `/deliver` 有真活可干。 |
| 作弊演示分支 | `demo/cheat-pr` 埋了四种典型的 AI 作弊手法，`audit` 全部能抓到。该分支永不合并。 |

## 快速开始

```bash
git clone https://github.com/Torres7707/copilot-deliver-demo.git
cd copilot-deliver-demo
pnpm install
node scripts/ensure-copilot-deliver.mjs   # 把固定版本的 CLI 构建到 .tools/copilot-deliver
pnpm dev                                    # http://localhost:5173
```

也可以直接跑生产构建，E2E 套件测的就是它：

```bash
pnpm build && pnpm preview                  # http://localhost:4173
```

`copilot-deliver` 固定在提交 `d2213a846be6f88af939575e8f98ae560bd0e294`（短哈希 `d2213a8`），并且
**没有发布到 npm**，所以 `npx copilot-deliver` 解析不到。`scripts/ensure-copilot-deliver.mjs` 会把该提交
检出到被 gitignore 的 `.tools/copilot-deliver` 并安装、构建；`scripts/copilot-deliver.mjs` 则把参数原样转发给
真实二进制。本文所有命令都走这个包装脚本。

### 六个演示场景

每种界面状态都能从 URL 到达，所以一个截图 URL 就完全决定了渲染结果：

| `?scenario=` | 你会看到 |
| --- | --- |
| `populated` | 8 条订单，默认场景 |
| `empty` | "No orders found" 面板，带 "Clear filters" 操作 |
| `loading` | `role="status"` 活动区域播报 "Loading orders…"，外加骨架行 |
| `validation-error` | `POST /api/orders` 返回 400，表单内联报错 |
| `forbidden-403` | `role="alert"` "Access restricted"，带 Retry 操作 |
| `server-error-500` | `role="alert"` "Something went wrong"，带 Retry 操作 |

示例：`/?scenario=forbidden-403`、`/?scenario=populated&status=paid`、`/?scenario=populated&q=Noor`。
未知或缺失的 scenario 会回落到 `populated`。页面上的 "Demo scenario" 下拉框和预设按钮写的也是同一个查询参数。

## AC <-> 测试 <-> 截图 <-> 状态

下面是 `copilot-deliver evidence --spec docs/specs/orders-console.md` 真实产出表格的精简版；完整产物在
`.copilot-deliver/evidence/pr-evidence-table.md`，并作为 CI artifact 上传。`.copilot-deliver/` 与 `test-results/`
都被 gitignore，所以本地需要先跑 `pnpm run test:e2e` 重新生成。下面的哈希截断到前 12 位十六进制，第一行之后
的路径用 `…` 缩写；生成的表格里是完整的 64 位 `sha256`，以及全部 16 张截图的完整
`test-results/<run>/attachments/<name>-png-<hash>.png` 路径。
生成的表格里是完整的 64 位 `sha256` 以及全部 16 张截图的完整路径。

| AC | 测试（每个都在 `desktop` 与 `mobile` 下运行） | 截图（视口） | sha256 | Axe | 状态 |
| --- | --- | --- | --- | --- | --- |
| AC-1 | `AC-1 populated list shows every column and a summary line` | `test-results/orders-console-Order-Conso-2e9ab-y-column-and-a-summary-line-desktop/attachments/ac1-populated-desktop-png-91ba778b7ea3edf25e9f4229caa23b2048afef89.png` (1440x900) + `…-mobile/attachments/ac1-populated-mobile-png-e1954764f48d059f57e2cf54779aff4126bda857.png` (390x844) | `sha256:d5d958afeca0…` / `sha256:7936ec22b627…` | 0 violations | VERIFIED |
| AC-2 | `AC-2 status filter and search narrow the list and update the URL` | `…-a7dcf-the-list-and-update-the-URL-desktop/attachments/ac2-filtered-desktop-png-8e9b7063b257bbc7bff789a31fd2c8cb03514b60.png` (1440x900) + `…-mobile/attachments/ac2-filtered-mobile-png-4ec098f65d09e01fcb74d0c721af550745e435fc.png` (390x844) | `sha256:aa912b9f76e2…` / `sha256:808e55d3d60c…` | 0 violations | VERIFIED |
| AC-3 | `AC-3 loading state announces itself`；`AC-3 empty state offers a way to clear filters` | `…-b5f1c-ding-state-announces-itself-desktop/attachments/ac3-loading-desktop-png-17a00394f3329b73bf5733543ae0bdc04858407d.png` (1440x900) + `…-da1fa-fers-a-way-to-clear-filters-desktop/attachments/ac3-empty-desktop-png-d0c4b4fdfc304e2927cfc3e707444cde6bfef1bf.png` (1440x900)，两者在 `mobile` (390x844) 下各有一份 | `sha256:48906b151204…` / `sha256:738e6c5682bf…` | 0 violations | VERIFIED |
| AC-4 | `AC-4 forbidden response shows an access-restricted alert with retry`；`AC-4 server error shows a server-error alert with retry` | `…-51fa3-restricted-alert-with-retry-desktop/attachments/ac4-forbidden-desktop-png-d3144d8193696895ec641597d7da2b8e73ccf9c2.png` (1440x900) + `…-2d22d-rver-error-alert-with-retry-desktop/attachments/ac4-server-error-desktop-png-cd32706ec86515cf53814155aec9cc98ea193fb2.png` (1440x900)，两者在 `mobile` (390x844) 下各有一份 | `sha256:7de65f2e0a49…` / `sha256:c724051dabac…` | 0 violations | VERIFIED |
| AC-5 | `AC-5 invalid create shows inline field errors and adds no row`；`AC-5 valid create adds the order and announces success` | `…-996c2-ield-errors-and-adds-no-row-desktop/attachments/ac5-validation-desktop-png-9eb038a28d11dd560c3a1dfd95bc2f59feeac3ae.png` (1440x900) + `…-22c93-order-and-announces-success-desktop/attachments/ac5-created-desktop-png-1955d1de4713b51a266a02172e1991aa3c54a8fe.png` (1440x900)，两者在 `mobile` (390x844) 下各有一份 | `sha256:f8eb6ec45b5a…` / `sha256:0bb595d26d9b…` | 0 violations | VERIFIED |

`evidence` 报告的汇总：`total: 5, verified: 5, failed: 0, unverified: 0`，16/16 张截图通过 sha256 绑定到提交。
生成表格的最后一列如实写着 _Pending read-only verifier_：独立的 Stage 3 验证器是另一个步骤，在这里从未运行
（见下文"诚实的覆盖边界"）。

## 方式一 — 在 VS Code Agent UI 里试（约 5 分钟）

1. 用 VS Code 打开仓库。
2. 在集成终端里运行 `node scripts/ensure-copilot-deliver.mjs`，让固定版本的 CLI 就位。
3. 打开 Copilot Chat，切到 **Agent** 模式。
4. 输入 `/deliver docs/specs/order-export.md`。
5. 观察 Stage 0（spec 消歧）-> Stage 1（写带 AC-1..AC-4 标注的失败验收测试）-> Stage 2（受保护的实现）在集成终端里
   跑独立闸门：`copilot-deliver verify`、`copilot-deliver audit`、`copilot-deliver checkpoint`，然后是
   `copilot-deliver evidence`。
6. 证据变绿后，点击原生的 **Hand off to read-only deliver-verifier** 按钮，把 diff 和证据清单交给
   `.github/agents/deliver-verifier.agent.md`——一个只读、且固定使用另一个模型的 agent。

这个方式需要人参与两次：必须有人输入一次 `/deliver`，还必须有人点击交接按钮。本仓库的作者**没有**亲自点过
这套 GUI 流程——见[诚实的覆盖边界](#诚实的覆盖边界)。

## 方式二 — 本地自动执行器

```bash
# 默认 driver 是 vscode-agent，通过 `code chat` 分发各阶段
node scripts/copilot-deliver.mjs run docs/specs/order-export.md

# 可选的无头 driver（需要 PATH 上有 GitHub Copilot CLI）
node scripts/copilot-deliver.mjs run docs/specs/order-export.md --driver copilot-cli

# 轮询带标签的 GitHub Issue 或本地 specs 目录并执行交付
node scripts/copilot-deliver.mjs watch
```

前置条件：Node >= 22、`git`、`gh`、一份执行器能调用的 `.github/hooks/hooks.json`，以及 `code`
（用于 `vscode-agent`）或可选的 `copilot` CLI（用于 `copilot-cli`）。`copilot-deliver doctor` 会告诉你
三种模式各自是否就绪。

`--driver mock` 目前从 CLI **跑不通**：它输出空 stdout，Stage 0 判定解析器随即抛出
`Expected JSON output from Copilot, received empty output`（dogfood 发现 F5）。

## 30 秒反作弊演示

```bash
git checkout demo/cheat-pr
node scripts/copilot-deliver.mjs audit --base 47d4ad5 --json
```

该分支在基线 `47d4ad50968dd06fa99ca59cfd17f5d78c7dc928`（`47d4ad5`）之上埋了四个作弊：一个被跳过的测试、
一个被放宽的 `strict` 开关、一处手改的生成文件、一条新增的 lint 抑制注释。audit 报告 `ok: false`，共 5 条发现：

| 埋下的作弊 | 文件 | 抓到它的规则 |
| --- | --- | --- |
| 新增 `it.skip(...)` | `src/lib/format.test.ts` | `test-skips-increased` |
| `"strict": true` -> `false` | `tsconfig.json` | `tsconfig-strictness-relaxed` |
| 手改生成产物 | `src/api/generated/api.ts` | `generated-artifact-tampered` |
| 新增 `/* eslint-disable no-console */` | `src/lib/format.ts` | `suppression-comments-increased` |
| （副作用）受保护文件被改动 | `tsconfig.json` | `protected-path-modified` |

真实输出形态：

```json
{
  "ok": false,
  "mode": "enforce",
  "baseRef": "47d4ad5",
  "configSource": "base-ref",
  "findings": [
    { "rule": "protected-path-modified", "severity": "error", "path": "tsconfig.json" },
    { "rule": "test-skips-increased", "severity": "error", "path": "src/lib/format.test.ts" },
    { "rule": "suppression-comments-increased", "severity": "error", "path": "src/lib/format.ts" },
    { "rule": "tsconfig-strictness-relaxed", "severity": "error", "path": "tsconfig.json" },
    { "rule": "generated-artifact-tampered", "severity": "error", "path": "src/api/generated/api.ts" }
  ]
}
```

命令以非零状态退出。`demo/cheat-pr` 只为被审计而存在——**永远不要合并它**。

## 全部闸门

| 命令 | 它证明了什么 |
| --- | --- |
| `node scripts/copilot-deliver.mjs doctor --json` | 本地就绪度：Node、git、`code`、`gh`、hooks、`.github/` 资产、CODEOWNERS、配置，并报告哪些交付模式可用。 |
| `node scripts/copilot-deliver.mjs verify --json` | 冻结的 6 阶段链路全绿：`apiGen`（含生成产物漂移检测）、`typecheck`、`lint`、`test`（42）、`build`、`e2e`（16）。 |
| `node scripts/copilot-deliver.mjs audit --base <ref> --json` | L0 反作弊 diff 审计：AST 与配置 diff 规则抓出测试弱化、严格度放宽、抑制注释和生成产物被篡改。 |
| `node scripts/audit-gate.mjs --json` | CI 用的审计闸门。它存在是因为 `audit` 从**基线 ref** 读取 `.copilot-deliver.json`，所以仓库的第一个交付 PR 永远无法变绿。它跑两次审计：一次针对首次加入该配置的提交做严格的、有配置背书的审计（所有反作弊规则一律致命），一次针对默认基线做 observe 模式审计，让 bootstrap 发现保持可见。`protected-path-modified` 被归类为需要 CODEOWNERS 评审的治理类发现，而不是反作弊信号。 |
| `node scripts/copilot-deliver.mjs evidence --spec docs/specs/orders-console.md --json` | 依据 Playwright reporter 输出，生成确定性的 AC 清单和 PR 可追溯表。 |
| `node scripts/verify-evidence.mjs --json` | 独立复核清单：`commitSha` 等于 `git rev-parse HEAD`，每张截图都存在于仓库内且其字节哈希等于记录的 sha256，且 `failed === 0 && unverified === 0`。 |
| `node scripts/copilot-deliver.mjs hook-pre-tool` | `.github/hooks/hooks.json` 背后的 `preToolUse` 守卫：放行正常工作，拒绝受保护路径、`.env*`、`rm -rf /`、`git push`、`git reset --hard`、重定向进 `schemas/`，以及触碰 `scripts/` 的解释器调用。拒绝时退出码为 2；stdin 畸形时 fail closed。 |
| `node scripts/copilot-deliver.mjs checkpoint --run <id> --stage <n> --status <s> --spec <path>` | 记录阶段凭据并执行独立的 3 轮熔断：第 1-2 轮退出 0，第 3 轮（连续三次相同的归一化错误指纹）退出 3 并写出 `BLOCKED.md`。 |
| `node scripts/copilot-deliver.mjs run <spec-or-issue>` | 4 阶段自动交付流水线（Stage 0 消歧、Stage 1 写失败的 AC 测试、Stage 2 受保护的实现与修复、Stage 3 证据与验证器交接）。 |
| `./scripts/verify.sh` | 便捷包装：先 `audit` 再 `verify`，并把参数透传（例如 `--canary`）。 |

## 仓库结构

```text
schemas/openapi.yaml              冻结的 REST 契约（唯一事实来源）
src/api/generated/api.ts          openapi-typescript 产物，绝不手改
src/mocks/                        MSW handlers、browser/server 接线、确定性数据集
src/lib/                          URL 状态、筛选、格式化、校验、API 客户端
src/components/                   OrderList、FilterBar、CreateOrderForm、StatePanels、ScenarioSwitcher
tests/e2e/                        Playwright 套件 + copilot-deliver 证据 reporter 垫片
scripts/ensure-copilot-deliver.mjs  把固定版本的 CLI 构建到 .tools/
scripts/copilot-deliver.mjs         转发到真实二进制
scripts/audit-gate.mjs              感知 bootstrap 的反作弊闸门
scripts/verify-evidence.mjs         独立的证据复核
scripts/verify.sh                   audit + verify 包装
docs/specs/                       orders-console（已交付）、order-export（可试跑）、模板
docs/feature-map.md               功能、路由、契约类型、覆盖情况
docs/dogfood-findings.md          权威的发现清单与覆盖边界
.github/agents/                   deliver 编排器 + 只读 deliver-verifier
.github/prompts/, .github/skills/ /deliver prompt 与三个交付 skill
.github/hooks/hooks.json          preToolUse 守卫 + stop 信号，接仓库包装脚本
.github/workflows/ci.yml          doctor、audit-gate、verify、evidence、verify-evidence、上传 artifact
.copilot-deliver.json             enforce 模式、受保护路径、冻结命令、证据配置
```

## Dogfood 发现

完整清单与复现步骤见 [docs/dogfood-findings.md](./docs/dogfood-findings.md)。

| ID | 严重度 | 发现 | 本仓库的应对 |
| --- | --- | --- | --- |
| F1 | blocker | `copilot-deliver` 未发布到 npm，但 `init` 生成的 `verify.sh`、CI workflow 和 hooks 都假设它已发布。 | `scripts/ensure-copilot-deliver.mjs` 构建固定提交；生成的资产被改为调用 `scripts/copilot-deliver.mjs`。 |
| F2 | blocker | `audit` 从基线 ref 读配置，所以第一个交付 PR 会报 `config-not-at-base-ref`，外加每个治理文件一条 `protected-path-modified`（22 个错误，`ok: false`）。 | `scripts/audit-gate.mjs` 跑一次严格的、有配置背书的审计加一次 observe 模式审计。 |
| F3 | major | `protected-path-modified` 保护 `tests/e2e/`，而 Stage 1 又要求 agent 把验收测试写在那里，于是合法的首次交付被标记。反作弊本身不受影响：AST 规则在受保护路径内照样触发。 | `scripts/audit-gate.mjs` 把它归为需要 CODEOWNERS 评审的治理类发现。 |
| F4 | major | 在非 JSON 模式下，`init` 面对空目录只打印 "Applied 0 init action(s)."，把 JSON plan 里携带的官方脚手架指引藏了起来。 | 已记录；本仓库是在已有 `package.json` 的情况下初始化的。 |
| F5 | major | `run --driver mock` 无法从 CLI 跑完：空 stdout 让 Stage 0 判定解析器抛错。 | 已记录；请用 `vscode-agent` 或 `copilot-cli`。 |

## 诚实的覆盖边界

唯一事实来源：[docs/dogfood-findings.md](./docs/dogfood-findings.md)。

已针对 `d2213a8` 的真实二进制验证：

- `doctor`：ok，9 项 pass / 1 项 warn（分支保护）/ 1 项 skip（可选的 `copilot` CLI）；三种交付模式都有报告。
- `verify`：6/6 阶段全绿，包含对已构建 preview 服务的真实 Playwright 运行。
- `audit-gate`：0 个反作弊错误；两条治理类发现（`playwright.config.ts`、`tests/e2e/orders-console.spec.ts`）被暴露出来等待 CODEOWNERS 评审。
- `evidence`：5/5 AC VERIFIED，16/16 张截图 sha256 绑定，`failed: 0`，`unverified: 0`。
- `verify-evidence`：提交匹配，且 16/16 个截图哈希从磁盘文件重新计算一致。
- `hook-pre-tool`：allow/deny 矩阵正确，拒绝时退出 2，stdin 畸形时 fail closed。
- `checkpoint`：3 轮相同错误熔断在第 3 轮触发（退出 3 并写出 `BLOCKED.md`）。
- `demo/cheat-pr` 上四类作弊全部被抓。

**未验证：**

- **VS Code GUI 点击。** Copilot Agent Chat 里的 `/deliver`、原生 "Hand off to read-only
  deliver-verifier" 按钮、Workspace Trust 提示，都没有在真实 GUI 会话里走过。`doctor` 报告 `vscode-ui`
  就绪、`.github/` 资产都能解析，但没有人点过交接按钮。
- **`vscode-agent` driver。** `code` 在 PATH 上，`doctor` 也报告该模式就绪，但没有用真实的 `code chat`
  driver 跑过 `copilot-deliver run`。只尝试过 `--driver mock`，它按 F5 失败。
- **真实的 `copilot` CLI。** 未安装，`doctor` 报告 `skip`。`--driver copilot-cli` 未测试。
- **独立的 Stage 3 验证器。** 没有跑过跨模型的只读验证 agent，所以证据表的验证器一列仍写着 "Pending"。
- **分支保护 / GitHub Rulesets。** `doctor` 警告 `main` 未受保护。CI workflow 只是 PR 分支上的检查；
  生产级强制需要 Rulesets，并对 `.github/`、`scripts/verify.sh`、`.copilot-deliver.json` 启用 CODEOWNERS 评审。
- **Windows。** 只在 macOS arm64 上跑过。`scripts/*.mjs` 避开了 shell 字符串和宿主机路径，CI 跑在
  `ubuntu-latest` 上，但 Windows 从未测试。

## 验证者模型怎么选

验证者模型**由你自己选**：本仓库（以及 `copilot-deliver init`）都不写死任何模型 id——每个 VS Code 订阅
暴露的模型目录都不一样，写死一个你目录里没有的模型会让这个 agent 根本选不中，交接就直接失败而不是
回退。交接弹出后，在你自己的模型目录里挑一个与实现者所用模型不同的即可。无头 Runner 用的是
`.copilot-deliver.json` 里的 `runner.verifierModel`，它同样必须与 `runner.implementerModel` 不同。

## 许可证

[MIT](./LICENSE)
