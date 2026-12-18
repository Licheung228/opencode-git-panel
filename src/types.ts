export type ChangeType = "ordinary" | "renamed" | "unmerged" | "untracked"

export interface FileChange {
  /** Path relative to the repository root. */
  path: string
  /** Source path for renames/copies, otherwise an empty string. */
  origPath: string
  /** Single-letter status shown in the UI. */
  status: string
  /** Index (staged) status from git's XY pair, "." when unchanged. */
  index: string
  /** Worktree status from git's XY pair, "." when unchanged. */
  worktree: string
  kind: ChangeType
}

export interface RepoStatus {
  kind: "repo" | "no-repo" | "error"
  root: string
  branch: string
  detached: boolean
  unborn: boolean
  upstream: string
  ahead: number
  behind: number
  /** In-progress operation: merge, rebase, cherry-pick, revert, bisect, or empty. */
  operation: string
  staged: FileChange[]
  changes: FileChange[]
  untracked: FileChange[]
  conflicts: FileChange[]
  error: string
}

/** How many levels of subfolders below the explored directory are scanned. */
export type ScanDepth = 1 | 2

/** One repository found by `explore`, together with a full status snapshot. */
export interface WorkspaceRepo {
  /** Absolute, canonical path of the repository root. */
  root: string
  /** `enclosing`: the repository containing the explored directory (or one of its parents). `subfolder`: found by scanning below it. */
  origin: "enclosing" | "subfolder"
  /** Depth below the explored directory: 0 for the enclosing repository, 1 or 2 for scanned ones. */
  depth: number
  /** Repository root relative to the explored directory (POSIX separators). `.` or `../..` for enclosing repositories, `apps/web` for scanned ones. */
  relativePath: string
  status: RepoStatus
}

/** Result of exploring a directory for Git repositories. */
export interface WorkspaceResult {
  kind: "workspace" | "error"
  /** Canonical explored directory. */
  directory: string
  /** Scan depth used for this result. */
  depth: ScanDepth
  /** Enclosing repository first, then scanned repositories sorted by path. */
  repos: WorkspaceRepo[]
  /** Number of subfolders examined as repository candidates. */
  scanned: number
  error: string
}

export function emptyWorkspace(directory: string, depth: ScanDepth, error: string): WorkspaceResult {
  return { kind: "error", directory, depth, repos: [], scanned: 0, error }
}

export interface StageResult {
  ok: boolean
  error: string
}

export interface CommitResult extends StageResult {
  hash: string
  subject: string
}

/** Which comparison a diff shows. Mirrors the four status sections. */
export type DiffSection = "conflicts" | "staged" | "changes" | "untracked"

export type DiffLineKind = "context" | "add" | "del"

export type DiffStatus = "ok" | "binary" | "too-large" | "folder" | "missing" | "error"

export interface DiffLine {
  kind: DiffLineKind
  /** 1-based line number in the old side, 0 when the line was added. */
  oldNumber: number
  /** 1-based line number in the new side, 0 when the line was deleted. */
  newNumber: number
  /** Line content without its trailing newline. */
  text: string
  /** True when this line is the last line of its side and that side has no trailing newline. */
  noNewline: boolean
}

export interface DiffHunk {
  oldStart: number
  oldLines: number
  newStart: number
  newLines: number
  lines: DiffLine[]
}

export interface FileDiff {
  status: DiffStatus
  /** Repository root the diff was read from. */
  directory: string
  path: string
  /** Source path for a staged rename/copy, otherwise empty. */
  origPath: string
  section: DiffSection
  /** Human-readable name of the old side, e.g. `HEAD`, `暂存区`, `空`. */
  oldLabel: string
  /** Human-readable name of the new side, e.g. `暂存区`, `工作区`. */
  newLabel: string
  /** Path shown for the old side, empty when that side has no file. */
  oldPath: string
  /** Path shown for the new side, empty when that side has no file. */
  newPath: string
  additions: number
  deletions: number
  hunks: DiffHunk[]
  error: string
  /** Explanation for non-ok states and empty diffs. */
  message: string
}

export function emptyFileDiff(directory: string, section: DiffSection, filePath: string): FileDiff {
  return {
    status: "ok",
    directory,
    path: filePath,
    origPath: "",
    section,
    oldLabel: "",
    newLabel: "",
    oldPath: "",
    newPath: "",
    additions: 0,
    deletions: 0,
    hunks: [],
    error: "",
    message: "",
  }
}

export function emptyStatus(error: string, kind: RepoStatus["kind"] = "error"): RepoStatus {
  return {
    kind,
    root: "",
    branch: "",
    detached: false,
    unborn: false,
    upstream: "",
    ahead: 0,
    behind: 0,
    operation: "",
    staged: [],
    changes: [],
    untracked: [],
    conflicts: [],
    error,
  }
}

export function totalChanges(status: RepoStatus | null | undefined): number {
  if (!status) return 0
  const staged = new Set(status.staged.map((file) => file.path))
  const rest = new Set<string>([
    ...status.changes.map((file) => file.path),
    ...status.untracked.map((file) => file.path),
    ...status.conflicts.map((file) => file.path),
  ])
  for (const path of staged) rest.delete(path)
  return staged.size + rest.size
}
