# OpenCode Git 面板

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

一个 OpenCode 插件：在 OpenCode Desktop 和终端 TUI 中探查当前目录及下级子文件夹里的 Git 仓库，查看分支与更改、暂存并提交，并在 Desktop 中提供自研差异查看器与文件右键菜单。服务端、TUI、Desktop 位于同一个项目、共享同一套 RPC 契约，不需要修改 OpenCode 源码。界面文案全部为中文，颜色跟随 OpenCode 主题。

## 安装

前置条件：已安装 OpenCode Desktop 2.5.1 或兼容版本、Node.js 24+（实测 24.22.1）、Git；运行测试还需要 Bun 1.4+（实测 1.4.4）。npm 安装时个别依赖可能提示要求更高的 Node 版本（`EBADENGINE` 警告），不影响构建和加载。

```bash
git clone https://github.com/Licheung228/opencode-git-panel.git ~/.config/opencode/plugins/git-panel-v2
cd ~/.config/opencode/plugins/git-panel-v2
npm ci
npm run build
```

1. 打开 `~/.config/opencode/opencode.json`，在 `plugins` 数组中登记插件目录（已有其他插件时追加到现有数组即可）：

   ```json
   {
     "plugins": ["./plugins/git-panel-v2"]
   }
   ```

2. 完全退出并重启 OpenCode。之后点击标签栏 `+` 选择“Git”、在输入框输入 `/git` 或按 `Cmd/Ctrl + Shift + G` 即可打开 Desktop 面板；TUI 中输入 `/git` 打开右侧面板。

`dist/gui-experimental.cjs` 已随仓库提交，Desktop 会直接加载它；只有修改 `src/gui.tsx` 或 `src/gui-styles.ts` 后才需要重新执行 `npm run build`。如果想把源码放在其他目录开发，可以把该目录软链接到 `~/.config/opencode/plugins/git-panel-v2`。

> Desktop GUI 插件入口目前仍带 `experimental` 标记。本项目在 macOS + OpenCode Desktop 2.5.1 上验证通过；OpenCode 升级后如接口有变化，可能需要适配。插件依赖 OpenCode 2.5.1 的 `@opencode/plugin` 与 `@opencode/theme` API，旧版本 OpenCode 不保证可用。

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

- Desktop 顶部探查条只保留右上角的刷新按钮（空态下同样可用），不显示仓库计数、探查深度文字或深度切换控件；探查固定为 2 层
- 多仓库时显示可折叠的仓库列表卡片：名称、分支、更改数/干净、位置、ahead/behind 与操作状态；默认选中 `enclosing` 或首个仓库，刷新后若选中的仓库仍存在则保持选中
- 选中仓库的详情：分支头、提交框、四种状态分组（合并冲突 / 暂存的更改 / 更改 / 未跟踪的文件）可折叠，折叠状态按仓库隔离；草稿按仓库分别保留
- 单文件暂存、取消暂存；分组全部暂存、全部取消暂存；冲突文件可标记为已解决；支持重命名、删除、中文/空格/通配符路径
- 重命名显示 `旧路径 → 新路径`（Desktop 显示完整路径；TUI 宽度较窄，目标与源在同一目录时只显示新文件名，跨目录移动时显示完整目标路径）
- 提交框支持多行提交信息；无暂存文件时先确认“全部暂存并提交”；成功 toast 带仓库名（多仓库时）、短哈希与提交标题
- 所有写操作都针对所选目标仓库的根目录调用，按目录串行执行；所有 Git 命令使用 `execFile` 参数数组（不经过 shell），路径使用字面量 pathspec
- **Desktop 自研差异查看器**（TUI 不包含）：点击任意文件行（合并冲突 / 暂存的更改 / 更改 / 未跟踪的文件，覆盖所有探查到的仓库与子目录仓库）在右侧面板打开一个差异标签页；可在“分栏”左右对比与“统一”单列视图之间切换（选择保存在本地，下次沿用），带 3 行上下文、旧/新行号、增删配色与行数统计、无结尾换行提示、刷新按钮，并每 2 秒静默跟随文件变化。窄屏（<768px）下点击文件行改用大尺寸对话框承载同一个查看器
- 差异支持暂存区与 `HEAD` 对比（含尚无提交、重命名用旧路径读取 `HEAD`）、暂存区与工作区对比（重命名后继续编辑也能正确比较）、未跟踪文件（空 → 工作区）、合并冲突（暂存区阶段 2 / 缺失时回退阶段 3 → 含冲突标记的工作区）；空差异（如仅权限变化）、二进制文件、超大文件（任一侧超过 512 KB 或 4000 行）、未跟踪文件夹、缺失文件与读取错误都有独立中文提示。行级差异使用自写 Myers 算法（编辑距离超过 2000 时回退整块替换），路径严格校验，不读取 `.git` 元数据或仓库外文件
- **Desktop 文件右键菜单**（自绘，中文，键盘可操作）：查看差异、用 OpenCode 打开文件、用系统默认应用打开、在访达中显示（Windows/Linux 为文件管理器）、复制路径；如原生 Review 可用，附加“用原生 Review 打开”。点击外部或 `Esc` 关闭，`↑`/`↓`/`Home`/`End` 移动，`Enter`/`Space` 执行；未跟踪文件夹、已删除文件的文件打开项禁用；Web 端无桌面能力时桌面项禁用
- 原生 Review 仅覆盖当前会话工作区所在仓库，因此只在该仓库的差异/文件行显示入口；工作区外的 HTML 文件无法由内置查看器预览，“用 OpenCode 打开文件”会自动回退到系统默认应用
- 不包含 push / pull、分支切换等操作

## 使用

### OpenCode Desktop

- 点击标签栏 `+` 选择“Git”，或在输入框输入 `/git`，或按 `Cmd/Ctrl + Shift + G`
- 命令面板中有“Git: 查看状态与提交”
- 点击右上角刷新按钮立即重扫（固定探查当前目录及下级 2 层）
- 点击仓库卡片标题折叠/展开仓库列表；点击仓库行切换详情
- 点击文件行右侧按钮暂存该文件，分组标题右侧按钮暂存整个分组；已暂存文件和分组可取消暂存
- 点击文件行主区域（或聚焦后按 `Enter` / `Space`）打开该文件的差异标签页；右键文件行（或聚焦后按 `Shift+F10` / 菜单键）打开操作菜单
- 差异标签页右上角：分栏/统一切换、“用 OpenCode 打开”（打开/预览当前文件）、刷新生效按钮；原生 Review 可用时额外显示 Review 图标按钮
- 提交框内 `Cmd/Ctrl + Enter` 快速提交已暂存内容；无暂存文件时点击“提交”会弹出确认框，确认后先暂存全部更改再提交
- 提交成功 toast 显示 `仓库名 · 短哈希 · 标题`，并清空该仓库的草稿；每 2 秒轮询刷新（差异标签页也每 2 秒静默刷新）

### 终端 TUI

- 输入 `/git`（命令面板“Suggested”中为“Git: 打开源代码管理面板”）打开右侧面板；`/git` 需要在已打开会话的界面里使用
- 顶栏显示 `⎇ Git · N 个仓库 · 已探查 X 层`；面板是内联手风琴树：`仓库 → 提示行 / 分组 → 文件`，同一时间只展开一个仓库（默认 `enclosing` 或首个，可用 `Enter` 收起到全部折叠）
- 行数超过可视区域时在列表下方显示 `末行/总行数 行`（如 `28/33 行`），光标移动时自动滚动；底部提示随光标所在行（仓库/分组/文件）变化
- 每 1.5 秒轮询刷新，执行操作或打开对话框期间暂停轮询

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

- 确认框默认焦点在“全部暂存并提交”，`Enter` 确认，`Esc` 取消；取消不会暂存或提交任何内容
- 提交信息输入框按仓库预填已保存的草稿（例如上次提交失败后保留的内容；取消对话框不会清掉已保存的草稿），提交成功或清空后清除对应仓库的草稿；空白内容不会提交
- 已知限制：OpenCode TUI 的 `dialog.prompt` 在按 `Esc` 取消时只返回 `undefined`，无法回读刚输入但尚未保存的文字，因此“输入一半直接 Esc”的内容不会被记住；提交失败后的草稿、以及按仓库隔离的草稿预填是正常的
- 提交失败会显示错误 toast（含 git 的错误信息），已保存的草稿保留，可直接按 `c` 重新提交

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

## 目录结构

- `src/index.ts`：服务端插件入口，注册 `git-panel` RPC 方法
- `src/rpc.ts`：`explore` / `status` / `stage` / `unstage` / `commit` / `diff` 的 JSON Schema 与类型契约
- `src/types.ts`：共享数据结构（`ScanDepth`、`WorkspaceRepo`、`WorkspaceResult`、`RepoStatus`、`FileDiff` 等）与 `totalChanges`
- `src/git.ts`：Git 命令封装（`execFile` 参数数组与二进制 `runGitBuffer`）、仓库探查（BFS 扫描、去重、缓存）、按目录串行的写队列
- `src/diff.ts`：单文件差异读取（各分组的旧/新侧来源、安全路径校验、二进制/大小/行数限制、自写 Myers 行级差异与 hunk 生成）
- `src/api.ts`：三端共用的类型化 RPC 客户端、分组与状态映射、展示辅助（仓库位置、页脚标签、自然排序辅助、重命名显示、`textWidth`/`fit` 中日韩宽字符感知）
- `src/tui.tsx`、`src/tui-panel.tsx`：TUI 插件注册与手风琴树面板
- `src/gui.tsx`、`src/gui-styles.ts`：Desktop GUI 插件注册、Git 面板、差异面板/窄屏对话框、文件右键菜单与样式
- `dist/gui-experimental.cjs`：Desktop 构建产物（由 `vite build` 生成）
- `test/git.test.ts`：解析、状态读取、暂存/取消暂存/提交、重命名取消暂存等回归测试
- `test/explore.test.ts`：多仓库探查（enclosing、一层/两层、忽略 `node_modules`、worktree、symlink、不可读、三级不探查、排序、缓存刷新）与展示辅助函数测试
- `test/diff.test.ts`：行拆分、Myers 差异、hunk 构建、各分组差异（部分暂存、尚无提交、未跟踪与文件夹、重命名、删除、二进制、超大文件、冲突、仅权限变更、大改写回退、路径校验、RPC schema 对齐）测试

## 开发

```bash
# 在仓库目录执行
npm ci                          # 安装开发依赖
npm run typecheck               # 服务端 + TUI + GUI 类型检查
bun test                        # 单元/集成测试（使用临时仓库；当前 34 个测试，需要 Bun）
npm run build                   # 重新生成 dist/gui-experimental.cjs
# 或一次执行：npm run typecheck --silent && bun test && npx vite build
```

修改 GUI 代码并重新构建后，OpenCode Desktop 会热重载插件 bundle，等 2～3 秒或重新打开面板即可；修改服务端或 TUI 代码后，重启 OpenCode / 重新打开 TUI 会话生效。

## 许可证

[MIT](LICENSE) © 2026 Li (Licheung228)
