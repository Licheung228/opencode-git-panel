# OpenCode Git 面板

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

一个 OpenCode 插件：在 OpenCode Desktop 和终端 TUI 中探查当前目录及下级子文件夹里的 Git 仓库，查看分支与更改、暂存并提交。Desktop 端提供宿主原生差异视图和中文文件右键菜单；服务端、TUI、Desktop 位于同一个项目、共享同一套 RPC 契约，不需要修改 OpenCode 源码。界面文案全部为中文，颜色跟随 OpenCode 主题。

## 版本与兼容性

当前 `main` 为 **0.2.0**，Desktop GUI 已迁移到 OpenCode 2.6.3 的 Psychoscript 插件体系（`plugin.toml` + CommonJS `.js`）。旧版 2.5.1 的 Electron/Solid `.cjs` GUI 入口在 2.6.3 中已被忽略，不能继续使用。

| 版本 | OpenCode Desktop | Desktop GUI 形态 | 说明 |
| --- | --- | --- | --- |
| `0.2.0`（当前） | **2.6.3+** | Psychoscript：`gui/plugin.toml` + `gui/*.js` | 已在 macOS + OpenCode Desktop 2.6.3 的隔离实例中验证；无需构建，旧版 2.5.1 无法加载此 GUI |
| `0.1.0`（`v0.1.0` 标签） | 2.5.1 | 旧 Solid/Electron 预构建 `dist/gui-experimental.cjs` | 仅用于仍停留在 2.5.1 的用户；其 GUI 在 2.6.3 中不会显示 |

- 服务端 RPC（`src/index.ts` 等）和 TUI 代码未改动；开发依赖 `@opencode/plugin` 已升级到 `^2.6.3`，类型检查通过。
- TUI 已在 macOS + OpenCode 2.6.3 上实测 `/git` 面板、仓库树渲染、`j` 移动与 `d` 切换探查深度。
- 实机验证范围仅 macOS。Windows / Linux 的系统打开、文件管理器定位等分支按平台 API 实现，但未在对应系统上实机验证。

### 从 0.1.0 迁移到 0.2.0 的变化与降级

- **不再有自绘 GUI 运行时**：Psychoscript 窗口只能使用宿主提供的声明式 `ui.*` 节点和 `ctx.GetService(...)` 服务，不能使用 Node、DOM、Solid 或任意前端依赖。因此移除了 `src/gui.tsx`、`src/gui-styles.ts`、`vite.config.ts`、`tsconfig.gui.json` 与 `dist/gui-experimental.cjs`，也不需要 `vite build`。
- **差异查看器改为宿主原生视图**：服务端仍按原算法计算行级 Myers 差异和 hunk，Desktop 把 hunk 合成为 unified patch 后交给原生 `Diff.FromPatch`，再用 `ui.diffView` 渲染“分栏 / 统一”两种模式。外观、选中和滚动行为由宿主决定，不再是旧版像素级自绘的 Solid 查看器。原生解析器拒绝 patch 或不可用时，降级为带中文提示的纯文本 `ui.code` 差异；二进制、超大文件、未跟踪文件夹、缺失文件、空差异等仍显示各自的中文提示。
- **右键菜单改为宿主原生菜单**：不再自绘菜单，菜单的方向键/首尾键/Esc 行为由宿主原生菜单负责。已验证鼠标右键，以及用 `Tab` 聚焦文件行后按 `Shift+F10` 打开同一菜单。菜单文案仍全部为中文；已删除文件和文件夹的“用 OpenCode 打开文件”“用系统默认应用打开”“用原生 Review 打开”会被禁用。
- **原生 Review 入口是可选增强**：只有宿主内置 Review 的 `review.changes` 契约已激活，并且当前会话位于该文件所属仓库内时，差异标签页和右键菜单才出现“用原生 Review 打开”。如果入口没有出现，请先用 OpenCode 的“添加标签页 → 审查”等原生入口打开一次 Review。
- **系统集成依赖宿主能力**：优先使用 `System.OpenPath` / `System.Reveal`；宿主拒绝路径时回退到 `Process.RunAsync` 调用平台命令（macOS `open` / `open -R`，Windows `explorer.exe`，Linux `xdg-open`）。在 Web 等没有桌面能力的平台，这些操作会返回中文错误提示。工作区外的 HTML 文件仍会自动回退到系统默认应用；其他工作区外文件“用 OpenCode 打开文件”会报错。
- **插件能力声明**：`gui/plugin.toml` 声明了 `server-write` 与 `process`，并注册全局 Store `diffMode`。`server-write` 是因为宿主的 `Server.RpcAsync`（包括只读的 `explore` / `diff`）都归入该能力；`process` 只用于上述默认应用/文件管理器的回退启动。插件不声明 `workspace-write`，不执行任意 shell 命令；Git 写操作仍由服务端用 `execFile` 参数数组执行。
- **TUI 未受影响**：`/git` 面板的功能和按键与 0.1.0 一致；本次只更新了开发依赖并做了 2.6.3 回归。

## 安装

前置条件：OpenCode Desktop **2.6.3 或更高版本**（需支持 Psychoscript 插件）、Git。Desktop GUI 是纯 JavaScript 声明式插件，运行时不需安装 npm 依赖、不需编译。只有开发、类型检查和单元测试才需要 Node.js 24+（实测 24.22.1）与 Bun 1.4+（实测 1.4.4）；npm 安装个别依赖时可能提示要求更高的 Node 版本（`EBADENGINE` 警告），不影响类型检查、测试和加载。

```bash
git clone https://github.com/Licheung228/opencode-git-panel.git ~/.config/opencode/plugins/git-panel-v2
cd ~/.config/opencode/plugins/git-panel-v2
npm ci   # 可选：仅类型检查与单元测试需要
```

OpenCode 2.6.3 会自动发现 `~/.config/opencode/plugins/` 下的插件目录，无需编辑 `opencode.json`。插件包的 `package.json` 导出如下：

```json
{
  "exports": {
    ".": "./src/index.ts",
    "./tui": "./src/tui.tsx",
    "./gui-experimental": "./gui/plugin.toml"
  }
}
```

`./gui-experimental` 这个导出名是为了兼容宿主解析约定而保留的，现在它指向 Psychoscript 清单 `gui/plugin.toml`，不再是旧的 `.cjs` 包。如果把仓库放在其他目录，请按你所用的 OpenCode 版本文档登记本地插件目录。

完全退出并重启 OpenCode 后生效。打开方式：在会话中按 `Cmd/Ctrl + Shift + G`，或在输入框输入 `/git`，或在命令面板选择“Git: 查看状态与提交”。TUI 中同样输入 `/git`。

> 从 0.1.0 升级：拉取最新 `main`（或切到 `v0.2.0`）后重启 OpenCode 即可，无需再运行 `npm run build`。0.1.0 的旧构建产物已从仓库移除，其源码可通过 `v0.1.0` 标签查看。若你的 OpenCode 仍是 2.5.1，请继续使用 `v0.1.0`，不要升级到 0.2.0。

## 仓库探查规则

参考 VS Code Git 扩展与 SCM 视图的做法：

- VS Code 用广度优先遍历（`scanWorkspaceFolders` / `traverseWorkspaceFolder`）从工作区根向下寻找带 `.git` 的子目录；默认 `git.repositoryScanMaxDepth = 1`、`git.repositoryScanIgnoredFolders = ["node_modules"]`，不跟随符号链接，不进入 `.git`。
- SCM 在存在多个仓库时显示仓库列表，可折叠、可按仓库筛选；同名仓库用父路径消歧。本插件借用这些思路，但不受 VS Code 的 1 层默认限制。

本插件的行为：

1. **先找当前目录所在的仓库**：当前目录或任一祖先目录是仓库时，作为 `enclosing` 仓库列出（相对位置为 `.` 或 `../..`，排在第一位）。
2. **再向下探查子文件夹**：广度优先扫描当前目录下 **1～2 层真实子目录**。Desktop 固定使用 **2 层**；TUI 默认 **2 层**，可按 `d` 切换到 1 层。候选目录必须直接包含 `.git`（普通仓库是目录，worktree / 子模块是文件），随后用 `git rev-parse` 校验真实仓库根。
3. **跳过与忽略**：跳过 `.git`、`node_modules`；不跟随符号链接；不可读或已删除的目录静默忽略，不影响其余仓库。
4. **去重与排序**：按规范路径（realpath）去重，只保留相对深度在 1～`depth` 之间的仓库；嵌套的仓库根同样归并。`enclosing` 仓库优先，其余按相对路径自然排序（例如 `group/api`、`group/web`）。已列出的仓库不会重复出现。
5. **刷新与缓存**：目录扫描候选缓存 4 秒，轮询状态时不会每个周期都重走目录树；手动刷新（Desktop 右上角刷新按钮、TUI `r`）、TUI 切换深度，以及暂存/取消暂存/提交后会立即强制重扫。每个仓库的 `git status` 始终实时读取。
6. **空态与单仓库**：没有发现仓库时显示引导空态、当前目录、探查深度与已检查的子目录数；只有一个仓库时不显示仓库选择卡片，直接展示详情与完整路径。

## 功能

### Desktop（Psychoscript）

- 顶部探查条只保留右上角的刷新按钮（空态下同样可用），不显示仓库计数、探查深度文字或深度切换控件；探查固定为 2 层。
- 多仓库时显示可折叠的仓库列表卡片：名称、分支、更改数/干净、位置、ahead/behind 与操作状态；默认选中 `enclosing` 或首个仓库，刷新后若选中的仓库仍存在则保持选中。
- 选中仓库的详情：分支头、提交框、四种状态分组（合并冲突 / 暂存的更改 / 更改 / 未跟踪的文件）可折叠，折叠状态按仓库隔离；提交草稿按仓库分别保留在面板内存中。
- 单文件暂存、取消暂存；分组全部暂存、全部取消暂存；冲突文件可点击“标记为已解决”（即暂存该文件）；支持重命名、删除、中文/空格/通配符路径。
- 重命名文件行显示新文件名并附 `← 旧路径`；无障碍标签与右键菜单标题显示 `旧路径 → 新路径`。
- 提交框支持多行提交信息（`Cmd/Ctrl + Enter` 提交）；空消息会提示“无法提交 / 请先输入提交信息”；工作区干净时提示“没有可提交的更改”；无暂存文件时先弹出中文确认框“全部暂存并提交”，取消不会暂存或提交，草稿保留；提交成功后 toast 显示 `仓库名 · 短哈希 · 提交标题` 并清空该仓库草稿。
- 所有写操作都针对所选目标仓库的根目录调用；所有 Git 命令由服务端用 `execFile` 参数数组执行（不经过 shell），路径使用字面量 pathspec。
- **差异标签页**：点击任意文件行（合并冲突 / 暂存的更改 / 更改 / 未跟踪的文件，覆盖所有探查到的仓库与子目录仓库）在右侧面板打开实例标签页，标题为 `文件名 · 仓库名`；支持同一文件在不同仓库/分组下分别打开，重启后由宿主恢复已打开的标签页并自动重新加载。
  - 差异内容由宿主原生 `ui.diffView` 渲染，可在“分栏”左右对比与“统一”单列视图间切换；选择通过宿主全局 Store `diffMode` 保存，重启后沿用。
  - 标签页头部显示文件名、仓库相对路径、仓库名、分组、`+新增 / −删除` 行数与比较方向标签（如 `暂存区 → 工作区`）；“用 OpenCode 打开”在文件可打开时显示；Review 图标按钮仅在原生 Review 可用时显示；“刷新差异”手动强制读取。
  - 打开期间每 2 秒静默刷新当前激活的差异标签页（应用不可见时暂停，回到前台时刷新），手动刷新与轮询共用同一个串行 RPC 队列；后台轮询失败保留上一次正常差异，首次加载或手动刷新失败显示中文错误与“重试”按钮。
  - 暂存区与 `HEAD` 对比（含尚无提交、重命名用旧路径读取 `HEAD`）、暂存区与工作区对比（重命名后继续编辑也能正确比较）、未跟踪文件（空 → 工作区）、合并冲突（暂存区阶段 2 / 缺失时回退阶段 3 → 含冲突标记的工作区）均由服务端计算；行级差异使用自写 Myers 算法（编辑距离超过 2000 时回退整块替换），带 3 行上下文、旧/新行号、无结尾换行提示。路径严格校验，不读取 `.git` 元数据或仓库外文件。
  - 二进制文件、超大文件（任一侧超过 512 KB 或 4000 行）、未跟踪文件夹、缺失文件、仅权限变化等空差异、读取错误都有独立中文提示。文件在打开期间被删除后，下一次刷新会切换为“没有可显示的内容”提示；重新创建后轮询可自动恢复显示。
  - 如果原生差异解析失败或不可用，会显示“原生差异视图不可用，已切换为纯文本差异”并降级为 `ui.code` 纯文本 patch。
- **文件右键菜单**（宿主原生中文菜单）：查看差异、用 OpenCode 打开文件、用系统默认应用打开、在访达中显示（Windows 为“在文件资源管理器中显示”，Linux 为“在文件管理器中显示”）、复制路径；原生 Review 可用时附加分隔线与“用原生 Review 打开”。右键文件行，或用 `Tab` 聚焦文件行后按 `Shift+F10` 打开。未跟踪文件夹与已删除文件的打开项禁用。
- **原生 Review**：仅覆盖当前会话工作区所在仓库，因此只在该仓库的差异标签页/文件行显示入口；打开时调用宿主 `review.changes` 的 `open(sessionId)` 并 `focus(sessionId, path)` 定位到文件。
- **“用 OpenCode 打开文件”**：工作区内文件通过宿主 `Workspace.OpenFile` 在 OpenCode 文件标签页打开；工作区外 HTML 会先提示再交给系统默认应用；其他无法由内置查看器打开的文件提示错误 toast。已在真实 GUI 中验证打开文件标签页、默认应用打开（TextEdit）、在访达中显示、复制路径、暂存、中文提交、全部暂存确认框与原生 Review 打开。
- **窄屏对话框**：宿主 `Layout.Narrow()` 判定为窄屏时，点击文件行改为在宿主对话框中显示同一个差异查看器（含标题栏、关闭按钮与底部“关闭”按钮），而不是打开侧栏标签页。
- 不包含 push / pull、分支切换等操作。

### 终端 TUI（0.2.0 未改动，2.6.3 回归通过）

- 输入 `/git`（命令面板 Suggested 中为“Git: 打开源代码管理面板”）打开右侧面板；`/git` 需要在已打开会话的界面里使用，未打开会话时会提示“请先打开一个会话，再查看 Git 状态”。
- 顶栏显示 `⎇ Git · N 个仓库 · 已探查 X 层`；面板是内联手风琴树：`仓库 → 提示行 / 分组 → 文件`，同一时间只展开一个仓库（默认 `enclosing` 或首个，可用 `Enter` 收起到全部折叠）。
- 行数超过可视区域时在列表下方显示 `末行/总行数 行`（如 `28/33 行`），光标移动时自动滚动；底部提示随光标所在行（仓库/分组/文件）变化。
- 每 1.5 秒轮询刷新，执行操作或打开对话框期间暂停轮询。

| 按键 | 作用 |
| --- | --- |
| `j` / `k`、`↑` / `↓` | 在可选行之间移动（仓库、分组、文件；提示行不可选中） |
| `PgUp` / `PgDn` | 按页移动并滚动 |
| `Enter` / `Space` | 折叠或展开光标所在的仓库、分组 |
| `l` / `→` | 展开仓库或分组；若已展开则进入第一项子级 |
| `h` / `←` | 从文件跳到所属分组、从分组跳到仓库；在分组或仓库上则折叠（已折叠的仓库上再按保持折叠） |
| `s` | 文件行：暂存该文件；未暂存分组：暂存整个分组；仓库行：暂存该仓库全部更改；“暂存的更改”分组：提示该分组已暂存 |
| `u` | 已暂存的文件/分组/仓库：取消暂存对应范围；其他行：提示只有已暂存的内容可以取消暂存 |
| `a` | 暂存光标所在仓库（无光标行时为展开中的仓库）的全部更改 |
| `c` | 提交光标行所属仓库；无暂存文件时先弹出确认框“全部暂存并提交”；随后在“提交信息”输入框填写并回车提交（或点击 Submit），`Esc` 取消 |
| `d` | 切换探查深度 1 层 / 2 层 |
| `r` | 强制重新探查并刷新所有仓库状态 |
| `f` | 切换全屏 / 恢复右侧面板 |
| `q` | 关闭面板 |

对话框细节：

- 确认框默认焦点在“全部暂存并提交”，`Enter` 确认，`Esc` 取消；取消不会暂存或提交任何内容。
- 提交信息输入框按仓库预填已保存的草稿（例如上次提交失败后保留的内容；取消对话框不会清掉已保存的草稿），提交成功或清空后清除对应仓库的草稿；空白内容不会提交。
- 已知限制：OpenCode TUI 的 `dialog.prompt` 在按 `Esc` 取消时只返回 `undefined`，无法回读刚输入但尚未保存的文字，因此“输入一半直接 Esc”的内容不会被记住；提交失败后的草稿、以及按仓库隔离的草稿预填是正常的。
- 提交失败会显示错误 toast（含 git 的错误信息），已保存的草稿保留，可直接按 `c` 重新提交。

## 权限、服务与数据

| 项目 | 用途 |
| --- | --- |
| 能力 `server-write` | 通过 `Server.RpcAsync("git-panel", method, input)` 调用本插件自己的服务端 RPC：`explore` / `diff` / `stage` / `unstage` / `commit` |
| 能力 `process` | 仅在 `System.OpenPath` / `System.Reveal` 不可用或被拒绝时，回退启动系统默认应用或文件管理器；每次调用带 15 秒超时 |
| 全局 Store `diffMode` | 保存差异视图模式 `"split"` 或 `"unified"`，重启后沿用；不保存仓库内容或提交草稿 |
| 服务 `Workspace.OpenFile` / `Relative` | 把仓库相对路径解析为会话工作区内路径，并在 OpenCode 中打开文件标签页 |
| 契约 `review.changes` | 读取原生 Review 状态；仅在已激活且覆盖当前仓库时显示入口并调用 `open` / `focus` |
| 剪贴板 `System.CopyText` | “复制路径”菜单项复制文件绝对路径 |

插件不读取或修改 `opencode.json`；`gui/plugin.toml` 是插件自身清单。提交草稿只保存在当前面板进程内存中，应用重启后不保留；已打开的差异标签页和 `diffMode` 由宿主持久化。

## RPC 契约（`id: "git-panel"`）

| 方法 | 输入 | 输出 |
| --- | --- | --- |
| `explore` | `{ directory: string, depth: 1 \| 2, refresh: boolean }` | `WorkspaceResult` |
| `status` | `{ directory: string }` | `RepoStatus`（兼容旧版的单仓库查询） |
| `stage` | `{ directory: string, paths: string[] }` | `{ ok, error }`（`paths: []` 表示全部） |
| `unstage` | `{ directory: string, paths: string[] }` | `{ ok, error }`（`paths: []` 表示全部） |
| `commit` | `{ directory: string, message: string, stageAll: boolean }` | `{ ok, error, hash, subject }`（不抛异常） |
| `diff` | `{ directory: string, path: string, origPath: string, section: "staged" \| "changes" \| "untracked" \| "conflicts" }` | `FileDiff`（不抛异常） |

`explore` 返回 `WorkspaceResult`：

```ts
interface WorkspaceResult {
  kind: "workspace" | "error"
  directory: string          // 规范化的探查目录
  depth: 1 | 2
  repos: Array<{
    root: string             // 仓库根绝对路径（已规范化）
    origin: "enclosing" | "subfolder"
    depth: number            // 相对探查目录：enclosing 为 0，其余 1 或 2
    relativePath: string     // 相对探查目录；"."、"../.."、"group/api"
    status: RepoStatus       // 与 status 方法返回的结构一致
  }>
  scanned: number            // 实际检查过的真实子目录数（不含 .git、node_modules、符号链接）
  error: string
}
```

`depth` 不是 `1` 时按 `2` 处理；`refresh: true` 跳过目录扫描缓存。实际调用里 `directory` 传具体仓库根即只操作该仓库。

`diff` 返回 `FileDiff`：

```ts
interface FileDiff {
  status: "ok" | "binary" | "too-large" | "folder" | "missing" | "error"
  directory: string          // 仓库根
  path: string               // 仓库相对 POSIX 路径
  origPath: string           // 仅 staged 重命名/复制的旧路径，其余为空
  section: "staged" | "changes" | "untracked" | "conflicts"
  oldLabel: string           // 如 "HEAD"、"暂存区"、"空"、"尚无提交"
  newLabel: string           // 如 "暂存区"、"工作区"
  oldPath: string            // 旧侧路径，无文件时为空
  newPath: string            // 新侧路径，无文件时为空
  additions: number
  deletions: number
  hunks: Array<{
    oldStart: number
    oldLines: number
    newStart: number
    newLines: number
    lines: Array<{
      kind: "context" | "add" | "del"
      oldNumber: number      // 旧侧 1 起始行号，新增行为 0
      newNumber: number      // 新侧 1 起始行号，删除行为 0
      text: string
      noNewline: boolean     // 该侧最后一行且无结尾换行
    }>
  }>
  error: string
  message: string            // 非 ok 状态或无差异时的中文说明
}
```

Psychoscript 窗口通过 `Server.RpcAsync("git-panel", method, input)` 调用上述方法：宿主返回 `{ ok, status, json, text, error }`，成功时实际结果在 `json.output`。`gui/init.js` 把请求排成单一队列逐个发送并设置 30 秒超时，避免轮询与手动刷新重叠时丢失响应；`gui/diff.js` 用 `patchFromFileDiff` 把 `FileDiff` 合成为 unified patch 交给原生 `Diff.FromPatch`。

## 目录结构

- `src/index.ts`：服务端插件入口，注册 `git-panel` RPC 方法
- `src/rpc.ts`：`explore` / `status` / `stage` / `unstage` / `commit` / `diff` 的 JSON Schema 与类型契约
- `src/types.ts`：共享数据结构（`ScanDepth`、`WorkspaceRepo`、`WorkspaceResult`、`RepoStatus`、`FileDiff` 等）与 `totalChanges`
- `src/git.ts`：Git 命令封装（`execFile` 参数数组与二进制 `runGitBuffer`）、仓库探查（BFS 扫描、去重、缓存）、按目录串行的写队列
- `src/diff.ts`：单文件差异读取（各分组的旧/新侧来源、安全路径校验、二进制/大小/行数限制、自写 Myers 行级差异与 hunk 生成）
- `src/api.ts`：三端共用的类型化 RPC 客户端、分组与状态映射、展示辅助（仓库位置、页脚标签、自然排序辅助、重命名显示、`textWidth`/`fit` 中日韩宽字符感知）
- `src/tui.tsx`、`src/tui-panel.tsx`：TUI 插件注册与手风琴树面板
- `gui/plugin.toml`：Psychoscript 插件清单（`id = "git-panel"`、`version = "0.2.0"`、`contract = "1.21"`、能力与 `diffMode` Store）
- `gui/package.json`：`{"type":"commonjs"}`，让 `gui/*.js` 在 Psychoscript 与 Bun 测试中按 CommonJS 解析
- `gui/init.js`：窗口入口；获取宿主服务、串行 RPC 队列与超时、注册主面板/差异面板/窄屏对话框/命令/会话菜单项，连接会话与可见性信号、2 秒轮询与销毁清理
- `gui/main.js`：主 Git 面板（多仓库列表、分支与状态、提交框与确认、暂存/取消暂存、分组折叠、原生右键菜单与文件操作）
- `gui/diff.js`：差异实例标签页与窄屏对话框、原生 `Diff.FromPatch` + `ui.diffView`、纯文本降级、差异加载/刷新/轮询与文档释放
- `gui/actions.js`：文件动作（用 OpenCode 打开、系统默认应用、文件管理器定位、复制路径、原生 Review），平台回退与中文错误提示
- `gui/logic.js`：无宿主依赖的纯函数（状态/路径/重命名展示、差异标签编解码、`patchFromFileDiff`、`plainDiffFromFileDiff`、`sameDiff`、错误格式化等）
- `test/git.test.ts`：解析、状态读取、暂存/取消暂存/提交、重命名取消暂存等回归测试
- `test/explore.test.ts`：多仓库探查（enclosing、一层/两层、忽略 `node_modules`、worktree、symlink、不可读、三级不探查、排序、缓存刷新）与展示辅助函数测试
- `test/diff.test.ts`：行拆分、Myers 差异、hunk 构建、各分组差异（部分暂存、尚无提交、未跟踪与文件夹、重命名、删除、二进制、超大文件、冲突、仅权限变更、大改写回退、路径校验、RPC schema 对齐）测试
- `test/gui-logic.test.ts`：Psychoscript 纯函数测试（路径与仓库标签、状态/提交提示、差异标签编解码、`sameDiff`、`canOpenDiff`、patch/plain diff 生成、错误详情格式化）
- `test/gui-actions.test.ts`：文件动作测试（平台标签、可打开性、默认应用与文件管理器回退、复制路径、用 OpenCode 打开及工作区外 HTML 回退、原生 Review 可用性/打开、动作分发与中文错误 toast）

0.1.0 的旧 Desktop 源文件（`src/gui.tsx`、`src/gui-styles.ts`、`vite.config.ts`、`tsconfig.gui.json`、`dist/gui-experimental.cjs`）已删除，可在 `v0.1.0` 标签或 Git 历史中查阅。

## 开发与验证

```bash
# 在仓库目录执行
npm ci                           # 安装开发依赖
npm run typecheck --silent       # tsc 检查服务端 + TUI；node --check 检查 gui/*.js
bun test                         # 96 个测试（服务端 + TUI 辅助 + Psychoscript 纯函数/动作），需要 Bun
# 或一次执行：npm run typecheck --silent && bun test
```

- 0.2.0 起不再需要 `vite build`，`npm run build` 脚本与 Vite 配置已移除；`gui/*.js` 是直接运行的 Psychoscript CommonJS 源码，没有编译产物。
- 修改 `gui/*.js` 或 `gui/plugin.toml` 后需要重启 OpenCode Desktop（或在隔离实例中用 `--plugin-dir <插件目录>` 启动）才能加载新代码；修改服务端 `src/` 后同样需要重启 OpenCode。
- 真机验证建议使用隔离的 OpenCode 数据目录与测试仓库，避免影响正在使用的 OpenCode 会话。本仓库的验证包括：真实 Desktop 2.6.3 隔离实例（通过 `--plugin-dir` 指向插件包目录，由 `package.json` 的 `./gui-experimental` 导出解析到 `gui/plugin.toml`）中的多仓库面板、暂存/取消暂存、中文提交、无暂存确认框、空消息校验、`Cmd/Ctrl + Enter` 提交、草稿隔离、轮询自动刷新、缺失文件刷新与恢复、原生差异分栏/统一与 `diffMode` 重启持久化、右键菜单（含 `Shift+F10`）、复制路径、默认应用打开、访达显示、用 OpenCode 打开文件、原生 Review 入口、窄屏对话框；以及 OpenCode 2.6.3 TUI 的 `/git` 面板回归。原生解析失败时的纯文本降级与各平台回退分支由 `test/gui-logic.test.ts`、`test/gui-actions.test.ts` 覆盖，未在 Windows / Linux 真机上验证。

## 许可证

[MIT](LICENSE) © 2026 Li (Licheung228)
