import type { GitCommitInput, GitDiffInput, GitExploreInput, GitFileActionInput, GitStatusInput } from "./rpc"
import { GitRpc } from "./rpc"
import type { CommitResult, FileChange, FileDiff, RepoStatus, StageResult, WorkspaceRepo, WorkspaceResult } from "./types"
import { totalChanges } from "./types"

/** Typed facade over the RPC contract. Works with `context.client` / `ctx.client`. */
export interface GitApi {
  status(input: GitStatusInput): Promise<RepoStatus>
  explore(input: GitExploreInput): Promise<WorkspaceResult>
  stage(input: GitFileActionInput): Promise<StageResult>
  unstage(input: GitFileActionInput): Promise<StageResult>
  commit(input: GitCommitInput): Promise<CommitResult>
  diff(input: GitDiffInput): Promise<FileDiff>
}

export function gitApi(client: unknown): GitApi {
  const rpc = (client as { rpc(definition: unknown): any }).rpc(GitRpc)
  return {
    status: (input) => rpc.status(input),
    explore: (input) => rpc.explore(input),
    stage: (input) => rpc.stage(input),
    unstage: (input) => rpc.unstage(input),
    commit: (input) => rpc.commit(input),
    diff: (input) => rpc.diff(input),
  }
}

export function errorText(error: unknown): string {
  if (typeof error === "string") return error
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>
    for (const key of ["message", "error", "reason", "detail"]) {
      const value = record[key]
      if (typeof value === "string" && value.trim()) return value
    }
  }
  return "Git 操作失败"
}

export interface Section {
  key: "conflicts" | "staged" | "changes" | "untracked"
  title: string
  files: FileChange[]
}

export function sectionsOf(status: RepoStatus): Section[] {
  return [
    { key: "conflicts", title: "合并冲突", files: status.conflicts },
    { key: "staged", title: "暂存的更改", files: status.staged },
    { key: "changes", title: "更改", files: status.changes },
    { key: "untracked", title: "未跟踪的文件", files: status.untracked },
  ]
}

export function sectionTitle(key: string): string {
  switch (key) {
    case "conflicts":
      return "合并冲突"
    case "staged":
      return "暂存的更改"
    case "changes":
      return "更改"
    case "untracked":
      return "未跟踪的文件"
    default:
      return key
  }
}

export function basename(filePath: string): string {
  const clean = filePath.endsWith("/") ? filePath.slice(0, -1) : filePath
  const index = clean.lastIndexOf("/")
  return index === -1 ? filePath : clean.slice(index + 1) + (filePath.endsWith("/") ? "/" : "")
}

export function dirname(filePath: string): string {
  const clean = filePath.endsWith("/") ? filePath.slice(0, -1) : filePath
  const index = clean.lastIndexOf("/")
  return index === -1 ? "" : clean.slice(0, index)
}

export function displayPath(file: Pick<FileChange, "path" | "origPath">): string {
  return file.origPath ? `${file.origPath} → ${file.path}` : file.path
}

/** Narrow-panel rename label: drop the target's directory only when it matches the source's, so cross-folder moves stay unambiguous. */
export function compactDisplayPath(file: Pick<FileChange, "path" | "origPath">): string {
  if (!file.origPath) return file.path
  const target = dirname(file.path) === dirname(file.origPath) ? basename(file.path) : file.path
  return `${file.origPath} → ${target}`
}

const OPERATION_LABELS: Record<string, string> = {
  merge: "合并中",
  rebase: "变基中",
  "cherry-pick": "拣选中",
  revert: "回退中",
  bisect: "二分查找中",
}

export function operationLabel(operation: string): string {
  return OPERATION_LABELS[operation] ?? operation
}

export function branchLabel(status: Pick<RepoStatus, "detached" | "branch">): string {
  if (status.detached) return "分离的 HEAD"
  return status.branch || "HEAD"
}

/** Display name of a repository: the basename of its root folder. */
export function repoName(root: string): string {
  return basename(root.replace(/\/+$/, "") || root) || root
}

/** Where a repository sits relative to the explored directory, shown under its name. */
export function repoLocation(repo: Pick<WorkspaceRepo, "relativePath" | "origin">): string {
  if (!repo.relativePath || repo.relativePath === ".") return "当前目录"
  if (repo.origin === "enclosing") return `上级目录（${repo.relativePath}）`
  // Prefix direct children with "./" so a location reads as a path instead of repeating the name.
  return repo.relativePath.includes("/") ? repo.relativePath : `./${repo.relativePath}`
}

/** One-line footer label for a repository when several are listed. */
export function repoFooterLabel(repo: Pick<WorkspaceRepo, "root" | "relativePath" | "origin">): string {
  const name = repoName(repo.root)
  const location = repoLocation(repo)
  return location === `./${name}` ? name : `${name} · ${location}`
}

/** Short state shown on a repository row: clean, change count, or read failure. */
export function repoSummary(status: RepoStatus): string {
  if (status.kind !== "repo") return "读取失败"
  const count = totalChanges(status)
  return count === 0 ? "干净" : `${count} 项更改`
}

export function statusTone(status: string): "success" | "warning" | "danger" | "info" | "muted" {
  switch (status) {
    case "A":
    case "U":
    case "?":
      return "success"
    case "M":
    case "T":
      return "warning"
    case "D":
      return "danger"
    case "R":
    case "C":
      return "info"
    case "!":
      return "danger"
    default:
      return "muted"
  }
}

export function statusLetter(file: Pick<FileChange, "status" | "kind">): string {
  if (file.kind === "untracked") return "U"
  if (file.kind === "unmerged") return "!"
  return file.status === "." ? "?" : file.status
}

/** Staged renames/copies touch two paths in the index; both must be passed when unstaging. */
export function unstagePaths(files: Array<Pick<FileChange, "path" | "origPath">>): string[] {
  const paths = new Set<string>()
  for (const file of files) {
    if (file.origPath) paths.add(file.origPath)
    paths.add(file.path)
  }
  return Array.from(paths)
}

/** Path-safe key for one row. Staged and unstaged copies of a file are distinct rows. */
export function rowKey(section: Section["key"], file: Pick<FileChange, "path">): string {
  return `${section}:${file.path}`
}

/** Approximate terminal columns occupied by one character (wide CJK/emoji count as two). */
export function charWidth(char: string): number {
  const code = char.codePointAt(0) ?? 0
  const wide =
    code > 0x1100 &&
    (code <= 0x115f ||
      (code >= 0x2e80 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe4f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x1f300 && code <= 0x1faff))
  return wide ? 2 : 1
}

export function textWidth(text: string): number {
  let width = 0
  for (const char of text) width += charWidth(char)
  return width
}

/** Truncates text to a maximum number of terminal columns. */
export function fit(text: string, max: number): string {
  if (max <= 0) return ""
  let width = 0
  let result = ""
  for (const char of text) {
    const next = width + charWidth(char)
    if (next > max) return max > 1 ? result.slice(0, -1) + "…" : result
    result += char
    width = next
  }
  return result
}
