import {
  Command,
  MenuItem,
  Panel,
  Plugin,
  Style,
  usePanel,
  type Context,
  type IconName,
  type Live,
  type PanelTab,
  type SessionRef,
} from "@opencode/plugin/gui"
import { Changes } from "@opencode/plugin/gui/review"
import {
  For,
  Index,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  untrack,
  type Accessor,
  type JSX,
} from "solid-js"
import { Portal } from "solid-js/web"
import {
  basename,
  branchLabel,
  dirname,
  displayPath,
  errorText,
  gitApi,
  operationLabel,
  repoFooterLabel,
  repoLocation,
  repoName,
  sectionTitle,
  sectionsOf,
  statusLetter,
  statusTone,
  unstagePaths,
} from "./api"
import type { Section } from "./api"
import { GUI_STYLES } from "./gui-styles"
import type {
  DiffHunk,
  DiffLine,
  FileChange,
  FileDiff,
  RepoStatus,
  ScanDepth,
  StageResult,
  WorkspaceRepo,
  WorkspaceResult,
} from "./types"
import { totalChanges } from "./types"

const TAB_ID = "git"
const DIFF_PANEL_ID = "diff"
const DIFF_PREFIX = "diff:"
const DIFF_MODE_KEY = "git-panel.diff.mode"
const POLL_INTERVAL = 2000
const MAX_SCAN_DEPTH: ScanDepth = 2

const STATUS_LABELS: Record<string, string> = {
  A: "新增",
  M: "修改",
  D: "删除",
  R: "重命名",
  C: "复制",
  T: "类型变更",
  U: "未跟踪",
  "!": "合并冲突",
  "?": "未跟踪",
}

function statusLabel(file: FileChange): string {
  if (file.kind === "unmerged") return "合并冲突"
  return STATUS_LABELS[statusLetter(file)] ?? "已更改"
}

function commitHint(repo: RepoStatus): string {
  if (totalChanges(repo) === 0) return "没有可提交的更改"
  if (repo.staged.length > 0) return `${repo.staged.length} 个文件已暂存 · Ctrl/⌘ + Enter 提交`
  return "尚未暂存文件，提交时将询问是否全部暂存"
}

const gitTab: PanelTab = {
  id: TAB_ID,
  title: "Git",
  closable: "compact",
}

/** One file row as the diff panel and context menu address it. */
interface DiffRequest {
  root: string
  section: Section["key"]
  file: FileChange
}

interface DecodedDiffTab {
  root: string
  section: Section["key"]
  path: string
  origPath: string
}

type DiffMode = "split" | "unified"

function encodeDiffTab(request: DiffRequest): string {
  // Only a staged diff has a meaningful source path: worktree sections always compare the path with itself.
  const origPath = request.section === "staged" ? request.file.origPath : ""
  const payload = [request.root, request.section, request.file.path, origPath]
    .map((part) => encodeURIComponent(part))
    .join("|")
  return `${DIFF_PREFIX}${payload}`
}

function decodeDiffTab(id: string): DecodedDiffTab | null {
  if (!id.startsWith(DIFF_PREFIX)) return null
  const parts = id.slice(DIFF_PREFIX.length).split("|")
  if (parts.length !== 4) return null
  try {
    const [root, section, filePath, origPath] = parts.map((part) => decodeURIComponent(part))
    if (!root || !filePath) return null
    if (section !== "staged" && section !== "changes" && section !== "untracked" && section !== "conflicts") return null
    return { root, section, path: filePath, origPath }
  } catch {
    return null
  }
}

/** Absolute path of a repository-relative POSIX path; a trailing slash is dropped. */
function absolutePath(root: string, repoPath: string): string {
  const clean = repoPath.replace(/\/+$/, "")
  return root.endsWith("/") ? `${root}${clean}` : `${root}/${clean}`
}

function readDiffMode(fallback: DiffMode): DiffMode {
  try {
    const value = window.localStorage.getItem(DIFF_MODE_KEY)
    if (value === "split" || value === "unified") return value
  } catch {
    // Storage can be unavailable in sandboxed views; fall back to the default.
  }
  return fallback
}

function writeDiffMode(mode: DiffMode) {
  try {
    window.localStorage.setItem(DIFF_MODE_KEY, mode)
  } catch {
    // Ignore storage failures: the toggle still works for this view.
  }
}

function isHtmlPath(filePath: string): boolean {
  return /\.(html?|xhtml)$/i.test(filePath)
}

function pathWithin(root: string, target: string): boolean {
  const cleanRoot = root.replace(/\\/g, "/").replace(/\/+$/, "")
  const cleanTarget = target.replace(/\\/g, "/")
  return cleanTarget === cleanRoot || cleanTarget.startsWith(`${cleanRoot}/`)
}

/** Whether the session's repository (and therefore native Review) is the repository the file belongs to. */
function repoCoversSession(root: string, session: SessionRef): boolean {
  const directory = (session as { directory?: string }).directory
  if ((session as { pending?: boolean }).pending) return false
  if (typeof directory !== "string" || !directory) return true
  return pathWithin(root, directory)
}

type OpenOutcome = { ok: boolean; message?: string }

/**
 * Opens a file with OpenCode's built-in file viewer. The viewer refuses HTML outside the session workspace, so
 * those files fall back to the desktop's default app instead of failing with the viewer's own notice.
 */
function openWithOpenCode(ctx: Context, absolute: string, preferred?: SessionRef): OpenOutcome {
  const session = preferred ?? ctx.sessions.current()
  if (!session) return { ok: false, message: "请先打开一个会话，再打开文件。" }
  const workspace = (session as { directory?: string }).directory
  if (isHtmlPath(absolute) && typeof workspace === "string" && workspace && !pathWithin(workspace, absolute)) {
    const desktop = ctx.desktop
    if (!desktop) {
      return { ok: false, message: "工作区外的 HTML 文件无法在内置查看器中预览，请改用桌面端或系统浏览器打开。" }
    }
    ctx.toast.show({
      title: "工作区外的 HTML 文件",
      description: "内置查看器只能预览工作区内的 HTML，已交给系统默认应用打开。",
      duration: 4000,
    })
    void desktop.launch(absolute).catch((cause) => {
      ctx.toast.show({
        title: "无法用系统默认应用打开",
        description: errorText(cause),
        variant: "error",
        duration: 7000,
      })
    })
    return { ok: true }
  }
  try {
    if (ctx.links.open({ href: absolute, exact: true, session })) return { ok: true }
  } catch {
    // Fall through to the failure message.
  }
  return { ok: false, message: "当前没有可用的文件打开器，请确认文件存在且当前会话可用。" }
}

/** Avoids re-rendering the diff body when a poll returns identical contents. */
function sameDiff(previous: FileDiff | null, next: FileDiff): boolean {
  if (!previous) return false
  if (
    previous.status !== next.status ||
    previous.additions !== next.additions ||
    previous.deletions !== next.deletions ||
    previous.message !== next.message ||
    previous.error !== next.error ||
    previous.oldLabel !== next.oldLabel ||
    previous.newLabel !== next.newLabel ||
    previous.oldPath !== next.oldPath ||
    previous.newPath !== next.newPath ||
    previous.hunks.length !== next.hunks.length
  ) {
    return false
  }
  for (let h = 0; h < previous.hunks.length; h++) {
    const a = previous.hunks[h]
    const b = next.hunks[h]
    if (
      a.oldStart !== b.oldStart ||
      a.oldLines !== b.oldLines ||
      a.newStart !== b.newStart ||
      a.newLines !== b.newLines ||
      a.lines.length !== b.lines.length
    ) {
      return false
    }
    for (let i = 0; i < a.lines.length; i++) {
      const x = a.lines[i]
      const y = b.lines[i]
      if (
        x.kind !== y.kind ||
        x.oldNumber !== y.oldNumber ||
        x.newNumber !== y.newNumber ||
        x.text !== y.text ||
        x.noNewline !== y.noNewline
      ) {
        return false
      }
    }
  }
  return true
}

function FileRow(props: {
  ui: Context["ui"]
  section: Section["key"]
  file: FileChange
  busy: boolean
  onStage: (file: FileChange) => void
  onUnstage: (file: FileChange) => void
  onOpen: () => void
  onMenu: (event: MouseEvent | KeyboardEvent) => void
}) {
  const ui = props.ui
  const letter = () => statusLetter(props.file)
  const tone = () => statusTone(letter())
  const full = () => displayPath(props.file)
  const dir = () => {
    const parent = dirname(props.file.path)
    return parent ? `${parent}/` : ""
  }
  const conflict = () => props.section === "conflicts"
  const stageLabel = () => (conflict() ? "标记为已解决" : "暂存")

  return (
    <div
      class="gp-row"
      onContextMenu={props.onMenu}
      onKeyDown={(event) => {
        // Chromium does not turn Shift+F10 / the menu key into a contextmenu event on every platform.
        if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
          event.preventDefault()
          props.onMenu(event)
        }
      }}
    >
      <button
        type="button"
        class="gp-row-main"
        title={`${full()}\n点击查看差异 · 右键更多操作`}
        aria-label={`查看 ${full()} 的差异`}
        onClick={() => props.onOpen()}
      >
        <span class={`gp-status gp-tone-${tone()}`} title={statusLabel(props.file)}>
          {letter()}
        </span>
        <span class="gp-name">{basename(props.file.path)}</span>
        <span class="gp-dir">{props.file.origPath ? `← ${props.file.origPath}` : dir()}</span>
      </button>
      <span class="gp-row-actions">
        <Show
          when={props.section === "staged"}
          fallback={
            <ui.Tooltip value={stageLabel()}>
              <ui.IconButton
                icon={conflict() ? "check" : "plus"}
                label={stageLabel()}
                size="small"
                disabled={props.busy}
                onClick={() => props.onStage(props.file)}
              />
            </ui.Tooltip>
          }
        >
          <ui.Tooltip value="取消暂存">
            <ui.IconButton
              icon="minus"
              label="取消暂存"
              size="small"
              disabled={props.busy}
              onClick={() => props.onUnstage(props.file)}
            />
          </ui.Tooltip>
        </Show>
      </span>
    </div>
  )
}

function RepoPickerRow(props: {
  ui: Context["ui"]
  repo: () => WorkspaceRepo
  selected: boolean
  onSelect: (root: string) => void
}) {
  const status = () => props.repo().status
  const ok = () => status().kind === "repo"
  const count = () => totalChanges(status())
  return (
    <button
      type="button"
      class={`gp-repo-item${props.selected ? " gp-repo-item-selected" : ""}`}
      aria-pressed={props.selected}
      title={props.repo().root}
      onClick={() => props.onSelect(props.repo().root)}
    >
      <span class="gp-repo-main">
        <span class="gp-repo-line">
          <span class="gp-repo-name">{repoName(props.repo().root)}</span>
          <Show when={ok()}>
            <span class="gp-repo-branch">
              <props.ui.Icon name="branch" size="small" />
              {branchLabel(status())}
            </span>
          </Show>
          <Show when={!ok()}>
            <span class="gp-repo-badge gp-repo-badge-error">读取失败</span>
          </Show>
          <Show when={ok() && count() === 0}>
            <span class="gp-repo-badge gp-repo-badge-clean">
              <props.ui.Icon name="check" size="small" />
              干净
            </span>
          </Show>
          <Show when={ok() && count() > 0}>
            <span class="gp-repo-badge gp-repo-badge-dirty">{count()} 项更改</span>
          </Show>
        </span>
        <span class="gp-repo-line gp-repo-meta">
          <span class="gp-repo-location">{repoLocation(props.repo())}</span>
          <span class="gp-repo-flags">
            <Show when={ok() && status().ahead > 0}>
              <span class="gp-pill gp-pill-ahead" title={`领先上游 ${status().ahead} 个提交`}>
                ↑{status().ahead}
              </span>
            </Show>
            <Show when={ok() && status().behind > 0}>
              <span class="gp-pill gp-pill-behind" title={`落后上游 ${status().behind} 个提交`}>
                ↓{status().behind}
              </span>
            </Show>
            <Show when={ok() && status().operation}>
              <span class="gp-pill gp-pill-op">{operationLabel(status().operation)}</span>
            </Show>
            <Show when={ok() && status().unborn}>
              <span class="gp-pill gp-pill-neutral">尚无提交</span>
            </Show>
          </span>
        </span>
      </span>
    </button>
  )
}

function DiffNotice(props: {
  ui: Context["ui"]
  icon: IconName
  tone?: "danger" | "ok" | "muted"
  title?: string
  description?: string
  children?: JSX.Element
}) {
  return (
    <div class="gp-diff-notice">
      <div class={`gp-diff-notice-icon gp-diff-notice-${props.tone ?? "muted"}`}>
        <props.ui.Icon name={props.icon} size="large" />
      </div>
      <Show when={props.title}>
        <div class="gp-diff-notice-title">{props.title}</div>
      </Show>
      <Show when={props.description}>
        <div class="gp-diff-notice-desc">{props.description}</div>
      </Show>
      {props.children}
    </div>
  )
}

function DiffSplitLine(props: { side: "old" | "new"; line?: DiffLine }) {
  const line = () => props.line
  const tone = () => {
    const current = line()
    if (!current) return "gp-dline-empty"
    if (current.kind === "del") return "gp-dline-del"
    if (current.kind === "add") return "gp-dline-add"
    return "gp-dline-context"
  }
  const number = () => {
    const current = line()
    if (!current) return ""
    const value = props.side === "old" ? current.oldNumber : current.newNumber
    return value > 0 ? String(value) : ""
  }
  const sign = () => {
    const current = line()
    if (!current) return ""
    return current.kind === "add" ? "+" : current.kind === "del" ? "-" : " "
  }
  return (
    <div class={`gp-dline ${tone()}`} aria-hidden={line() ? undefined : "true"}>
      <span class="gp-dln">{number()}</span>
      <span class="gp-dsign">{sign()}</span>
      <span class="gp-dtext">
        {line()?.text}
        <Show when={line()?.noNewline}>
          <span class="gp-d-nonl">无结尾换行</span>
        </Show>
      </span>
    </div>
  )
}

function DiffUnifiedLine(props: { line: DiffLine }) {
  const line = () => props.line
  const tone = () =>
    line().kind === "del" ? "gp-dline-del" : line().kind === "add" ? "gp-dline-add" : "gp-dline-context"
  return (
    <div class={`gp-dline gp-dline-unified ${tone()}`}>
      <span class="gp-dln gp-dln-old">{line().oldNumber > 0 ? line().oldNumber : ""}</span>
      <span class="gp-dln gp-dln-new">{line().newNumber > 0 ? line().newNumber : ""}</span>
      <span class="gp-dsign">{line().kind === "add" ? "+" : line().kind === "del" ? "-" : " "}</span>
      <span class="gp-dtext">
        {line().text}
        <Show when={line().noNewline}>
          <span class="gp-d-nonl">无结尾换行</span>
        </Show>
      </span>
    </div>
  )
}

interface UnifiedRow {
  hunk?: string
  line?: DiffLine
}

interface SplitRow {
  hunk?: string
  old?: DiffLine
  new?: DiffLine
}

function hunkHeader(hunk: DiffHunk): string {
  return `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`
}

function DiffView(props: {
  ctx: Context
  tabId: string
  session: SessionRef
  active: () => boolean
  changes: Accessor<Live<Changes>>
  dialog?: boolean
}) {
  const ctx = props.ctx
  const ui = ctx.ui
  const git = gitApi(ctx.client)
  const target = createMemo(() => decodeDiffTab(props.tabId))

  const [diff, setDiff] = createSignal<FileDiff | null>(null)
  const [loading, setLoading] = createSignal(true)
  const [refreshing, setRefreshing] = createSignal(false)
  const [error, setError] = createSignal("")
  const [mode, setModeValue] = createSignal<DiffMode>(readDiffMode(props.dialog ? "unified" : "split"))

  let disposed = false
  let seq = 0
  let busy = false
  let leftPane: HTMLDivElement | undefined
  let rightPane: HTMLDivElement | undefined
  let wasActive = true

  function setMode(next: DiffMode) {
    setModeValue(next)
    writeDiffMode(next)
  }

  async function load(manual = false) {
    const current = target()
    if (!current) {
      setLoading(false)
      setRefreshing(false)
      setError("差异标签无效或已损坏，请从 Git 面板重新打开文件。")
      return
    }
    if (busy && !manual) return
    const mySeq = ++seq
    busy = true
    if (manual) {
      setRefreshing(true)
      setError("")
    }
    try {
      const next = await git.diff({
        directory: current.root,
        path: current.path,
        origPath: current.origPath,
        section: current.section,
      })
      if (disposed || mySeq !== seq) return
      if (!next || typeof next.status !== "string") {
        if (manual || !diff()) setError("无法读取差异：服务端返回了空结果。")
        return
      }
      setError("")
      setDiff((previous) => (sameDiff(previous, next) ? previous : next))
    } catch (cause) {
      if (disposed || mySeq !== seq) return
      // A failed background poll keeps the last good diff on screen; manual refreshes and first loads report the error.
      if (manual || !diff()) setError(errorText(cause))
    } finally {
      if (mySeq === seq) {
        busy = false
        if (!disposed) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }
  }

  createEffect(() => {
    // Re-read whenever the tab or the routed session changes.
    const _id = props.tabId
    const _session = props.session.key
    void _id
    void _session
    seq++
    busy = false
    wasActive = true
    setDiff(null)
    setError("")
    setLoading(true)
    setRefreshing(false)
    untrack(() => {
      void load(false)
    })
  })

  createEffect(() => {
    void props.tabId
    const timer = setInterval(() => {
      if (disposed || busy) return
      if (document.visibilityState !== "visible") return
      if (!untrack(props.active)) return
      void load(false)
    }, POLL_INTERVAL)
    onCleanup(() => clearInterval(timer))
  })

  createEffect(() => {
    const now = props.active()
    if (now && !wasActive) {
      untrack(() => {
        if (!disposed && !busy && diff()) void load(false)
      })
    }
    wasActive = now
  })

  onMount(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible" && !disposed && !busy && props.active() && diff()) void load(false)
    }
    document.addEventListener("visibilitychange", onVisibility)
    onCleanup(() => document.removeEventListener("visibilitychange", onVisibility))
  })

  onCleanup(() => {
    disposed = true
    seq++
    busy = false
  })

  const hasHunks = createMemo(() => {
    const current = diff()
    return !!current && current.status === "ok" && current.hunks.length > 0
  })

  const unifiedRows = createMemo<UnifiedRow[]>(() => {
    const current = diff()
    if (!current || current.status !== "ok") return []
    const rows: UnifiedRow[] = []
    for (const hunk of current.hunks) {
      rows.push({ hunk: hunkHeader(hunk) })
      for (const line of hunk.lines) rows.push({ line })
    }
    return rows
  })

  const splitRows = createMemo<SplitRow[]>(() => {
    const current = diff()
    if (!current || current.status !== "ok") return []
    const rows: SplitRow[] = []
    for (const hunk of current.hunks) {
      rows.push({ hunk: hunkHeader(hunk) })
      let index = 0
      while (index < hunk.lines.length) {
        const line = hunk.lines[index]
        if (line.kind === "context") {
          rows.push({ old: line, new: line })
          index++
          continue
        }
        const deletes: DiffLine[] = []
        const adds: DiffLine[] = []
        while (index < hunk.lines.length && hunk.lines[index].kind !== "context") {
          if (hunk.lines[index].kind === "del") deletes.push(hunk.lines[index])
          else adds.push(hunk.lines[index])
          index++
        }
        const count = Math.max(deletes.length, adds.length)
        for (let pair = 0; pair < count; pair++) {
          rows.push({ old: deletes[pair], new: adds[pair] })
        }
      }
    }
    return rows
  })

  const canOpen = () => {
    const current = target()
    if (!current || current.path.endsWith("/")) return false
    const value = diff()
    if (!value) return true
    if (value.status === "folder" || value.status === "missing") return false
    if (value.status === "ok" || value.status === "binary" || value.status === "too-large") return value.newPath !== ""
    return true
  }

  const liveChanges = () => {
    const live = props.changes()
    return live.status === "active" ? live.value : undefined
  }

  const reviewAvailable = () => {
    const current = target()
    return !!liveChanges() && !!current && repoCoversSession(current.root, props.session)
  }

  function openInEditor() {
    const current = target()
    if (!current) return
    const result = openWithOpenCode(ctx, absolutePath(current.root, current.path), props.session)
    if (!result.ok) {
      ctx.toast.show({
        title: "无法用 OpenCode 打开文件",
        description: result.message ?? "当前没有可用的文件打开器。",
        variant: "error",
        duration: 7000,
      })
    }
  }

  function openReview() {
    const live = liveChanges()
    const current = target()
    if (!live || !current) return
    live.open(props.session)
    live.focus(props.session, current.path)
  }

  // Mirror both scroll offsets so long lines and distant hunks stay aligned in the two panes. Setting a value
  // that is already equal is a no-op, so the paired scroll event settles without a loop.
  function syncScroll(source: "left" | "right") {
    const from = source === "left" ? leftPane : rightPane
    const to = source === "left" ? rightPane : leftPane
    if (!from || !to) return
    if (to.scrollLeft !== from.scrollLeft) to.scrollLeft = from.scrollLeft
    if (to.scrollTop !== from.scrollTop) to.scrollTop = from.scrollTop
  }

  const displayName = () => {
    const current = target()
    return current ? basename(current.path) || current.path : "差异"
  }
  const displayFullPath = () => {
    const current = target()
    return current ? absolutePath(current.root, current.path) : ""
  }
  const displayChangePath = () => {
    const current = target()
    if (!current) return ""
    if (current.section === "staged" && current.origPath) return `${current.origPath} → ${current.path}`
    return current.path
  }

  return (
    <div
      class={`gp-diff${props.dialog ? " gp-diff-in-dialog" : ""}`}
      role="region"
      aria-label={`差异 · ${displayChangePath() || "文件"}`}
    >
      <div class="gp-diff-head">
        <div class="gp-diff-title">
          <span class="gp-diff-fileicon">
            <ui.Icon name="code-lines" size="normal" />
          </span>
          <div class="gp-diff-titlewrap">
            <div class="gp-diff-filename" title={displayFullPath()}>
              {displayName()}
            </div>
            <div class="gp-diff-filepath" title={displayFullPath()}>
              {displayChangePath()}
            </div>
          </div>
        </div>
        <div class="gp-diff-actions">
          <div class="gp-seg" role="group" aria-label="差异显示方式">
            <button
              type="button"
              class={`gp-seg-btn${mode() === "split" ? " gp-seg-active" : ""}`}
              aria-pressed={mode() === "split"}
              title="左右分栏对比旧版本与新版本"
              onClick={() => setMode("split")}
            >
              分栏
            </button>
            <button
              type="button"
              class={`gp-seg-btn${mode() === "unified" ? " gp-seg-active" : ""}`}
              aria-pressed={mode() === "unified"}
              title="上下统一视图"
              onClick={() => setMode("unified")}
            >
              统一
            </button>
          </div>
          <Show when={canOpen()}>
            <ui.Button variant="neutral" size="small" icon="open-file" onClick={openInEditor}>
              用 OpenCode 打开
            </ui.Button>
          </Show>
          <Show when={reviewAvailable() && canOpen()}>
            <ui.Tooltip value="用原生 Review 打开（当前会话仓库的未提交更改）">
              <ui.IconButton icon="review" label="用原生 Review 打开" size="small" onClick={openReview} />
            </ui.Tooltip>
          </Show>
          <ui.Tooltip value="刷新差异">
            <ui.IconButton icon="refresh" label="刷新差异" size="small" busy={refreshing()} onClick={() => void load(true)} />
          </ui.Tooltip>
        </div>
      </div>

      <div class="gp-diff-sub">
        <span class="gp-diff-repo" title={target()?.root}>
          <ui.Icon name="folder" size="small" />
          <span>{target() ? repoName(target()!.root) : ""}</span>
        </span>
        <span class="gp-diff-section">{target() ? sectionTitle(target()!.section) : ""}</span>
        <Show when={hasHunks()}>
          <span class="gp-diff-stat gp-diff-stat-add" title="新增行数">
            +{diff()!.additions}
          </span>
          <span class="gp-diff-stat gp-diff-stat-del" title="删除行数">
            −{diff()!.deletions}
          </span>
          <span class="gp-diff-range" title={`${diff()!.oldLabel} → ${diff()!.newLabel}`}>
            {diff()!.oldLabel} → {diff()!.newLabel}
          </span>
        </Show>
      </div>

      <Show when={mode() === "split" && hasHunks()}>
        <div class="gp-diff-colheads">
          <div class="gp-diff-colhead" title={diff()!.oldPath}>
            <span class="gp-diff-collabel">{diff()!.oldLabel}</span>
            <span class="gp-diff-colpath">{diff()!.oldPath || "（无文件）"}</span>
          </div>
          <div class="gp-diff-colhead" title={diff()!.newPath}>
            <span class="gp-diff-collabel gp-diff-collabel-new">{diff()!.newLabel}</span>
            <span class="gp-diff-colpath">{diff()!.newPath || "（无文件）"}</span>
          </div>
        </div>
      </Show>

      <div class={`gp-diff-body${hasHunks() ? "" : " gp-diff-body-plain"}`}>
        <Switch>
          <Match when={!target()}>
            <DiffNotice
              ui={ui}
              icon="circle-exclamation"
              tone="danger"
              title="无法显示差异"
              description="差异标签无效或已损坏，请从 Git 面板重新打开文件。"
            />
          </Match>
          <Match when={error()}>
            <DiffNotice ui={ui} icon="circle-exclamation" tone="danger" title="无法读取差异" description={error()}>
              <div class="gp-diff-notice-actions">
                <ui.Button variant="neutral" size="small" onClick={() => void load(true)}>
                  重试
                </ui.Button>
              </div>
            </DiffNotice>
          </Match>
          <Match when={!diff() && loading()}>
            <div class="gp-diff-notice">
              <ui.Loader size="large" />
              <div class="gp-diff-notice-desc">正在读取差异…</div>
            </div>
          </Match>
          <Match when={diff()}>
            {(current) => (
              <Switch>
                <Match when={current().status === "error"}>
                  <DiffNotice
                    ui={ui}
                    icon="circle-exclamation"
                    tone="danger"
                    title="无法读取差异"
                    description={current().message || current().error || "未知错误"}
                  >
                    <div class="gp-diff-notice-actions">
                      <ui.Button variant="neutral" size="small" onClick={() => void load(true)}>
                        重试
                      </ui.Button>
                    </div>
                  </DiffNotice>
                </Match>
                <Match when={current().status === "binary"}>
                  <DiffNotice
                    ui={ui}
                    icon="file-ban"
                    title="二进制文件"
                    description={current().message || "二进制文件无法显示文本差异。"}
                  />
                </Match>
                <Match when={current().status === "too-large"}>
                  <DiffNotice ui={ui} icon="file-document" title="文件过大，已跳过差异" description={current().message} />
                </Match>
                <Match when={current().status === "folder"}>
                  <DiffNotice
                    ui={ui}
                    icon="folder"
                    title="未跟踪的文件夹"
                    description={current().message || "这是一个未跟踪的文件夹，请选择其中的文件查看差异。"}
                  />
                </Match>
                <Match when={current().status === "missing"}>
                  <DiffNotice
                    ui={ui}
                    icon="file-ban"
                    title="没有可显示的内容"
                    description={current().message || "文件可能已被移除或状态已变化。"}
                  />
                </Match>
                <Match when={current().hunks.length === 0}>
                  <DiffNotice
                    ui={ui}
                    icon="circle-check"
                    tone="ok"
                    title="没有文本差异"
                    description={current().message || "两边的文本内容一致。"}
                  />
                </Match>
                <Match when={mode() === "unified"}>
                  <div class="gp-diff-uscroll">
                    <div class="gp-diff-lines">
                      <For each={unifiedRows()}>
                        {(row) => (
                          <Show
                            when={row.hunk !== undefined}
                            fallback={<DiffUnifiedLine line={row.line!} />}
                          >
                            <div class="gp-dline gp-dhunk">
                              <span class="gp-dhunk-text">{row.hunk}</span>
                            </div>
                          </Show>
                        )}
                      </For>
                    </div>
                  </div>
                </Match>
                <Match when={mode() === "split"}>
                  <div class="gp-diff-cols">
                    <div class="gp-diff-col" ref={leftPane} onScroll={() => syncScroll("left")}>
                      <div class="gp-diff-lines">
                        <For each={splitRows()}>
                          {(row) => (
                            <Show
                              when={row.hunk !== undefined}
                              fallback={<DiffSplitLine side="old" line={row.old} />}
                            >
                              <div class="gp-dline gp-dhunk">
                                <span class="gp-dhunk-text">{row.hunk}</span>
                              </div>
                            </Show>
                          )}
                        </For>
                      </div>
                    </div>
                    <div class="gp-diff-col" ref={rightPane} onScroll={() => syncScroll("right")}>
                      <div class="gp-diff-lines">
                        <For each={splitRows()}>
                          {(row) => (
                            <Show
                              when={row.hunk !== undefined}
                              fallback={<DiffSplitLine side="new" line={row.new} />}
                            >
                              <div class="gp-dline gp-dhunk">
                                <span class="gp-dhunk-text">{row.hunk}</span>
                              </div>
                            </Show>
                          )}
                        </For>
                      </div>
                    </div>
                  </div>
                </Match>
              </Switch>
            )}
          </Match>
        </Switch>
      </div>
    </div>
  )
}

interface ContextMenuState {
  request: DiffRequest
  x: number
  y: number
  trigger: HTMLElement | null
}

interface MenuEntry {
  id: string
  label: string
  icon: IconName
  disabled?: boolean
  run: () => void
}

function ContextMenu(props: {
  ctx: Context
  ui: Context["ui"]
  state: ContextMenuState
  changes: Accessor<Live<Changes>>
  onClose: (restoreFocus: boolean) => void
  onOpenDiff: (request: DiffRequest) => void
}) {
  const ctx = props.ctx
  const ui = props.ui
  // Snapshot the menu state: choosing an item closes the menu before its action runs, and the <Show>
  // accessor handed down as props.state becomes stale once the menu is gone.
  const state = props.state
  const request = state.request
  const req = () => request
  const abs = () => absolutePath(request.root, request.file.path)
  const isFolder = () => request.file.path.endsWith("/")
  const deleted = () => request.file.status === "D"
  const fileOpenable = () => !isFolder() && !deleted()
  const desktop = ctx.desktop
  const revealLabel =
    desktop?.os === "windows" ? "在文件资源管理器中显示" : desktop?.os === "linux" ? "在文件管理器中显示" : "在访达中显示"

  const [pos, setPos] = createSignal({ x: state.x, y: state.y, placed: false })
  let menuEl: HTMLDivElement | undefined
  let closed = false

  function fail(title: string, description: string) {
    ctx.toast.show({ title, description, variant: "error", duration: 7000 })
  }

  function close(restoreFocus: boolean) {
    if (closed) return
    closed = true
    props.onClose(restoreFocus)
  }

  function openEditor() {
    const result = openWithOpenCode(ctx, abs())
    if (!result.ok) fail("无法用 OpenCode 打开文件", result.message ?? "请先打开一个会话，并确认文件存在。")
  }

  function launch() {
    if (!desktop) return
    void desktop.launch(abs()).catch((cause) => fail("无法用系统默认应用打开", errorText(cause)))
  }

  function reveal() {
    if (!desktop) return
    void desktop
      .reveal(abs())
      .then((ok) => {
        if (!ok) fail("无法在文件管理器中显示", abs())
      })
      .catch((cause) => fail("无法在文件管理器中显示", errorText(cause)))
  }

  function copy() {
    void ctx.system
      .copy(abs())
      .then(() => {
        ctx.toast.show({ title: "已复制路径", description: abs(), duration: 2200 })
      })
      .catch((cause) => fail("复制失败", errorText(cause)))
  }

  function review() {
    const live = props.changes()
    if (live.status !== "active") return
    const session = ctx.sessions.current()
    if (!session) {
      fail("无法打开原生 Review", "请先打开一个会话。")
      return
    }
    live.value.open(session)
    live.value.focus(session, req().file.path)
  }

  const actions = (): MenuEntry[][] => {
    const primary: MenuEntry[] = [
      { id: "diff", label: "查看差异", icon: "code-lines", run: () => props.onOpenDiff(req()) },
      { id: "open", label: "用 OpenCode 打开文件", icon: "open-file", disabled: !fileOpenable(), run: openEditor },
      {
        id: "launch",
        label: "用系统默认应用打开",
        icon: "arrow-up-right",
        disabled: !desktop || !fileOpenable(),
        run: launch,
      },
      { id: "reveal", label: revealLabel, icon: "folder", disabled: !desktop, run: reveal },
      { id: "copy", label: "复制路径", icon: "copy", run: copy },
    ]
    const extra: MenuEntry[] = []
    const session = ctx.sessions.current()
    const reviewAvailable =
      props.changes().status === "active" && !!session && repoCoversSession(req().root, session)
    if (reviewAvailable) {
      extra.push({ id: "review", label: "用原生 Review 打开", icon: "review", disabled: !fileOpenable(), run: review })
    }
    return extra.length > 0 ? [primary, extra] : [primary]
  }

  onMount(() => {
    const el = menuEl
    if (!el) return
    const margin = 8
    const rect = el.getBoundingClientRect()
    const x = Math.max(margin, Math.min(state.x, window.innerWidth - rect.width - margin))
    const y = Math.max(margin, Math.min(state.y, window.innerHeight - rect.height - margin))
    setPos({ x, y, placed: true })
    queueMicrotask(() => {
      if (closed || !menuEl) return
      const first = menuEl.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
      ;(first ?? menuEl).focus({ preventScroll: true })
    })
    const onViewportChange = () => close(false)
    window.addEventListener("resize", onViewportChange)
    window.addEventListener("blur", onViewportChange)
    onCleanup(() => {
      window.removeEventListener("resize", onViewportChange)
      window.removeEventListener("blur", onViewportChange)
    })
  })

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    if (event.key === "Tab") {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    const el = menuEl
    if (!el) return
    const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'))
    if (buttons.length === 0) return
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    let next = -1
    if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % buttons.length
    else if (event.key === "ArrowUp") next = index <= 0 ? buttons.length - 1 : index - 1
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = buttons.length - 1
    if (next >= 0) {
      event.preventDefault()
      event.stopPropagation()
      buttons[next]?.focus({ preventScroll: true })
    }
  }

  function choose(entry: MenuEntry) {
    if (entry.disabled) return
    close(true)
    queueMicrotask(() => {
      try {
        entry.run()
      } catch (cause) {
        fail("操作失败", errorText(cause))
      }
    })
  }

  return (
    <Portal mount={document.body}>
      <div
        class="gp-ctx-layer"
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) close(true)
        }}
        onContextMenu={(event) => {
          event.preventDefault()
          close(true)
        }}
      >
        <div
          ref={(el) => {
            menuEl = el
          }}
          class="gp-ctx"
          role="menu"
          aria-label={`${displayPath(req().file)} 的操作`}
          tabIndex={-1}
          style={{
            left: `${pos().x}px`,
            top: `${pos().y}px`,
            visibility: pos().placed ? "visible" : "hidden",
          }}
          onKeyDown={onKeyDown}
          onContextMenu={(event) => {
            event.preventDefault()
            event.stopPropagation()
          }}
        >
          <For each={actions()}>
            {(group, groupIndex) => (
              <>
                <Show when={groupIndex() > 0}>
                  <div class="gp-ctx-sep" role="separator" />
                </Show>
                <For each={group}>
                  {(entry) => (
                    <button
                      type="button"
                      role="menuitem"
                      class="gp-ctx-item"
                      disabled={entry.disabled}
                      onClick={() => choose(entry)}
                    >
                      <span class="gp-ctx-icon">
                        <ui.Icon name={entry.icon} size="small" />
                      </span>
                      <span class="gp-ctx-label">{entry.label}</span>
                    </button>
                  )}
                </For>
              </>
            )}
          </For>
        </div>
      </div>
    </Portal>
  )
}

function GitPanelView(props: { ctx: Context; directory: () => string; changes: Accessor<Live<Changes>> }) {
  const ctx = props.ctx
  const ui = ctx.ui
  const git = gitApi(ctx.client)

  const [workspace, setWorkspace] = createSignal<WorkspaceResult | null>(null)
  const [error, setError] = createSignal("")
  const [busy, setBusy] = createSignal("")
  const [drafts, setDrafts] = createSignal<Record<string, string>>({})
  const [collapsed, setCollapsed] = createSignal<Record<string, boolean>>({})
  const [selectedRoot, setSelectedRoot] = createSignal<string | null>(null)
  const [pickerOpen, setPickerOpen] = createSignal(true)
  const [menu, setMenu] = createSignal<ContextMenuState | null>(null)

  let textarea: HTMLTextAreaElement | undefined
  let disposed = false
  let epoch = 0
  let inFlight: Promise<void> | null = null
  let lastJson = ""

  function fail(title: string, description: string) {
    ctx.toast.show({ title, description, variant: "error", duration: 8000 })
  }

  function defaultRoot(result: WorkspaceResult): string {
    if (result.repos.length === 0) return ""
    const enclosing = result.repos.find((repo) => repo.origin === "enclosing")
    return (enclosing ?? result.repos[0]).root
  }

  function applyWorkspace(next: WorkspaceResult) {
    const previous = workspace()
    const hadRepos = !!previous && previous.repos.length > 0
    setWorkspace(next)
    setSelectedRoot((current) => {
      if (current && next.repos.some((repo) => repo.root === current)) return current
      if (current === "" && hadRepos) return ""
      return defaultRoot(next)
    })
  }

  function refresh(force = false): Promise<void> {
    if (inFlight) {
      if (!force) return inFlight
      return inFlight
        .catch(() => undefined)
        .then(() => refresh(true))
    }
    const myEpoch = epoch
    const dir = props.directory()
    const request: Promise<void> = git
      .explore({ directory: dir, depth: MAX_SCAN_DEPTH, refresh: force })
      .then((next) => {
        if (disposed || myEpoch !== epoch) return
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
        if (!disposed && myEpoch === epoch) setError(errorText(cause))
      })
      .finally(() => {
        if (inFlight === request) inFlight = null
      })
    inFlight = request
    return request
  }

  function selectRepo(root: string) {
    if (busy()) return
    setSelectedRoot(root)
  }

  const repos = createMemo<WorkspaceRepo[]>(() => workspace()?.repos ?? [])
  const active = createMemo<WorkspaceRepo | undefined>(() => {
    const root = selectedRoot()
    if (!root) return undefined
    return repos().find((repo) => repo.root === root)
  })
  const sections = createMemo<Section[]>(() => {
    const repo = active()
    if (!repo || repo.status.kind !== "repo") return []
    return sectionsOf(repo.status).filter((section) => section.files.length > 0)
  })
  const draft = () => {
    const repo = active()
    return repo ? drafts()[repo.root] ?? "" : ""
  }
  function setDraft(root: string, value: string) {
    setDrafts((previous) => ({ ...previous, [root]: value }))
  }

  async function mutate(label: string, action: () => Promise<StageResult>): Promise<boolean> {
    if (busy()) return false
    setBusy(label)
    try {
      const result = await action()
      if (disposed) return false
      if (!result.ok) {
        fail("操作失败", result.error || "Git 操作失败")
        return false
      }
      await refresh(true)
      return true
    } catch (cause) {
      if (!disposed) fail("操作失败", errorText(cause))
      return false
    } finally {
      if (!disposed) setBusy("")
    }
  }

  // Every mutation targets the repository root explicitly, never the session directory, so nested and
  // worktree repositories are modified independently of any enclosing repository.
  function stageFile(root: string, file: FileChange) {
    void mutate(`正在暂存 ${basename(file.path)}…`, () => git.stage({ directory: root, paths: [file.path] }))
  }

  function unstageFile(root: string, file: FileChange) {
    void mutate(`正在取消暂存 ${basename(file.path)}…`, () =>
      git.unstage({ directory: root, paths: unstagePaths([file]) }),
    )
  }

  function stageSection(root: string, files: FileChange[]) {
    if (files.length === 0) return
    void mutate("正在暂存更改…", () => git.stage({ directory: root, paths: files.map((file) => file.path) }))
  }

  function unstageSection(root: string, files: FileChange[]) {
    if (files.length === 0) return
    void mutate("正在取消暂存…", () => git.unstage({ directory: root, paths: unstagePaths(files) }))
  }

  function openDiff(request: DiffRequest) {
    const session = ctx.sessions.current()
    if (!session) {
      fail("无法查看差异", "请先打开一个会话。")
      return
    }
    const tabId = encodeDiffTab(request)
    // Narrow screens use a dialog: panels there are single views, not the tab strip wide screens have.
    if (ctx.layout.narrow()) {
      const title = `差异 · ${basename(request.file.path) || request.file.path}`
      ctx.dialogs.open((dialog) => (
        <ui.Dialog
          title={title}
          size="x-large"
          footer={
            <ui.Button variant="neutral" size="small" onClick={() => dialog.close()}>
              关闭
            </ui.Button>
          }
        >
          <div class="gp-diff-dialog-body">
            <DiffView
              ctx={ctx}
              tabId={tabId}
              session={session}
              active={() => true}
              changes={props.changes}
              dialog
            />
          </div>
        </ui.Dialog>
      ))
      return
    }
    ctx.layout.open(`${ctx.id}:${tabId}`, session, { tab: "open", background: true })
  }

  function openContextMenu(event: MouseEvent | KeyboardEvent, root: string, section: Section["key"], file: FileChange) {
    event.preventDefault()
    event.stopPropagation()
    const row = event.currentTarget as HTMLElement
    let x = "clientX" in event ? event.clientX : 0
    let y = "clientY" in event ? event.clientY : 0
    if (x === 0 && y === 0) {
      // Keyboard-invoked menus (Shift+F10 / menu key) carry no pointer position: anchor to the row.
      const rect = row.getBoundingClientRect()
      x = rect.left + 24
      y = rect.bottom
    }
    const trigger = row.querySelector<HTMLElement>(".gp-row-main")
    setMenu({ request: { root, section, file }, x, y, trigger })
  }

  function closeMenu(restoreFocus: boolean) {
    const current = untrack(menu)
    setMenu(null)
    if (restoreFocus && current?.trigger) {
      const trigger = current.trigger
      queueMicrotask(() => {
        if (trigger.isConnected) trigger.focus({ preventScroll: true })
      })
    }
  }

  async function commitChanges() {
    if (busy()) return
    const repo = active()
    if (!repo || repo.status.kind !== "repo") return
    const root = repo.root
    const current = repo.status
    const text = (drafts()[root] ?? "").trim()
    if (!text) {
      ctx.toast.show({ title: "无法提交", description: "请先输入提交信息", variant: "error" })
      textarea?.focus()
      return
    }
    const changes = totalChanges(current)
    if (changes === 0) {
      ctx.toast.show({ title: "没有可提交的更改", variant: "default" })
      return
    }
    let stageAllFirst = false
    if (current.staged.length === 0) {
      const confirmed = await ctx.dialogs.confirm({
        title: "提交更改",
        description: `仓库“${repoName(root)}”当前没有暂存的文件。是否先暂存全部 ${changes} 项更改，再一起提交？`,
        confirm: "全部暂存并提交",
        cancel: "取消",
      })
      if (!confirmed || disposed) return
      stageAllFirst = true
    }
    setBusy("commit")
    try {
      const result = await git.commit({ directory: root, message: text, stageAll: stageAllFirst })
      if (disposed) return
      if (!result.ok) {
        fail("提交失败", result.error || "git commit 失败")
        return
      }
      setDraft(root, "")
      ctx.toast.show({
        title: "提交成功",
        description: result.hash
          ? `${repoName(root)} · ${result.hash} · ${result.subject}`
          : `${repoName(root)} · ${result.subject}`,
        variant: "success",
      })
      await refresh(true)
    } catch (cause) {
      if (!disposed) fail("提交失败", errorText(cause))
    } finally {
      if (!disposed) setBusy("")
    }
  }

  function onMessageKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.isComposing) {
      event.preventDefault()
      void commitChanges()
    }
  }

  const sectionId = (root: string, key: string) => `${root}\u0000${key}`

  function toggleSection(root: string, key: string) {
    const id = sectionId(root, key)
    setCollapsed((previous) => ({ ...previous, [id]: !previous[id] }))
  }

  function isCollapsed(root: string, key: string) {
    return collapsed()[sectionId(root, key)] === true
  }

  createEffect(() => {
    // Re-read when the panel is routed to another session.
    const _dir = props.directory()
    void _dir
    epoch++
    lastJson = ""
    inFlight = null
    setWorkspace(null)
    setError("")
    setBusy("")
    setDrafts({})
    setCollapsed({})
    setSelectedRoot(null)
    setPickerOpen(true)
    setMenu(null)
    untrack(() => {
      void refresh(true)
    })
    const timer = setInterval(() => {
      if (!disposed && !busy() && document.visibilityState === "visible") void refresh()
    }, POLL_INTERVAL)
    onCleanup(() => {
      clearInterval(timer)
      epoch++
    })
  })

  onMount(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible" && !disposed && !busy()) void refresh(true)
    }
    document.addEventListener("visibilitychange", onVisibility)
    onCleanup(() => document.removeEventListener("visibilitychange", onVisibility))
  })

  onCleanup(() => {
    disposed = true
    inFlight = null
  })

  return (
    <div class="gp-root">
      <Show
        when={workspace()}
        fallback={
          <Show
            when={error()}
            fallback={
              <div class="gp-center">
                <ui.Loader size="large" />
                <div class="gp-center-desc">正在探查 Git 仓库…</div>
              </div>
            }
          >
            {(message) => (
              <div class="gp-center">
                <div class="gp-center-icon gp-center-danger">
                  <ui.Icon name="circle-exclamation" size="large" />
                </div>
                <div class="gp-center-title">无法读取 Git 状态</div>
                <div class="gp-center-desc">{message()}</div>
                <div class="gp-center-actions">
                  <ui.Button variant="neutral" size="small" onClick={() => void refresh(true)}>
                    重试
                  </ui.Button>
                </div>
              </div>
            )}
          </Show>
        }
      >
        {(ws) => (
          <>
            <div class="gp-toolbar">
              <ui.Tooltip value="刷新">
                <ui.IconButton
                  icon="refresh"
                  label="刷新"
                  size="small"
                  disabled={busy() !== ""}
                  onClick={() => void refresh(true)}
                />
              </ui.Tooltip>
            </div>

            <Show when={error()}>
              {(text) => (
                <div class="gp-banner" role="alert">
                  {text()}
                </div>
              )}
            </Show>

            <Show
              when={repos().length > 0}
              fallback={
                <div class="gp-center">
                  <div class="gp-center-icon">
                    <ui.Icon name="info" size="large" />
                  </div>
                  <div class="gp-center-title">未发现 Git 仓库</div>
                  <div class="gp-center-code">{ws().directory || props.directory()}</div>
                  <div class="gp-center-desc">
                    已探查当前目录及下级 {ws().depth} 层子目录，共检查 {ws().scanned} 个子目录。
                  </div>
                  <div class="gp-center-desc">子文件夹包含 .git 时会自动列在这里；可点击刷新重试。</div>
                </div>
              }
            >
              <Show when={repos().length > 1}>
                <div class="gp-picker">
                  <button
                    type="button"
                    class="gp-picker-head"
                    aria-expanded={pickerOpen()}
                    onClick={() => setPickerOpen((open) => !open)}
                  >
                    <span class={`gp-chevron${pickerOpen() ? "" : " gp-chevron-collapsed"}`}>
                      <ui.Icon name="chevron-down" size="small" />
                    </span>
                    <span class="gp-picker-title">仓库</span>
                    <span class="gp-count">{repos().length}</span>
                    <Show when={active()}>
                      {(repo) => <span class="gp-picker-current">当前 {repoName(repo().root)}</span>}
                    </Show>
                  </button>
                  <Show when={pickerOpen()}>
                    <div class="gp-picker-list" role="group" aria-label="发现的仓库">
                      <Index each={repos()}>
                        {(repo) => (
                          <RepoPickerRow
                            ui={ui}
                            repo={repo}
                            selected={selectedRoot() === repo().root}
                            onSelect={selectRepo}
                          />
                        )}
                      </Index>
                    </div>
                  </Show>
                </div>
              </Show>

              <Show
                when={active()}
                fallback={
                  <div class="gp-center">
                    <div class="gp-center-desc">请选择一个仓库查看状态</div>
                  </div>
                }
              >
                {(repo) => (
                  <>
                    <Show
                      when={repo().status.kind === "repo"}
                      fallback={
                        <div class="gp-center">
                          <div class="gp-center-icon gp-center-danger">
                            <ui.Icon name="circle-exclamation" size="large" />
                          </div>
                          <div class="gp-center-title">无法读取 Git 状态</div>
                          <div class="gp-center-desc">{repo().status.error || "未知错误"}</div>
                          <div class="gp-center-actions">
                            <ui.Button variant="neutral" size="small" onClick={() => void refresh(true)}>
                              重试
                            </ui.Button>
                          </div>
                        </div>
                      }
                    >
                      <div class="gp-header">
                        <div class="gp-branch">
                          <span class="gp-branch-icon">
                            <ui.Icon name="branch" size="small" />
                          </span>
                          <span class="gp-branch-name" title={branchLabel(repo().status)}>
                            {branchLabel(repo().status)}
                          </span>
                          <Show when={repo().status.ahead > 0}>
                            <span class="gp-pill gp-pill-ahead" title={`领先上游 ${repo().status.ahead} 个提交`}>
                              ↑{repo().status.ahead}
                            </span>
                          </Show>
                          <Show when={repo().status.behind > 0}>
                            <span class="gp-pill gp-pill-behind" title={`落后上游 ${repo().status.behind} 个提交`}>
                              ↓{repo().status.behind}
                            </span>
                          </Show>
                          <Show when={repo().status.operation}>
                            <span class="gp-pill gp-pill-op">{operationLabel(repo().status.operation)}</span>
                          </Show>
                          <Show when={repo().status.unborn}>
                            <span class="gp-pill gp-pill-neutral">尚无提交</span>
                          </Show>
                        </div>
                      </div>

                      <div class="gp-commit">
                        <textarea
                          ref={textarea}
                          class="gp-textarea"
                          value={draft()}
                          onInput={(event) => setDraft(repo().root, event.currentTarget.value)}
                          onKeyDown={onMessageKeyDown}
                          placeholder="输入提交信息…"
                          aria-label="提交信息"
                          spellcheck={false}
                          rows={3}
                        />
                        <div class="gp-commit-row">
                          <span
                            class={`gp-hint${repo().status.staged.length > 0 ? " gp-hint-staged" : ""}`}
                            title={commitHint(repo().status)}
                          >
                            {commitHint(repo().status)}
                          </span>
                          <ui.Button
                            variant="contrast"
                            size="small"
                            busy={busy() === "commit"}
                            disabled={busy() !== ""}
                            onClick={() => void commitChanges()}
                          >
                            提交
                          </ui.Button>
                        </div>
                      </div>

                      <Show
                        when={sections().length > 0}
                        fallback={
                          <div class="gp-center">
                            <div class="gp-center-icon gp-center-ok">
                              <ui.Icon name="circle-check" size="large" />
                            </div>
                            <div class="gp-center-title">工作区干净</div>
                            <div class="gp-center-desc">没有需要提交的更改</div>
                            <Show when={repo().status.unborn}>
                              <div class="gp-center-desc">当前分支还没有任何提交，暂存文件后即可创建首次提交。</div>
                            </Show>
                          </div>
                        }
                      >
                        <div class="gp-list">
                          <For each={sections()}>
                            {(section) => (
                              <div class="gp-section">
                                <div class="gp-section-head">
                                  <button
                                    type="button"
                                    class="gp-section-toggle"
                                    onClick={() => toggleSection(repo().root, section.key)}
                                    aria-expanded={!isCollapsed(repo().root, section.key)}
                                  >
                                    <span
                                      class={`gp-chevron${isCollapsed(repo().root, section.key) ? " gp-chevron-collapsed" : ""}`}
                                    >
                                      <ui.Icon name="chevron-down" size="small" />
                                    </span>
                                    <span class="gp-section-title">{section.title}</span>
                                    <span class="gp-count">{section.files.length}</span>
                                  </button>
                                  <Show when={section.key === "staged" && section.files.length > 0}>
                                    <span class="gp-row-actions">
                                      <ui.Tooltip value="全部取消暂存">
                                        <ui.IconButton
                                          icon="minus"
                                          label="全部取消暂存"
                                          size="small"
                                          disabled={busy() !== ""}
                                          onClick={() => unstageSection(repo().root, section.files)}
                                        />
                                      </ui.Tooltip>
                                    </span>
                                  </Show>
                                  <Show
                                    when={
                                      (section.key === "changes" || section.key === "untracked") &&
                                      section.files.length > 0
                                    }
                                  >
                                    <span class="gp-row-actions">
                                      <ui.Tooltip value="全部暂存">
                                        <ui.IconButton
                                          icon="plus"
                                          label="全部暂存"
                                          size="small"
                                          disabled={busy() !== ""}
                                          onClick={() => stageSection(repo().root, section.files)}
                                        />
                                      </ui.Tooltip>
                                    </span>
                                  </Show>
                                </div>
                                <Show when={!isCollapsed(repo().root, section.key)}>
                                  <For each={section.files}>
                                    {(file) => (
                                      <FileRow
                                        ui={ui}
                                        section={section.key}
                                        file={file}
                                        busy={busy() !== ""}
                                        onStage={(target) => stageFile(repo().root, target)}
                                        onUnstage={(target) => unstageFile(repo().root, target)}
                                        onOpen={() => openDiff({ root: repo().root, section: section.key, file })}
                                        onMenu={(event) => openContextMenu(event, repo().root, section.key, file)}
                                      />
                                    )}
                                  </For>
                                </Show>
                              </div>
                            )}
                          </For>
                        </div>
                      </Show>
                    </Show>
                  </>
                )}
              </Show>
            </Show>

            <div class="gp-footer">
              <Show
                when={active()}
                fallback={
                  <>
                    <span class="gp-footer-root" title={ws().directory || props.directory()}>
                      {ws().directory || props.directory()}
                    </span>
                    <span>已探查 {ws().depth} 层</span>
                  </>
                }
              >
                {(repo) => (
                  <>
                    <span class="gp-footer-root" title={repo().root}>
                      {repos().length > 1 ? repoFooterLabel(repo()) : repo().root}
                    </span>
                    <span>{totalChanges(repo().status)} 项更改</span>
                  </>
                )}
              </Show>
            </div>
          </>
        )}
      </Show>

      <Show when={menu()}>
        {(state) => (
          <ContextMenu
            ctx={ctx}
            ui={ui}
            state={state()}
            changes={props.changes}
            onClose={closeMenu}
            onOpenDiff={openDiff}
          />
        )}
      </Show>
    </div>
  )
}

export default Plugin.define({
  setup(ctx) {
    const changes = ctx.use(Changes)
    const diffTabs = new Map<string, PanelTab>()

    const diffTabFor = (id: string): PanelTab | undefined => {
      const target = decodeDiffTab(id)
      if (!target) return undefined
      const existing = diffTabs.get(id)
      if (existing) return existing
      const name = basename(target.path) || target.path
      const tab: PanelTab = {
        id,
        title: `${name} · ${repoName(target.root)}`,
        label: () => (
          <div class="gp-difftab">
            <ctx.ui.Icon name="code-lines" size="small" />
            <span class="gp-difftab-name">{name}</span>
          </div>
        ),
        closable: "compact",
      }
      diffTabs.set(id, tab)
      return tab
    }

    const openPanel = () => {
      const session = ctx.sessions.current()
      if (!session) {
        ctx.toast.show({ title: "Git", description: "请先打开一个会话，再查看 Git 状态", variant: "default" })
        return
      }
      ctx.layout.open(`${ctx.id}:${TAB_ID}`, session, { tab: "select", background: true })
    }

    ctx.add(Style, GUI_STYLES)

    ctx.add(Panel, {
      id: TAB_ID,
      region: "side",
      width: 340,
      mobile: {
        title: "Git",
        order: 50,
        kind: "menu",
        icon: "branch",
        cached: true,
      },
      list: (input) => (input.open.includes(TAB_ID) ? [gitTab] : []),
      render: (props) => <GitPanelView ctx={ctx} directory={() => props.session.directory} changes={changes} />,
    })

    ctx.add(Panel, {
      id: DIFF_PANEL_ID,
      region: "side",
      width: 720,
      list: (input) =>
        input.open.flatMap((id) => {
          const tab = diffTabFor(id)
          return tab ? [tab] : []
        }),
      render: (props) => {
        const panel = usePanel()
        return (
          <DiffView
            ctx={ctx}
            tabId={props.tab.id}
            session={props.session}
            active={() => panel.visible()}
            changes={changes}
          />
        )
      },
    })

    ctx.add(
      Command,
      (): Command => ({
        id: "open",
        title: "Git: 查看状态与提交",
        description: "打开源代码管理面板，探查当前目录及子文件夹中的 Git 仓库，查看分支、更改并提交",
        keywords: "git scm commit stage status 源代码管理 提交 暂存 仓库 子目录",
        group: "Git",
        section: "session",
        bind: "mod+shift+g",
        slash: { name: "git" },
        suggested: true,
        run: () => openPanel(),
      }),
    )

    ctx.add(MenuItem, {
      id: "git",
      menu: "session.panel",
      title: "Git",
      icon: "branch",
      keybind: `${ctx.id}.open`,
      order: 10,
      run: () => openPanel(),
    })
  },
})
