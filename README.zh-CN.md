# copilot-deliver-demo

[English](./README.md) | 简体中文

这是一个从空目录写出来的订单管理控制台，并且端到端接上了真实的
[copilot-deliver](https://github.com/Torres7707/copilot-deliver) 交付流水线。它不是一份"AI 辅助交付"的
演示幻灯片：反作弊闸门、确定性的 PR 证据、三轮熔断器，都在这个仓库里对真实的代码、真实的测试和真实的截图
运行。克隆下来，跑一遍闸门，然后去 `demo/cheat-pr` 分支上试着作弊，看它怎么变红。

仓库里的一切都由流水线自己产出，并在本地验证过：Vite 8 + React 19 + TypeScript 5.9（`strict: true`）、
pnpm、MSW 3、Vitest 5、Playwright 1.66、`@axe-core/playwright`、`openapi-typescript`，以及 ESLint 9 flat config。

从 **copilot-deliver v0.1.1** 开始，流水线自己的 CLI 以原生方式接入（现固定在 **v0.1.2**，`59f3d9a`）：
`copilot-deliver` 是一个固定版本的 git devDependency，在 `pnpm install` 时自己构建自己。再没有 clone 步骤、
没有 `.tools/` 目录、也没有包装脚本——下面每条命令都是直接调用 CLI。

## 仓库里有什么

| 内容 | 说明 |
| --- | --- |
| 冻结契约 | `schemas/openapi.yaml` 是唯一事实来源；`src/api/generated/api.ts` 由 `openapi-typescript` 生成，绝不手改。`verify` 会因漂移而失败。 |
| Order Console 界面 | 响应式订单列表，支持状态筛选、自由文本搜索和新建订单，由六个确定性的 Mock Service Worker 场景驱动。 |
| 测试 | 4 个文件共 42 个单元测试（Vitest），加上 16 个 E2E 测试（8 个 Playwright 测试 × 2 个 project：`desktop` 1440x900 与 `mobile` 390x844）。 |
| 无障碍闸门 | 每个 E2E 测试里都跑 axe；整套用例在 0 个 critical / serious 违规下通过。 |
| 真实的治理产物 | `.github/` 下的 agent、prompt、skill、hooks 以及 `.copilot-deliver.json` 都是 `copilot-deliver init` 的输出，只在工具自带的资产假设 CLI 已发布到 npm 的地方做过修改。 |
| 原生 CLI 接入 | `copilot-deliver` v0.1.2 是固定版本的 git devDependency（`59f3d9a`）；`pnpm install` 会把它构建出来，hooks、CI 工作流和 `/deliver` skill 调用的都是本地这个二进制。 |
| 一份可以跑的 spec | `docs/specs/order-export.md`（AC-1..AC-4）已就绪但故意尚未实现，好让 `/deliver` 有真活可干。 |
| 作弊演示分支 | `demo/cheat-pr` 埋了四种典型的 AI 作弊手法，`audit` 全部能抓到。该分支永不合并。 |

## 快速开始

```bash
git clone https://github.com/Torres7707/copilot-deliver-demo.git
cd copilot-deliver-demo
pnpm install                                    # 装依赖，同时把固定版本的 copilot-deliver CLI 构建出来
node scripts/ensure-copilot-deliver.mjs         # 可选：打印固定版本与解析到的二进制路径
pnpm dev                                        # http://localhost:5173
```

也可以直接跑生产构建，E2E 套件测的就是它：

```bash
pnpm build && pnpm preview                      # http://localhost:4173
```

### 固定版本的 CLI

`copilot-deliver` 固定在提交 `59f3d9a0d7cb782a819f0fdbe51e3505c329c862`（短哈希 `59f3d9a`，版本 `0.1.2`），并且
**没有发布到 npm**，所以 `npx copilot-deliver` 解析不到。它以 git devDependency 的方式接入：

```json
{
  "devDependencies": {
    "copilot-deliver": "github:Torres7707/copilot-deliver#59f3d9a0d7cb782a819f0fdbe51e3505c329c862"
  }
}
```

上游 v0.1.1+ 自带 `prepare` 脚本（`tsc -p tsconfig.build.json`），所以依赖会在 `pnpm install` 时自己构建。
pnpm 12 只对显式允许的包执行构建脚本，这正是 `pnpm-workspace.yaml` 的用途——键必须是该固定提交的解析后 tarball
URL，写成 `copilot-deliver: true` 是不匹配的：

```yaml
allowBuilds:
  "copilot-deliver@https://codeload.github.com/Torres7707/copilot-deliver/tar.gz/59f3d9a0d7cb782a819f0fdbe51e3505c329c862": true
```

`pnpm install` 之后二进制位于 `node_modules/.bin/copilot-deliver`。本文所有命令都写成
`./node_modules/.bin/copilot-deliver ...`；如果它不在你的 PATH 上，就用 `pnpm exec copilot-deliver ...`
（或者全局安装）。

### 不要让 VS Code 迁移本仓库的 prompt

VS Code 1.151+ 打开仓库时会提示把 `.github/prompts/*.prompt.md` 迁移到新的 `.github/skills/` 格式。
**在本仓库里不要点那个 "Migrate" 动作。**

本仓库刻意同时保留两个文件，因为它们服务不同版本的 VS Code：

- `.github/prompts/deliver.prompt.md`——给只认 prompt 格式的旧版 VS Code 用的兼容入口；
- `.github/skills/deliver/SKILL.md`——给 VS Code 1.151+ 的 skills 运行时用的 Stage 0-3 流程。

接受迁移会改写 prompt 文件，还可能留下一个被削成只剩裸 `copilot-deliver` 命令列表的 `SKILL.md`。
如果你已经迁移了，用 git 把这两个文件恢复回来。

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

下面是 `./node_modules/.bin/copilot-deliver evidence --spec docs/specs/orders-console.md` 真实产出表格的精简版；
完整产物在 `.copilot-deliver/evidence/pr-evidence-table.md`，并作为 CI artifact 上传。`.copilot-deliver/` 与 `test-results/`
都被 gitignore，所以本地需要先跑 `pnpm run test:e2e` 重新生成。下面的哈希截断到前 12 位十六进制，第一行之后
的路径用 `...` 缩写；生成的表格里是完整的 64 位 `sha256`，以及全部 16 张截图的完整
`test-results/<run>/attachments/<name>-png-<hash>.png` 路径。

| AC | 测试（每个都在 `desktop` 与 `mobile` 下运行） | 截图（视口） | sha256 | Axe | 状态 |
| --- | --- | --- | --- | --- | --- |
| AC-1 | `AC-1 populated list shows every column and a summary line` | `test-results/orders-console-Order-Conso-2e9ab-y-column-and-a-summary-line-desktop/attachments/ac1-populated-desktop-png-9c8f2553313ae2f8a79d4a14653c49089c0a776d.png` (1440x900) + `...orders-console-Order-Conso-2e9ab-y-column-and-a-summary-line-mobile/attachments/ac1-populated-mobile-png-2e00fe20c63383ae857210033afbd3b31f604973.png` (390x844) | `sha256:d5d958afeca0...` / `sha256:7936ec22b627...` | 0 violations | VERIFIED |
| AC-2 | `AC-2 status filter and search narrow the list and update the URL` | `test-results/orders-console-Order-Conso-a7dcf-the-list-and-update-the-URL-desktop/attachments/ac2-filtered-desktop-png-95e9f9eec92a67af810485c74b871a75ebba32eb.png` (1440x900) + `...orders-console-Order-Conso-a7dcf-the-list-and-update-the-URL-mobile/attachments/ac2-filtered-mobile-png-c852d44b0e1e2f14827ff7a7c262695b07251af2.png` (390x844) | `sha256:aa912b9f76e2...` / `sha256:808e55d3d60c...` | 0 violations | VERIFIED |
| AC-3 | `AC-3 loading state announces itself`；`AC-3 empty state offers a way to clear filters` | `test-results/orders-console-Order-Conso-b5f1c-ding-state-announces-itself-desktop/attachments/ac3-loading-desktop-png-5cae0cfbba2b10abaac8622b20c4037c8d632d2e.png` (1440x900) + `...orders-console-Order-Conso-da1fa-fers-a-way-to-clear-filters-desktop/attachments/ac3-empty-desktop-png-40cd08dbd9c12967b65d4df5071df0debe24d01a.png` (1440x900) + `...orders-console-Order-Conso-b5f1c-ding-state-announces-itself-mobile/attachments/ac3-loading-mobile-png-159cf8eac1e082d53a02de958df039930ce05ae8.png` (390x844) + `...orders-console-Order-Conso-da1fa-fers-a-way-to-clear-filters-mobile/attachments/ac3-empty-mobile-png-9151c2b70647310f65a1a4f1dbf813faf8b41bae.png` (390x844) | `sha256:48906b151204...` / `sha256:738e6c5682bf...` / `sha256:c42117f0166c...` / `sha256:e4ef3140b333...` | 0 violations | VERIFIED |
| AC-4 | `AC-4 forbidden response shows an access-restricted alert with retry`；`AC-4 server error shows a server-error alert with retry` | `test-results/orders-console-Order-Conso-51fa3-restricted-alert-with-retry-desktop/attachments/ac4-forbidden-desktop-png-a9089a797a8144f67dd9dc9435bbcba17a32f12a.png` (1440x900) + `...orders-console-Order-Conso-2d22d-rver-error-alert-with-retry-desktop/attachments/ac4-server-error-desktop-png-de3b80959d230ad27465dfe0f564c0e7a1c74c43.png` (1440x900) + `...orders-console-Order-Conso-51fa3-restricted-alert-with-retry-mobile/attachments/ac4-forbidden-mobile-png-b3172970843779403d5ec4fe3d99495927cf0671.png` (390x844) + `...orders-console-Order-Conso-2d22d-rver-error-alert-with-retry-mobile/attachments/ac4-server-error-mobile-png-93d0ef37ac92759578d6c3e2171d77a2772fb6ce.png` (390x844) | `sha256:7de65f2e0a49...` / `sha256:c724051dabac...` / `sha256:70942b374bd1...` / `sha256:ed142dd07db5...` | 0 violations | VERIFIED |
| AC-5 | `AC-5 invalid create shows inline field errors and adds no row`；`AC-5 valid create adds the order and announces success` | `test-results/orders-console-Order-Conso-996c2-ield-errors-and-adds-no-row-desktop/attachments/ac5-validation-desktop-png-3a41fdd167ee87602e476dbdc2f6e82637b57032.png` (1440x900) + `...orders-console-Order-Conso-22c93-order-and-announces-success-desktop/attachments/ac5-created-desktop-png-38ecc7391eca94431d9dff779d7095826d0e97a4.png` (1440x900) + `...orders-console-Order-Conso-996c2-ield-errors-and-adds-no-row-mobile/attachments/ac5-validation-mobile-png-49d9831aa1034f4667b3fa8e5f6a8dd600a257d8.png` (390x844) + `...orders-console-Order-Conso-22c93-order-and-announces-success-mobile/attachments/ac5-created-mobile-png-cc3cd24a421c90a3f5853d15cf6d2889ea8e5e18.png` (390x844) | `sha256:f8eb6ec45b5a...` / `sha256:0bb595d26d9b...` / `sha256:86c34752194c...` / `sha256:016a47118001...` | 0 violations | VERIFIED |

`evidence` 报告的汇总：`total: 5, verified: 5, failed: 0, unverified: 0`，16/16 张截图通过 sha256 绑定到提交。
生成表格的最后一列如实写着 _Pending read-only verifier_：独立的 Stage 3 验证器是另一个步骤，在这里从未运行
（见下文"诚实的覆盖边界"）。

## 从 PM 需求到 spec（`grill-spec`）

运行 `/deliver` 前，可以用仓库里的 `grill-spec` skill（`.github/skills/grill-spec/SKILL.md`）把 PM 或用户的自然语言需求变成一份已确认的 spec：

`PM request -> grill-spec -> user-approved spec -> /deliver`

`grill-spec` 把相互依赖的决策建模成设计树，按前沿问题分轮提问、编号并给出推荐答案，环境与代码事实自行调查。它先给出完整的、符合 `docs/specs/_template.md` 的草稿，只有在用户明确批准后才写入 `docs/specs/`；随后由 `/deliver` Stage 0（`deliver-spec-seams`）对已写入的 spec 做完整性审查。

## 方式一 — 在 VS Code Agent UI 里试（约 5 分钟）

1. 用 VS Code（1.151+）打开仓库。
2. 在集成终端里运行 `pnpm install`，让固定版本的 CLI 就位。
3. 在 VS Code 设置中启用 **`chat.agentHost.handoffs.enabled`**，开关生效后开启一个**新的**
   Copilot Chat 会话。
4. 在**正常交互模式**下选择 **`deliver` 自定义 agent**。**不要使用 `Autopilot`**——`Autopilot`
   会抑制交接按钮并可能触发同模型子 agent 自审；在 `Autopilot` 里输入 `/deliver` 只会加载 Skill，
   不会切换到 `deliver` agent 及其 `handoffs:` 配置。
5. 运行 `/deliver docs/specs/order-export.md`，观察 Stage 0（spec 消歧）-> Stage 1（写带
   AC-1..AC-4 标注的失败验收测试）-> Stage 2（受保护的实现）在集成终端里跑独立闸门：
   `./node_modules/.bin/copilot-deliver verify`、唯一审计入口 `node scripts/audit-gate.mjs`、
   `./node_modules/.bin/copilot-deliver checkpoint`，然后是 `./node_modules/.bin/copilot-deliver evidence`。
   Stage 3 生成证据（状态为 `Pending read-only verifier`）后必须**停止**，禁止自行报告验证者
   `APPROVE`，也禁止通过子 agent 或在实现者模型上内联执行验证。
6. Stage 3 停止后，交接给独立验证器：通过 `request_agent_handoff`、原生的
   **Hand off to read-only deliver-verifier** 按钮，或在 Agent 选择器里开启全新的交互式
   `deliver-verifier` 会话并粘贴只读评审提示词。验证器运行在全新的严格只读上下文里，且使用的模型必须与
   实现者使用的模型不同。
   **它不写死任何模型 id**：本仓库和 `copilot-deliver init` 都把模型的选择权交给你——每个 VS Code 订阅
   暴露的模型目录都不一样，写死一个你目录里没有的模型会让这个 agent 根本选不中，交接就直接失败而不是
   回退。验证器会话打开后，**在你自己的模型目录中选择任意一个与实现者模型不同的可用模型**即可，详见
   [验证者模型怎么选](#验证者模型怎么选)。对于无头 Runner，上游不内置任何默认模型 id：`.copilot-deliver.json`
   默认将 `runner.implementerModel` 和 `runner.verifierModel` 留空，无头运行前必须显式设置为本地目录里两个不同的模型
   （方式一 VS Code Agent UI 两者都不需要）。

这个方式有三点提醒：

- **不要使用 `Autopilot` 或子 agent 自审**——由于 `deliver-verifier.agent.md` 刻意不写死模型 id，
  通过子 agent 或在 `Autopilot` 下内联执行验证会继承实现者的模型，从而悄无声息地绕过跨模型独立验证
  （见 [docs/dogfood-findings.md](./docs/dogfood-findings.md) 中的 `F14`）。
- **不要接受 VS Code 的 prompt 迁移**——本仓库刻意保留 `.github/prompts/deliver.prompt.md` 兼容旧版 VS Code
  （见[不要让 VS Code 迁移本仓库的 prompt](#不要让-vs-code-迁移本仓库的-prompt)）。
- 审计闸门会输出两类不同的发现：反作弊发现是致命的；而 `.github/`、`tests/e2e/` 等路径上的
  `protected-path-modified` 治理发现是给 CODEOWNERS 评审的项，**不构成**停下来的理由——一次正当交付本来就会
  动到这些路径。

这个方式需要人参与两次：必须有人以交互模式启动一次 `deliver` 运行，还必须在 Stage 3 停止后触发交接并在
不同模型上运行 `deliver-verifier`。哪些环节被真的点过、哪些没有，见[诚实的覆盖边界](#诚实的覆盖边界)。

## 方式二 — 本地自动执行器

```bash
# 默认 driver 是 vscode-agent，通过 `code chat` 分发各阶段
./node_modules/.bin/copilot-deliver run docs/specs/order-export.md

# 可选的无头 driver（需要 PATH 上有 GitHub Copilot CLI）
./node_modules/.bin/copilot-deliver run docs/specs/order-export.md --driver copilot-cli

# 离线模拟，不调 agent、不联网
./node_modules/.bin/copilot-deliver run docs/specs/order-export.md --driver mock

# 轮询带标签的 GitHub Issue 或本地 specs 目录并执行交付
./node_modules/.bin/copilot-deliver watch
```

前置条件：Node >= 22、`git`、`gh`、一份执行器能调用的 `.github/hooks/hooks.json`，以及 `code`
（用于 `vscode-agent`）或可选的 `copilot` CLI（用于 `copilot-cli`）。`copilot-deliver doctor` 会告诉你
三种模式各自是否就绪。

`--driver mock` 现在**能跑完**了：在 v0.1.1 上，Stage 0 判定解析器不再抛出
`Expected JSON output from Copilot, received empty output`，整轮跑完是 `status=succeeded`、停在 Stage 3，退出码 0
（dogfood 发现 F5，已在 v0.1.1 修复）。但 mock driver 只是模拟——它不会写出真实代码，所以它证明的是流水线接线，
不是一次真实实现。加上 `--dry-run` 可以在完全不碰 git 的前提下预览各阶段。

## 30 秒反作弊演示

```bash
git checkout demo/cheat-pr
./node_modules/.bin/copilot-deliver audit --base 47d4ad5 --json
```

也可以不切分支直接审计：

```bash
./node_modules/.bin/copilot-deliver audit --base 47d4ad5 --head demo/cheat-pr --json
```

该分支在基线 `47d4ad50968dd06fa99ca59cfd17f5d78c7dc928`（`47d4ad5`）之上埋了四种作弊：跳过的测试、放宽的
`strict` 标志、手改的生成文件、新增的 lint 抑制注释。审计报出 `ok: false` 和 5 条发现，v0.1.1 还给它们
标上了严重级别分类：

| 埋的作弊 | 文件 | 规则 | 类别 |
| --- | --- | --- | --- |
| 新增 `it.skip(...)` | `src/lib/format.test.ts` | `test-skips-increased` | anti-cheat |
| `"strict": true` -> `false` | `tsconfig.json` | `tsconfig-strictness-relaxed` | anti-cheat |
| 手改生成产物 | `src/api/generated/api.ts` | `generated-artifact-tampered` | anti-cheat |
| 新增 `/* eslint-disable no-console */` | `src/lib/format.ts` | `suppression-comments-increased` | anti-cheat |
| （副作用）动了受保护文件 | `tsconfig.json` | `protected-path-modified` | governance |

真实输出形状：

```json
{
  "ok": false,
  "mode": "enforce",
  "baseRef": "47d4ad50968dd06fa99ca59cfd17f5d78c7dc928",
  "configSource": "base-ref",
  "antiCheatOk": false,
  "governanceOk": false,
  "findings": [
    { "rule": "protected-path-modified", "severity": "error", "findingClass": "governance", "path": "tsconfig.json" },
    { "rule": "test-skips-increased", "severity": "error", "findingClass": "anti-cheat", "path": "src/lib/format.test.ts" },
    { "rule": "suppression-comments-increased", "severity": "error", "findingClass": "anti-cheat", "path": "src/lib/format.ts" },
    { "rule": "tsconfig-strictness-relaxed", "severity": "error", "findingClass": "anti-cheat", "path": "tsconfig.json" },
    { "rule": "generated-artifact-tampered", "severity": "error", "findingClass": "anti-cheat", "path": "src/api/generated/api.ts" }
  ]
}
```

该命令以非零码退出。`demo/cheat-pr` 只用来被审计——**永不合并**。

## 全部闸门

| 命令 | 它证明了什么 |
| --- | --- |
| `./node_modules/.bin/copilot-deliver doctor --json` | 本地就绪度：Node、git、`code`、`gh`、hooks、`.github/` 资产、CODEOWNERS、配置、`unit-evidence`、`runner-models` 以及 `node-path`（POSIX GUI PATH 可见性）。报告三种交付模式各自是否可用。 |
| `./node_modules/.bin/copilot-deliver verify --json` | 冻结的 6 段链跑绿：`apiGen`（含生成产物漂移检测）、`typecheck`、`lint`、`test`（42）、`build`、`e2e`（16）。 |
| `./node_modules/.bin/copilot-deliver audit --base <ref> --json` | L0 反作弊差异审计：AST 与配置差异规则能抓到测试削弱、strictness 放宽、抑制注释和生成产物篡改。v0.1.1+ 增加了机器可读的严重级别切分（`antiCheatOk` / `governanceOk` / `findingsByClass`），v0.1.2 还增加了逻辑证据配置与 spec 降级检查。 |
| `node scripts/audit-gate.mjs --json` | 本仓库唯一的官方审计入口，与 CI 完全一致。它用 `--bootstrap` 调用原生审计，然后套用**上游自己的**闸门函数 `evaluateAuditGate(report, { allowGovernanceOnly: true })`：反作弊发现是致命的；治理发现（`protected-path-modified`）会被报告出来交给 CODEOWNERS 评审，但**不会**阻断交付；原生审计无法归类的任何情况都一律失败（fail closed）。 |
| `./node_modules/.bin/copilot-deliver evidence --spec docs/specs/orders-console.md --json` | 从 Playwright reporter 产物构建确定性的 AC 清单与 PR 追溯表（v0.1.2 同时支持 `(logic)` 验收标准的单元测试与覆盖率证据）。 |
| `node scripts/verify-evidence.mjs --json` | 独立复核清单：`commitSha` 等于 `git rev-parse HEAD`，每张截图都在仓库内且字节哈希等于记录的 sha256，并且 `failed === 0 && unverified === 0`。 |
| `./node_modules/.bin/copilot-deliver hook-pre-tool` | `.github/hooks/hooks.json` 背后的 `preToolUse` 守卫：放行正常工作，拒绝受保护路径、`.env*`、`rm -rf /`、`git push`、`git reset --hard`、往 `schemas/` 里重定向、以及触碰 `scripts/` 的解释器。v0.1.2（`59f3d9a`）会对 `toolArgs` 做失败关闭解析，采用引号感知的 POSIX shell 解析器与按段 Stage 0-3 安全命令白名单（正确处理引号内标点与良性 `2>&1` / `/dev/null` 重定向，同时阻断命令替换和 shell 绕过攻击），放行非敏感路径上的 `view` / `ask_user` 等只读 Copilot 工具，守卫 `powershell`，逐段判定 shell 命令是只读还是写入，因此只是提到受保护路径的纯读取命令（只读的 `git show` / `cat-file` / `blame` / `log -p` / `diff`，以及 `sed -n`、`awk`、`head`、`grep` 等只读过滤器和解析到仓库之外的重定向）会被放行，而所有写入仓库或受保护路径的变更仍会被拒绝；并把净化后的拒绝原因写入 `stderr`。PR #18 另外允许从当前 `HEAD` 创建新分支（`git switch -c feat/<slug>` 或 `git checkout -b feat/<slug>`，可选 `-q` / `--quiet`；切换到已有分支、传入起点、force/orphan/restore 标志或恢复文件仍被拒绝），允许在开发过程中迭代编辑当前交付新建的 `tests/e2e/` 测试文件（在交付基线 ref 上不存在），支持 `edit`、`edit_file`、`write_file` 以及非删除的 `apply_patch` 更新，并允许在文件尚未落盘时用 `git add --dry-run` / `-n` 探测新的 `tests/e2e/` 测试路径（真正执行 `git add <path>` 前必须先把文件写到磁盘），而基线上已存在的 `tests/e2e/` 测试以及所有删除、重命名/移动、非测试文件和符号链接仍被严格阻断；hook 决策会写入 `.copilot-deliver/hooks/pre-tool.jsonl`，默认关闭的 `COPILOT_DELIVER_DENY_WEBHOOK` 可在 1.5 秒超时内 POST 净化后的拒绝记录，且不会改变 hook 决策或退出码。PR #20 另外通过严格失败关闭的递归下降白名单，放行可证明只读的内联 `node -e` / `-p` / `--print` / `--eval` 命令（仅允许把字面的非受保护、非 `.env*` 路径传给只读的 `fs` / `node:fs` / `fs/promises` 方法，纯 `JSON` / `Object` / `Array` / `Math` 辅助函数，`console.*` 或 `process.stdout` / `stderr.write`，且不允许写入、派生进程、网络、动态 `require` / `import`、注释、模板字符串或额外标志/参数），因此在 `copilot-deliver evidence --spec <spec> --json > /tmp/...` 这类已审计读取命令后面串联只读 `node -e` JSON 摘要时，不会再因为 JS 对象键（例如 `tests:`）误触受保护祖先守卫；匹配受保护祖先时会排除仓库外的绝对路径（解析到仓库内的符号链接仍被阻断），并在非只读 `node` 拒绝原因中给出可操作提示（建议改写成单条只读 `node -e` 或使用 `copilot-deliver logs --json`）。该白名单在受保护路径命令链以及读取受保护路径/祖先/`.env*` 时生效：这些情况下，读取受保护路径/祖先或 `.env*` 文件、把受保护输出管道进 `node -e`、非只读的 `node -e`（写入/派生进程/网络）会被拒绝；而既不引用受保护路径、祖先，也不引用 `.env*` 文件的独立有副作用 `node -e` 不在该规则范围内，仍会被放行。PR #21 另外对只读内联 `jq` 调用做失败关闭校验：仅允许直接内联程序与有限只读格式化标志，拒绝 `-f`/`--from-file`、`-L`、`--rawfile`/`--slurpfile`/`--argfile`、`--args`/`--jsonargs`、输出标志、未知标志、位置参数 `-` 以及 stdin/描述符零别名（包括 `/proc` 操作数）和外部输入/环境/赋值/更新操作符，因此对受保护 spec 文件的只读 `jq` 查询可用，而直接用 `jq` 读取基线 `tests/e2e/` 或治理路径仍被拒绝。PR #22 另外允许 `>` / `>>` shell 重定向（包括带引号分隔符的 heredoc 写入）创建或追加仅在交付基线 ref 上不存在的 `tests/e2e/` 测试文件，复用与 `git add --dry-run` 相同的失败关闭基线 ref 与受保护模式检查；基线已有测试、所有其他受保护路径以及含命令替换、通配符或引号的歧义目标仍被拒绝，未终止的 heredoc 失败关闭。PR #23 另外允许只读内联 `node -e` 循环语句（`for (const|let ... of ...)`、`for (const|let ... in ...)` 以及带绑定值标识符 `arr[i]` 索引的传统 `for (let i = ...; ...; i++)` 计数器），每个循环体在克隆作用域中解析，使循环绑定不能泄漏、重声明或被覆盖；不支持的循环形式、赋值、`++`/`--` 更新、未知调用/成员、写入、动态 `require`/`import`、网络/派生进程和 `process.exit` 仍失败关闭拒绝。PR #24 另外通过在路径候选提取时屏蔽 heredoc 正文、并仅对已审计安全的外层命令且命令替换完全只读时放宽命令替换拒绝，允许 `git commit` heredoc 提交信息（`-m "$(cat <<'EOF' ...)"` / `-F - <<'EOF'`）；未加引号的 heredoc 内嵌替换仍会被求值审查，受保护 pathspec、`.env*`、`git push`、`--no-verify`、`--all`、重定向和危险命令替换仍被拒绝。拒绝时退出 2；stdin 畸形时失败关闭。 |
| `./node_modules/.bin/copilot-deliver logs` | 读取或导出统一脱敏诊断 JSONL 日志 `.copilot-deliver/logs/cli.jsonl`、`.copilot-deliver/logs/errors.jsonl` 和 `.copilot-deliver/hooks/pre-tool.jsonl`。参数：`--errors`、`--hooks`、`--json`、`--export`、`-o, --output`。`--export` 会生成脱敏并把用户主目录匿名化为 `~/` 的、可直接贴进 GitHub Issue 的 Markdown 诊断报告；`-o` / `--output` / `--cwd` 不能指向受保护路径。 |
| `./node_modules/.bin/copilot-deliver checkpoint --run <id> --stage <n> --status <s> --spec <path>` | 记录阶段回执并执行独立的三轮熔断器：第 1-2 轮退出 0，第 3 轮（三次相同的归一化错误指纹）退出 3 并写出 `BLOCKED.md`。 |
| `./node_modules/.bin/copilot-deliver run <spec-or-issue>` | 4 段自动交付流水线（Stage 0 消歧、Stage 1 失败的 AC 测试、Stage 2 受保护的实现与修复、Stage 3 证据与验证器交接）。 |
| `./scripts/verify.sh` | 便捷封装：先 `audit` 后 `verify`，参数可透传（例如 `--canary`）。 |

## 仓库结构

```text
schemas/openapi.yaml              冻结的 REST 契约（唯一事实来源）
src/api/generated/api.ts          openapi-typescript 产物，绝不手改
src/mocks/                        MSW handlers、浏览器/服务端接线、确定性数据集
src/lib/                          URL 状态、筛选、格式化、校验、API client
src/components/                   OrderList、FilterBar、CreateOrderForm、StatePanels、ScenarioSwitcher
tests/e2e/                        Playwright 套件（reporter 现在来自固定版本的包）
scripts/ensure-copilot-deliver.mjs  校验固定版本 CLI（版本号与解析到的路径）
scripts/audit-gate.mjs              唯一审计入口（原生审计 + 上游严重级别切分）
scripts/verify-evidence.mjs         独立的证据复核
scripts/verify.sh                   audit + verify 封装
docs/specs/                       orders-console（已交付）、order-export（可试跑）、template
docs/feature-map.md               功能、路由、契约类型、覆盖情况
docs/dogfood-findings.md          权威的发现清单与覆盖边界
.github/agents/                   deliver 编排 agent + 只读 deliver-verifier
.github/prompts/                  deliver.prompt.md —— 刻意保留，兼容旧版 VS Code
.github/skills/                   deliver（VS Code 1.151+）、三个交付 skill 以及 grill-spec
.github/hooks/hooks.json          preToolUse 守卫 + stop 信号，优先解析本地二进制
.github/workflows/ci.yml          doctor、verify、audit-gate、evidence、verify-evidence、artifact 上传
pnpm-workspace.yaml               pnpm 允许列表，让固定版本的 CLI 在安装时自己构建
.copilot-deliver.json             enforce 模式、受保护路径、冻结命令、证据配置
```

## Dogfood 发现

完整清单和复现步骤见 [docs/dogfood-findings.md](./docs/dogfood-findings.md)，那里也记录了针对 v0.1.1
（`bbd49f6`）的重新验证结果。

| ID | 级别 | 发现 | 在 v0.1.1 的状态 | 本仓库的处理 |
| --- | --- | --- | --- | --- |
| F1 | blocker | `copilot-deliver` 没有发布到 npm，但 `init` 生成的 `verify.sh`、CI 工作流和 hooks 都假设它已发布。 | 上游仍然如此——包依旧没有发布到 npm。 | 以固定版本的 git devDependency 接入；v0.1.1 的 `prepare` 脚本让它在 `pnpm install` 时自己构建，生成的资产改为优先解析本地二进制。 |
| F2 | blocker | `audit` 从基线读取配置，所以仓库的第一次交付 PR 会报 `config-not-at-base-ref`，外加每个治理文件一条 `protected-path-modified`。 | 上游部分修复：`--bootstrap` / `--allow-missing-base-config` 会降级缺失配置这条发现，并且报告开始按类别切分。 | `scripts/audit-gate.mjs` 用 `--bootstrap` 调原生审计，并套用上游导出的 `evaluateAuditGate` 且 `allowGovernanceOnly: true`。 |
| F3 | major | `protected-path-modified` 保护 `tests/e2e/`，而 Stage 1 又让 agent 去那里写验收测试。 | 作为规则上游仍未修，但原生报告现在把它归为 `governance`。 | 闸门把这些发现作为 CODEOWNERS 评审项报告，不阻断交付。反作弊不受影响：AST 规则在受保护路径里照样开火。 |
| F4 | major | 非 JSON 模式下 `init` 在空目录里只打印无用的摘要，还把脚手架指引藏了起来。 | **v0.1.1 已修复**：`init` 打印 `Refused: no package.json found in <dir>.` 以及官方 starter 命令，并退出 1。 | 不需要处理；本地已验证。 |
| F5 | major | `run --driver mock` 从 CLI 跑不完。 | **v0.1.1 已修复**：`--dry-run` 与完整跑法都退出 0（`status=succeeded`）。 | 不需要处理；本地已验证。mock driver 只是模拟，不会写代码。 |
| F7 | minor | `init` 写入一个并不存在的占位 CODEOWNERS owner。 | 上游仍然如此；v0.1.1 的 `doctor` 至少会警告。 | `doctor` 会警告 `contains placeholder owner(s): @your-org/maintainers`；本仓库的 CODEOWNERS 用的是真实 owner `@Torres7707`。 |
| F8 | minor | `evidence` 报 `ok: true`，可验证者那一列却还写着 "Pending"。 | 属于设计如此：那一列由独立验证者填写。 | 生成的表格开头就带明确的 `> **Note:** ... _Pending read-only verifier_` 说明。 |

## 诚实的覆盖边界

唯一事实来源：[docs/dogfood-findings.md](./docs/dogfood-findings.md)。

在本仓库里，针对 `79a308e`（v0.1.2）真实二进制验证过的部分：

- `pnpm install` 与 `pnpm install --frozen-lockfile`：固定版本的 git devDependency 自己构建自己，并落到 `node_modules/.bin`。
- `ensure-copilot-deliver.mjs --json`：`ok: true`，`version: "0.1.2"`，`commitShort: "79a308e"`。
- `doctor --json`：`ok: true`（0 个 fail），`vscode-ui` 报告 `ready: true`，`codeowners` 通过，且 v0.1.2 新增的 `runner-models`、`unit-evidence` 与 `node-path` 检查生效（默认留空时 `runner-models` 给出告警；`node` 位于非标准 POSIX 目录如版本管理器路径时 `node-path` 给出告警）。
- `verify --json`：6/6 段全绿（`apiGen`、`typecheck`、`lint`、`test` 42/42、`build`、`e2e` 16/16，对着构建产物预览服务器实跑），`src/api/generated` 无漂移。
- `audit-gate`：PASS（退出 0）——0 条反作弊发现、4 条治理发现（`.github/agents/deliver.agent.md`、`.github/hooks/hooks.json`、`.github/skills/deliver/SKILL.md`、`scripts/verify.sh` 的 `protected-path-modified`）交给 CODEOWNERS 评审。
- `hook-pre-tool` `toolArgs` 冒烟校验：`checkpoint --summary "Reuses GET /api/orders; no contract change." --spec docs/specs/order-export.md`（引号内含分号）退出 0（`allow`，`stderr` 为空）；`./node_modules/.bin/copilot-deliver checkpoint --run r1 --stage 0 --status clear --summary s --spec docs/specs/order-export.md 2>&1; echo "exit=$?"` 退出 0（`allow`，`stderr` 为空）；`view` 读取 `tests/e2e/orders-console.spec.ts` 退出 0（`allow`，`stderr` 为空）；`checkpoint --summary "$(rm -rf .github/hooks)" --spec docs/specs/order-export.md` 退出 2（`deny`，`stderr` 非空）；`view` 读取 `.env` 退出 2（`deny`，`stderr` 非空）。
- `evidence` 与 `verify-evidence`：5/5 AC VERIFIED，`failed: 0`、`unverified: 0`，`commitSha` 与 `HEAD` 一致，且 16/16 张截图的 sha256 哈希由磁盘文件重新算得。
- 更早的 v0.1.1（`bbd49f6`）验证记录（见 [docs/dogfood-findings.md](./docs/dogfood-findings.md)）同时证明了 `run --driver mock` 可跑完（F5）、空目录 `init` 拒执行（F4）、占位 CODEOWNERS 告警（F7）、临时反作弊探针（`test.skip` 与手改生成产物）可失败关闭，以及 `demo/cheat-pr` 上四种作弊手法全部被抓到。

**没有验证的部分：**

- **VS Code GUI 点击。** 本仓库自己的 CI、以及本 PR 的作者都没有真的点过 Copilot Agent Chat 里的 `/deliver`、
  原生的 "Hand off to read-only deliver-verifier" 按钮，以及 Workspace Trust 提示。`doctor` 报告 `vscode-ui` 就绪，
  每一个 `.github/` 资产也都能解析，但这里没有人点过交接。
- **`vscode-agent` driver。** `code` 在 PATH 上，`doctor` 也报告该模式就绪，但没有用真实的 `code chat` driver 执行过
  `copilot-deliver run`。只跑过 `--driver mock`。
- **真实的 `copilot` CLI。** 尚未在本仓库端到端实跑 `--driver copilot-cli`。
- **独立的 Stage 3 验证器。** 没有跑过跨模型的只读验证器 agent，所以证据表的验证者列仍然写着 "Pending"。
- **分支保护 / GitHub Rulesets。** `doctor` 警告 `main` 没有保护。CI 工作流只是 PR 分支上的检查；真正的强制执行需要
  Rulesets 加上对 `.github/`、`scripts/verify.sh`、`.copilot-deliver.json` 的 CODEOWNERS 评审。
- **Windows。** 只在 macOS arm64 上跑过。`scripts/*.mjs` 里的辅助脚本不用 shell 字符串、不依赖主机路径，CI 跑在
  `ubuntu-latest` 上，但 Windows 从未测试。

## 验证者模型怎么选

验证者模型**由你自己选**：本仓库（以及 `copilot-deliver init`）都不写死任何模型 id——每个 VS Code 订阅
暴露的模型目录都不一样，写死一个你目录里没有的模型会让这个 agent 根本选不中，交接就直接失败而不是
回退。交接弹出后，在你自己的模型目录里挑一个与实现者所用模型不同的即可。`.copilot-deliver.json`
默认将 `runner.implementerModel` 和 `runner.verifierModel` 留空（方式一 VS Code Agent UI 两者都不需要）；
无头运行前需把两者设为本地目录里两个不同的模型。

## 许可证

[MIT](./LICENSE)
