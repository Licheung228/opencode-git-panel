/** @jsxImportSource @opentui/solid */
import { TextAttributes } from "@opentui/core"
import type { Context, PanelInput } from "@opencode/plugin/tui/context"
import { For, Show, createMemo, createSignal, onCleanup } from "solid-js"
import {
  basename,
  branchLabel,
  compactDisplayPath,
  displayPath,
  errorText,
  fit,
  gitApi,
  operationLabel,
  repoName,
  rowKey,
  sectionsOf,
  statusLetter,
  statusTone,
  textWidth,
  unstagePaths,
} from "./api"
import type { Section } from "./api"
import type { FileChange, RepoStatus, ScanDepth, StageResult, WorkspaceRepo, WorkspaceResult } from "./types"
import { totalChanges } from "./types"

type Row =
  | { type: "repo"; id: string; root: string; repo: WorkspaceRepo; expanded: boolean }
  | { type: "info"; id: string; root: string; text: string; tone: "muted" | "success" | "danger" }
  | {
      type: "section"
      id: string
      root: string
      section: Section["key"]
      title: string
      count: number
      expanded: boolean
    }
  | { type: "file"; id: string; root: string; section: Section["key"]; file: FileChange; key: string }

type SelectableRow = Exclude<Row, { type: "info" }>

type Palette = Record<
  "text" | "muted" | "faint" | "accent" | "success" | "warning" | "danger" | "info" | "selected" | "border",
  any
>

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]
const MAX_SCAN_DEPTH: ScanDepth = 2
const REPO_PREFIX = 3 // cursor gutter + chevron + space
const NESTED_PREFIX = 6 // indent (2) + cursor gutter + space + status letter/chevron + space

export function GitPanel(props: { context: Context; panel: PanelInput }) {
  const context = props.context
  const panel = props.panel
  const theme = context.theme
  const git = gitApi(context.client)

  const [workspace, setWorkspace] = createSignal<WorkspaceResult | null>(null)
  const [error, setError] = createSignal("")
  const [busy, setBusy] = createSignal("")
  const [cursor, setCursor] = createSignal(0)
  const [scrollTop, setScrollTop] = createSignal(0)
  const [frame, setFrame] = createSignal(0)
  const [depth, setDepth] = createSignal<ScanDepth>(MAX_SCAN_DEPTH)
  const [expandedRoot, setExpandedRoot] = createSignal<string | null>(null)
  const [collapsedSections, setCollapsedSections] = createSignal<Record<string, boolean>>({})
  const [drafts, setDrafts] = createSignal<Record<string, string>>({})

  let dialogOpen = false
  let disposed = false
  let inFlight: Promise<void> | null = null
  let token = 0
  let lastJson = ""

  const directory = () => {
    const session = context.data.session.get(panel.sessionID)
    return session?.location?.directory || context.location?.directory || context.data.location.default().directory
  }

  // ---------- colours ----------
  const colors: Palette = {
    text: theme.text.base,
    muted: theme.text.muted,
    faint: theme.text.faint,
    accent: theme.text.action.primary.base,
    success: theme.text.feedback.success.base,
    warning: theme.text.feedback.warning.base,
    danger: theme.text.feedback.error.base,
    info: theme.text.feedback.info.base,
    selected: theme.background.raised.high,
    border: theme.border.base,
  }
  const toneColor = (tone: ReturnType<typeof statusTone>) => {
    switch (tone) {
      case "success":
        return colors.success
      case "warning":
        return colors.warning
      case "danger":
        return colors.danger
      case "info":
        return colors.info
      default:
        return colors.muted
    }
  }

  // ---------- derived state ----------
  const width = () => Math.max(20, panel.width)
  const spinner = () => SPINNER_FRAMES[frame() % SPINNER_FRAMES.length]

  const repos = createMemo<WorkspaceRepo[]>(() => workspace()?.repos ?? [])
  const active = createMemo<WorkspaceRepo | undefined>(() => {
    const root = expandedRoot()
    if (!root) return undefined
    return repos().find((repo) => repo.root === root)
  })

  const sectionId = (root: string, key: string) => `${root}\u0000${key}`
  const isSectionCollapsed = (root: string, key: string) => collapsedSections()[sectionId(root, key)] === true

  const rows = createMemo<Row[]>(() => {
    const list: Row[] = []
    const contentBudget = Math.max(10, width() - 2 - NESTED_PREFIX)
    for (const repo of repos()) {
      const expanded = expandedRoot() === repo.root
      list.push({ type: "repo", id: `r:${repo.root}`, root: repo.root, repo, expanded })
      if (!expanded) continue

      const status = repo.status
      if (status.kind !== "repo") {
        list.push({
          type: "info",
          id: `i:${repo.root}:error`,
          root: repo.root,
          text: fit(`读取失败：${status.error || "未知错误"}`, contentBudget),
          tone: "danger",
        })
        continue
      }

      if (totalChanges(status) === 0) {
        list.push({
          type: "info",
          id: `i:${repo.root}:clean`,
          root: repo.root,
          text: "✓ 工作区干净，没有需要提交的更改",
          tone: "success",
        })
        if (status.unborn) {
          list.push({
            type: "info",
            id: `i:${repo.root}:unborn`,
            root: repo.root,
            text: "当前分支还没有任何提交，暂存文件后即可创建首次提交",
            tone: "muted",
          })
        }
        if (repos().length === 1) {
          list.push({
            type: "info",
            id: `i:${repo.root}:path`,
            root: repo.root,
            text: fit(repo.root, contentBudget),
            tone: "muted",
          })
        }
        continue
      }

      const hint =
        status.staged.length > 0
          ? `${status.staged.length} 个文件已暂存 · 按 c 输入提交信息`
          : "尚未暂存文件 · 按 c 提交时会询问是否全部暂存"
      list.push({
        type: "info",
        id: `i:${repo.root}:hint`,
        root: repo.root,
        text: hint,
        tone: status.staged.length > 0 ? "success" : "muted",
      })

      for (const section of sectionsOf(status)) {
        if (section.files.length === 0) continue
        const open = !isSectionCollapsed(repo.root, section.key)
        list.push({
          type: "section",
          id: `s:${repo.root}:${section.key}`,
          root: repo.root,
          section: section.key,
          title: section.title,
          count: section.files.length,
          expanded: open,
        })
        if (!open) continue
        for (const file of section.files) {
          list.push({
            type: "file",
            id: `f:${repo.root}:${section.key}:${file.path}`,
            root: repo.root,
            section: section.key,
            file,
            key: rowKey(section.key, file),
          })
        }
      }
    }
    return list
  })

  const selectableRows = createMemo<SelectableRow[]>(() =>
    rows().filter((row): row is SelectableRow => row.type !== "info"),
  )

  const selected = createMemo<SelectableRow | undefined>(() => {
    const list = selectableRows()
    if (list.length === 0) return undefined
    return list[Math.max(0, Math.min(cursor(), list.length - 1))]
  })

  const selectedRowIndex = createMemo(() => {
    const id = selected()?.id
    if (!id) return -1
    return rows().findIndex((row) => row.id === id)
  })

  const calcViewport = () => Math.max(6, (context.renderer.terminalHeight || 30) - 14)
  const [viewport, setViewport] = createSignal(calcViewport())

  const visibleRows = createMemo(() => {
    const all = rows()
    const top = Math.max(0, Math.min(scrollTop(), Math.max(0, all.length - viewport())))
    return all.slice(top, top + viewport())
  })

  function ensureVisible() {
    const rowIndex = selectedRowIndex()
    if (rowIndex < 0) {
      if (scrollTop() !== 0) setScrollTop(0)
      return
    }
    const height = viewport()
    let top = scrollTop()
    if (rowIndex < top) top = rowIndex
    else if (rowIndex >= top + height) top = rowIndex - height + 1
    const maxTop = Math.max(0, rows().length - height)
    top = Math.max(0, Math.min(top, maxTop))
    if (top !== scrollTop()) setScrollTop(top)
  }

  function moveCursorToId(id: string) {
    const index = selectableRows().findIndex((row) => row.id === id)
    if (index >= 0) setCursor(index)
  }

  function defaultRoot(result: WorkspaceResult): string {
    if (result.repos.length === 0) return ""
    const enclosing = result.repos.find((repo) => repo.origin === "enclosing")
    return (enclosing ?? result.repos[0]).root
  }

  function applyWorkspace(next: WorkspaceResult) {
    const previousRow = selected()
    const previousId = previousRow?.id
    const previousIndex = cursor()
    const previousWorkspace = workspace()
    const hadRepos = !!previousWorkspace && previousWorkspace.repos.length > 0

    setWorkspace(next)
    setExpandedRoot((current) => {
      if (current && next.repos.some((repo) => repo.root === current)) return current
      if (current === "" && hadRepos) return ""
      return defaultRoot(next)
    })

    const list = selectableRows()
    let index = previousId ? list.findIndex((row) => row.id === previousId) : -1
    if (index < 0) index = Math.min(previousIndex, Math.max(0, list.length - 1))
    setCursor(Math.max(0, index))
    ensureVisible()
  }

  function refresh(force = false): Promise<void> {
    if (inFlight) {
      if (!force) return inFlight
      // A request started before a mutation may carry stale data: wait it out, then read again.
      return inFlight.catch(() => undefined).then(() => refresh(true))
    }
    const myToken = token
    const target = directory()
    const scanDepth = depth()
    const request = git
      .explore({ directory: target, depth: scanDepth, refresh: force })
      .then((next) => {
        if (disposed || myToken !== token) return
        if (!next || next.kind === "error") {
          setError((next && next.error) || "无法读取 Git 状态")
          return
        }
        setError("")
        const json = JSON.stringify(next)
        if (json !== lastJson) {
          lastJson = json
          applyWorkspace(next)
        }
      })
      .catch((cause) => {
        if (!disposed && myToken === token) setError(errorText(cause))
      })
      .finally(() => {
        if (inFlight === request) inFlight = null
      })
    inFlight = request
    return request
  }

  // ---------- actions ----------
  function notify(message: string, variant: "info" | "warning" | "error" = "info") {
    context.ui.toast.show({ message, variant, duration: variant === "error" ? 7000 : 4000 })
  }

  async function withDialog<T>(open: () => Promise<T>): Promise<T> {
    dialogOpen = true
    try {
      return await open()
    } finally {
      dialogOpen = false
    }
  }

  async function mutate(label: string, action: () => Promise<StageResult>) {
    if (busy() || dialogOpen) return
    setBusy(label)
    try {
      const result = await action()
      if (disposed) return
      if (!result.ok) {
        const message = result.error || "Git 操作失败"
        setError(message)
        context.ui.toast.show({ title: "操作失败", message, variant: "error", duration: 7000 })
        return
      }
      setError("")
      await refresh(true)
    } catch (cause) {
      if (disposed) return
      const message = errorText(cause)
      setError(message)
      context.ui.toast.show({ title: "操作失败", message, variant: "error", duration: 7000 })
    } finally {
      if (!disposed) setBusy("")
    }
  }

  function rowRepo(row: SelectableRow | undefined): WorkspaceRepo | undefined {
    if (!row) return undefined
    return repos().find((repo) => repo.root === row.root)
  }

  function sectionFiles(status: RepoStatus, key: Section["key"]): FileChange[] {
    return sectionsOf(status).find((section) => section.key === key)?.files ?? []
  }

  function stageSelected() {
    const row = selected()
    if (!row || busy() || dialogOpen) return
    const repo = rowRepo(row)
    if (!repo || repo.status.kind !== "repo") return
    if (row.type === "file") {
      void mutate(`正在暂存 ${basename(row.file.path)}…`, () =>
        git.stage({ directory: repo.root, paths: [row.file.path] }),
      )
      return
    }
    if (row.type === "repo") {
      if (totalChanges(repo.status) === 0) {
        notify("该仓库没有可暂存的更改")
        return
      }
      void mutate(`正在暂存 ${repoName(repo.root)} 的全部更改…`, () =>
        git.stage({ directory: repo.root, paths: [] }),
      )
      return
    }
    if (row.section === "staged") {
      notify("该分组已暂存，没有可暂存的文件")
      return
    }
    const files = sectionFiles(repo.status, row.section)
    if (files.length === 0) {
      notify("所选分组没有可暂存的文件")
      return
    }
    void mutate(`正在暂存“${row.title}”分组…`, () =>
      git.stage({ directory: repo.root, paths: files.map((file) => file.path) }),
    )
  }

  function unstageSelected() {
    const row = selected()
    if (!row || busy() || dialogOpen) return
    const repo = rowRepo(row)
    if (!repo || repo.status.kind !== "repo") return
    if (row.type === "file") {
      if (row.section !== "staged") {
        notify("只有已暂存的文件可以取消暂存")
        return
      }
      void mutate(`正在取消暂存 ${basename(row.file.path)}…`, () =>
        git.unstage({ directory: repo.root, paths: unstagePaths([row.file]) }),
      )
      return
    }
    if (row.type === "section") {
      if (row.section !== "staged") {
        notify("只有已暂存的文件可以取消暂存")
        return
      }
      const files = repo.status.staged
      if (files.length === 0) return
      void mutate("正在取消暂存所选分组…", () =>
        git.unstage({ directory: repo.root, paths: unstagePaths(files) }),
      )
      return
    }
    // Repository row: unstage every staged file of that repository.
    if (repo.status.staged.length === 0) {
      notify("该仓库没有已暂存的文件")
      return
    }
    void mutate(`正在取消暂存 ${repoName(repo.root)} 的全部已暂存文件…`, () =>
      git.unstage({ directory: repo.root, paths: unstagePaths(repo.status.staged) }),
    )
  }

  function stageAll() {
    if (busy() || dialogOpen) return
    const repo = rowRepo(selected()) ?? active()
    if (!repo || repo.status.kind !== "repo") return
    if (totalChanges(repo.status) === 0) {
      notify("该仓库没有可暂存的更改")
      return
    }
    void mutate(`正在暂存 ${repoName(repo.root)} 的全部更改…`, () =>
      git.stage({ directory: repo.root, paths: [] }),
    )
  }

  async function commitFlow() {
    if (busy() || dialogOpen) return
    const repo = rowRepo(selected()) ?? active()
    const current = repo?.status
    if (!repo || !current || current.kind !== "repo") return
    const root = repo.root
    const name = repoName(root)
    const changes = totalChanges(current)
    if (changes === 0) {
      notify("没有可提交的更改")
      return
    }
    let stageAllFirst = false
    if (current.staged.length === 0) {
      const confirmed = await withDialog(() =>
        context.ui.dialog.confirm({
          title: "提交更改",
          message: `仓库“${name}”没有暂存的文件。是否暂存全部 ${changes} 项更改并提交？`,
          label: { confirm: "全部暂存并提交", cancel: "取消" },
        }),
      )
      if (!confirmed || disposed) return
      stageAllFirst = true
    }
    const typed = await withDialog(() =>
      context.ui.dialog.prompt({
        title: "提交信息",
        description: stageAllFirst
          ? `将先暂存 ${name} 的全部更改，再提交`
          : `将提交 ${name} 的 ${current.staged.length} 个暂存文件`,
        placeholder: "描述本次更改",
        value: drafts()[root] ?? "",
      }),
    )
    if (typed === undefined || disposed) return
    setDrafts((previous) => ({ ...previous, [root]: typed }))
    const text = typed.trim()
    if (!text) return
    setBusy("正在提交…")
    try {
      const result = await git.commit({ directory: root, message: text, stageAll: stageAllFirst })
      if (disposed) return
      if (!result.ok) {
        const failure = result.error || "git commit 失败"
        setError(`提交失败：${failure}`)
        context.ui.toast.show({ title: "提交失败", message: failure, variant: "error", duration: 8000 })
        return
      }
      setError("")
      setDrafts((previous) => ({ ...previous, [root]: "" }))
      const prefix = repos().length > 1 ? `${name} · ` : ""
      context.ui.toast.show({
        title: "提交成功",
        message: `${prefix}${result.hash ? `${result.hash} ${result.subject}` : result.subject}`,
        variant: "success",
      })
      await refresh(true)
    } catch (cause) {
      if (disposed) return
      const failure = errorText(cause)
      setError(`提交失败：${failure}`)
      context.ui.toast.show({ title: "提交失败", message: failure, variant: "error", duration: 8000 })
    } finally {
      if (!disposed) setBusy("")
    }
  }

  function move(delta: number) {
    const list = selectableRows()
    if (list.length === 0) return
    const next = Math.max(0, Math.min(list.length - 1, cursor() + delta))
    if (next === cursor()) return
    setCursor(next)
    ensureVisible()
  }

  function movePage(direction: 1 | -1) {
    move(direction * Math.max(1, viewport() - 1))
  }

  // ---------- folding / tree navigation ----------
  function toggleRepo(root: string) {
    const id = `r:${root}`
    setExpandedRoot((current) => (current === root ? "" : root))
    moveCursorToId(id)
    ensureVisible()
  }

  function toggleSection(row: Extract<SelectableRow, { type: "section" }>) {
    const id = sectionId(row.root, row.section)
    setCollapsedSections((previous) => ({ ...previous, [id]: !previous[id] }))
    moveCursorToId(row.id)
    ensureVisible()
  }

  function toggleSelected() {
    const row = selected()
    if (!row || busy() || dialogOpen) return
    if (row.type === "repo") {
      toggleRepo(row.root)
      return
    }
    if (row.type === "section") toggleSection(row)
  }

  function expandSelected() {
    const row = selected()
    if (!row || busy() || dialogOpen) return
    if (row.type === "repo") {
      if (expandedRoot() !== row.root) {
        toggleRepo(row.root)
        return
      }
      // Already expanded: move to the first selectable child (sections, or nothing when clean).
      const list = rows()
      const index = list.findIndex((item) => item.id === row.id)
      const nextRepo = list.findIndex((item, i) => i > index && item.type === "repo")
      const stop = nextRepo === -1 ? list.length : nextRepo
      for (let i = index + 1; i < stop; i++) {
        const child = list[i]
        if (child.type !== "info") {
          moveCursorToId(child.id)
          ensureVisible()
          break
        }
      }
      return
    }
    if (row.type === "section") {
      const id = sectionId(row.root, row.section)
      if (isSectionCollapsed(row.root, row.section)) {
        setCollapsedSections((previous) => ({ ...previous, [id]: false }))
        moveCursorToId(row.id)
        ensureVisible()
        return
      }
      const list = rows()
      const index = list.findIndex((item) => item.id === row.id)
      const child = list[index + 1]
      if (child && child.type === "file") {
        moveCursorToId(child.id)
        ensureVisible()
      }
    }
  }

  function collapseSelected() {
    const row = selected()
    if (!row || busy() || dialogOpen) return
    if (row.type === "repo") {
      if (expandedRoot() === row.root) toggleRepo(row.root)
      return
    }
    if (row.type === "file") {
      moveCursorToId(`s:${row.root}:${row.section}`)
      ensureVisible()
      return
    }
    const id = sectionId(row.root, row.section)
    if (!isSectionCollapsed(row.root, row.section)) {
      setCollapsedSections((previous) => ({ ...previous, [id]: true }))
      moveCursorToId(row.id)
      ensureVisible()
      return
    }
    moveCursorToId(`r:${row.root}`)
    ensureVisible()
  }

  function toggleDepth() {
    if (busy() || dialogOpen) return
    // Responses started for the previous depth must not overwrite the new listing.
    token++
    inFlight = null
    lastJson = ""
    setDepth((current) => (current === 2 ? 1 : 2))
    setError("")
    void refresh(true)
  }

  // ---------- keyboard ----------
  context.keymap.layer(() => ({
    enabled: () => panel.focused && !dialogOpen,
    commands: [
      { id: "git-panel.panel.down", bind: "j", run: () => move(1) },
      { id: "git-panel.panel.down-arrow", bind: "down", run: () => move(1) },
      { id: "git-panel.panel.up", bind: "k", run: () => move(-1) },
      { id: "git-panel.panel.up-arrow", bind: "up", run: () => move(-1) },
      { id: "git-panel.panel.pagedown", bind: "pagedown", run: () => movePage(1) },
      { id: "git-panel.panel.pageup", bind: "pageup", run: () => movePage(-1) },
      { id: "git-panel.panel.toggle-return", bind: "return", run: () => toggleSelected() },
      { id: "git-panel.panel.toggle-space", bind: "space", run: () => toggleSelected() },
      { id: "git-panel.panel.expand", bind: "l", run: () => expandSelected() },
      { id: "git-panel.panel.expand-right", bind: "right", run: () => expandSelected() },
      { id: "git-panel.panel.collapse", bind: "h", run: () => collapseSelected() },
      { id: "git-panel.panel.collapse-left", bind: "left", run: () => collapseSelected() },
      { id: "git-panel.panel.stage", bind: "s", run: () => stageSelected() },
      { id: "git-panel.panel.unstage", bind: "u", run: () => unstageSelected() },
      { id: "git-panel.panel.stage-all", bind: "a", run: () => stageAll() },
      { id: "git-panel.panel.commit", bind: "c", run: () => void commitFlow() },
      { id: "git-panel.panel.depth", bind: "d", run: () => toggleDepth() },
      { id: "git-panel.panel.refresh", bind: "r", run: () => void refresh(true) },
      { id: "git-panel.panel.fullscreen", bind: "f", run: () => panel.toggleFullscreen() },
      { id: "git-panel.panel.close", bind: "q", run: () => panel.close() },
    ],
  }))

  // ---------- lifecycle ----------
  const renderer = context.renderer
  const onResize = () => {
    setViewport(calcViewport())
    ensureVisible()
  }
  renderer.on("resize", onResize)

  const poll = setInterval(() => {
    if (!dialogOpen && !busy()) void refresh()
  }, 1500)
  const spin = setInterval(() => setFrame((value) => value + 1), 90)
  void refresh(true)

  onCleanup(() => {
    disposed = true
    clearInterval(poll)
    clearInterval(spin)
    renderer.off("resize", onResize)
  })

  const footerHint = () => {
    const row = selected()
    let parts: string[]
    if (row?.type === "repo") {
      parts = row.expanded
        ? ["Enter 折叠", "j/k 选择", "s 暂存全部", "c 提交", "d 探查深度", "q 关闭"]
        : ["Enter 展开", "j/k 选择", "s 暂存全部", "c 提交", "d 探查深度", "q 关闭"]
    } else if (row?.type === "section") {
      parts = ["Enter 折叠/展开", "h 返回", "s 暂存分组", "u 取消暂存", "d 探查深度", "q 关闭"]
    } else if (row?.type === "file") {
      parts = ["j/k 选择", "s 暂存", "u 取消暂存", "a 全部暂存", "c 提交", "h 收起", "q 关闭"]
    } else {
      parts = ["d 切换探查深度", "r 重新探查", "q 关闭"]
    }
    return fit(parts.join(" · "), width() - 2)
  }

  const statusLine = () => {
    if (busy()) return { text: `${spinner()} ${fit(busy(), Math.max(6, width() - 5))}`, tone: "info" as const }
    if (error() && workspace()) return { text: fit(error(), width() - 2), tone: "danger" as const }
    return undefined
  }

  const repoCountText = () => {
    const current = workspace()
    if (!current) return ""
    return ` · ${current.repos.length} 个仓库 · 已探查 ${current.depth} 层`
  }

  return (
    <box flexDirection="column" flexGrow={1}>
      {/* Header: app name + scanned repository count/depth */}
      <box height={1} paddingLeft={1} paddingRight={1} flexDirection="row">
        <text fg={colors.accent} attributes={TextAttributes.BOLD}>
          ⎇ Git
        </text>
        <Show when={repoCountText()}>
          <text fg={colors.muted}>{repoCountText()}</text>
        </Show>
      </box>

      <Show
        when={repos().length > 0}
        fallback={
          <box flexDirection="column" flexGrow={1}>
            <box height={1} />
            <Show
              when={workspace() && workspace()!.repos.length === 0}
              fallback={
                <Show
                  when={error() && !workspace()}
                  fallback={
                    <box paddingLeft={1}>
                      <text fg={colors.muted}>{`${spinner()} 正在探查 Git 仓库…`}</text>
                    </box>
                  }
                >
                  <box flexDirection="column" paddingLeft={1} paddingRight={1}>
                    <text fg={colors.danger}>{fit(`无法读取 Git 状态：${error()}`, width() - 2)}</text>
                  </box>
                </Show>
              }
            >
              <box flexDirection="column" paddingLeft={1} paddingRight={1}>
                <text fg={colors.warning}>未发现 Git 仓库</text>
                <text fg={colors.faint}>{fit(workspace()?.directory || directory(), width() - 2)}</text>
                <text fg={colors.muted}>
                  {fit(
                    `已探查当前目录及下级 ${workspace()?.depth} 层子目录，共检查 ${workspace()?.scanned} 个子目录`,
                    width() - 2,
                  )}
                </text>
                <text fg={colors.faint}>{fit("子文件夹包含 .git 时会自动列在这里", width() - 2)}</text>
              </box>
            </Show>
            <box flexGrow={1} />
            <Show when={statusLine()}>
              {(line: () => { text: string; tone: "info" | "danger" }) => (
                <box height={1} paddingLeft={1} paddingRight={1}>
                  <text fg={toneColor(line().tone)}>{line().text}</text>
                </box>
              )}
            </Show>
            <box height={1} paddingLeft={1} paddingRight={1}>
              <text fg={colors.faint}>{footerHint()}</text>
            </box>
          </box>
        }
      >
        <box height={1} />
        <box flexDirection="column" flexGrow={1}>
          <For each={visibleRows()}>
            {(row) => {
              if (row.type === "repo") {
                return <RepoRow row={row} selected={selected()?.id === row.id} width={width()} colors={colors} />
              }
              if (row.type === "info") {
                return <InfoRow row={row} width={width()} colors={colors} />
              }
              if (row.type === "section") {
                return <SectionRow row={row} selected={selected()?.id === row.id} width={width()} colors={colors} />
              }
              return (
                <FileRow
                  row={row}
                  selected={selected()?.id === row.id}
                  width={width()}
                  colors={colors}
                  toneColor={toneColor}
                />
              )
            }}
          </For>
          <Show when={rows().length > viewport()}>
            <box height={1} paddingLeft={1} paddingRight={1}>
              <text fg={colors.faint}>
                {fit(`  ${Math.min(rows().length, scrollTop() + viewport())}/${rows().length} 行`, width() - 2)}
              </text>
            </box>
          </Show>
        </box>

        <box flexGrow={1} />

        {/* Status / error line */}
        <Show when={statusLine()}>
          {(line: () => { text: string; tone: "info" | "danger" }) => (
            <box height={1} paddingLeft={1} paddingRight={1}>
              <text fg={toneColor(line().tone)}>{line().text}</text>
            </box>
          )}
        </Show>

        {/* Footer */}
        <box height={1} paddingLeft={1} paddingRight={1}>
          <text fg={colors.faint}>{footerHint()}</text>
        </box>
      </Show>
    </box>
  )
}

function RepoRow(props: { row: Extract<Row, { type: "repo" }>; selected: boolean; width: number; colors: Palette }) {
  const repo = () => props.row.repo
  const status = () => repo().status
  const ok = () => status().kind === "repo"

  const view = () => {
    const room = Math.max(10, props.width - 2 - REPO_PREFIX)
    const count = totalChanges(status())
    const summaryPlain = !ok() ? "读取失败" : count === 0 ? "✓ 干净" : `${count} 项更改`
    const summary = fit(summaryPlain, Math.max(6, Math.min(14, Math.floor(room * 0.6))))
    const leftRoom = Math.max(4, room - textWidth(summary) - 2)

    let left = ""
    let remaining = leftRoom
    const name = fit(repoName(repo().root), Math.max(4, Math.min(18, remaining)))
    left += name
    remaining -= textWidth(name)

    if (ok() && remaining > 4) {
      const branch = fit(`⎇ ${branchLabel(status())}`, remaining - 2)
      if (branch) {
        left += `  ${branch}`
        remaining -= textWidth(branch) + 2
      }
    }

    if (ok() && remaining > 3) {
      const parts: string[] = []
      if (status().operation) parts.push(operationLabel(status().operation))
      if (status().unborn) parts.push("尚无提交")
      if (status().ahead > 0) parts.push(`↑${status().ahead}`)
      if (status().behind > 0) parts.push(`↓${status().behind}`)
      const meta = parts.join(" ")
      if (meta) {
        const clipped = fit(meta, remaining - 2)
        if (clipped) left += `  ${clipped}`
      }
    }

    const pad = " ".repeat(Math.max(2, leftRoom - textWidth(left)))
    return { left, summary: pad + summary }
  }

  const summaryColor = () => {
    if (!ok()) return props.colors.danger
    return totalChanges(status()) === 0 ? props.colors.success : props.colors.warning
  }

  return (
    <box
      height={1}
      flexDirection="row"
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={props.selected ? props.colors.selected : undefined}
    >
      <text attributes={props.selected ? TextAttributes.BOLD : TextAttributes.NONE}>
        <span style={{ fg: props.selected ? props.colors.accent : props.colors.faint }}>
          {`${props.selected ? "▌" : " "}${props.row.expanded ? "▾" : "▸"} `}
        </span>
        <span style={{ fg: props.colors.text }}>{view().left}</span>
        <span style={{ fg: summaryColor() }}>{view().summary}</span>
      </text>
    </box>
  )
}

function InfoRow(props: { row: Extract<Row, { type: "info" }>; width: number; colors: Palette }) {
  return (
    <box height={1} paddingLeft={1} paddingRight={1}>
      <text fg={props.colors[props.row.tone]}>{fit(`${" ".repeat(NESTED_PREFIX)}${props.row.text}`, Math.max(4, props.width - 2))}</text>
    </box>
  )
}

function SectionRow(props: {
  row: Extract<Row, { type: "section" }>
  selected: boolean
  width: number
  colors: Palette
}) {
  const title = () =>
    fit(`${props.row.title} (${props.row.count})`, Math.max(6, props.width - 2 - NESTED_PREFIX))
  return (
    <box
      height={1}
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={props.selected ? props.colors.selected : undefined}
    >
      <text attributes={props.selected ? TextAttributes.BOLD : TextAttributes.NONE}>
        <span style={{ fg: props.colors.faint }}>{"  "}</span>
        <span style={{ fg: props.selected ? props.colors.accent : props.colors.faint }}>
          {props.selected ? "▌" : " "}
        </span>
        <span style={{ fg: props.selected ? props.colors.text : props.colors.muted }}>
          {` ${props.row.expanded ? "▾" : "▸"} `}
        </span>
        <span style={{ fg: props.colors.text }}>{title()}</span>
      </text>
    </box>
  )
}

function FileRow(props: {
  row: Extract<Row, { type: "file" }>
  selected: boolean
  width: number
  colors: Palette
  toneColor: (tone: ReturnType<typeof statusTone>) => any
}) {
  const file = () => props.row.file
  const letter = () => statusLetter(file())
  const color = () => props.toneColor(statusTone(letter()))
  const text = () => {
    const path = displayPath(file())
    const room = Math.max(8, props.width - 2 - NESTED_PREFIX)
    const shown = compactDisplayPath(file())
    return fit(shown, room)
  }
  return (
    <box
      height={1}
      flexDirection="row"
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={props.selected ? props.colors.selected : undefined}
    >
      <text attributes={props.selected ? TextAttributes.BOLD : TextAttributes.NONE}>
        <span style={{ fg: props.colors.faint }}>{"  "}</span>
        <span style={{ fg: props.selected ? props.colors.accent : props.colors.faint }}>
          {props.selected ? "▌" : " "}
        </span>
        <span style={{ fg: color() }}>{` ${letter()} `}</span>
        <span style={{ fg: props.colors.text }}>{text()}</span>
      </text>
    </box>
  )
}
