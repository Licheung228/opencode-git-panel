import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { readdir, realpath, stat } from "node:fs/promises"
import path from "node:path"
import type { CommitResult, FileChange, RepoStatus, ScanDepth, StageResult, WorkspaceRepo, WorkspaceResult } from "./types"
import { emptyStatus, emptyWorkspace } from "./types"

const MAX_BUFFER = 16 * 1024 * 1024

export interface RunResult {
  ok: boolean
  stdout: string
  stderr: string
  error: string
}

export interface RunBufferResult {
  ok: boolean
  stdout: Buffer
  stderr: string
  error: string
}

function friendlyError(error: NodeJS.ErrnoException, stderr: string, stdout: string): string {
  if (error.code === "ENOENT") return "未找到 git 命令，请确认已安装 Git 并加入 PATH"
  if ((error as NodeJS.ErrnoException & { killed?: boolean }).killed || error.code === "ETIMEDOUT") return "Git 命令执行超时"
  const text = stderr.trim() || stdout.trim()
  if (text) return text
  return error.message || "Git 命令执行失败"
}

export function runGit(
  directory: string,
  args: string[],
  options: { timeout?: number; literal?: boolean; noLocks?: boolean } = {},
): Promise<RunResult> {
  const fullArgs = options.noLocks ? ["--no-optional-locks", "-C", directory, ...args] : ["-C", directory, ...args]
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    LC_ALL: "C",
    LANG: "C",
    GIT_TERMINAL_PROMPT: "0",
  }
  if (options.literal) env.GIT_LITERAL_PATHSPECS = "1"
  return new Promise((resolve) => {
    execFile(
      "git",
      fullArgs,
      { env, timeout: options.timeout ?? 30_000, maxBuffer: MAX_BUFFER, encoding: "utf8" },
      (error, stdout, stderr) => {
        const out = typeof stdout === "string" ? stdout : ""
        const err = typeof stderr === "string" ? stderr : ""
        if (error) {
          resolve({ ok: false, stdout: out, stderr: err, error: friendlyError(error as NodeJS.ErrnoException, err, out) })
          return
        }
        resolve({ ok: true, stdout: out, stderr: err, error: "" })
      },
    )
  })
}

/** Runs git and keeps stdout as raw bytes, for binary-safe blob reads. */
export function runGitBuffer(
  directory: string,
  args: string[],
  options: { timeout?: number; maxBuffer?: number } = {},
): Promise<RunBufferResult> {
  const fullArgs = ["-C", directory, ...args]
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    LC_ALL: "C",
    LANG: "C",
    GIT_TERMINAL_PROMPT: "0",
  }
  return new Promise((resolve) => {
    execFile(
      "git",
      fullArgs,
      { env, timeout: options.timeout ?? 30_000, maxBuffer: options.maxBuffer ?? 8 * 1024 * 1024, encoding: "buffer" },
      (error, stdout, stderr) => {
        const out = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout ?? "")
        const rawErr = Buffer.isBuffer(stderr) ? stderr.toString("utf8") : String(stderr ?? "")
        if (error) {
          resolve({
            ok: false,
            stdout: out,
            stderr: rawErr,
            error: friendlyError(error as NodeJS.ErrnoException, rawErr, out.toString("utf8")),
          })
          return
        }
        resolve({ ok: true, stdout: out, stderr: rawErr, error: "" })
      },
    )
  })
}

export interface Repo {
  root: string
  gitDir: string
}

function validDirectory(directory: unknown): directory is string {
  return typeof directory === "string" && directory.length > 0 && path.isAbsolute(directory)
}

function isNotRepo(message: string): boolean {
  return /not a git repository/i.test(message)
}

export async function findRepo(directory: string): Promise<{ repo: Repo; error: "" } | { repo: null; error: string; notRepo: boolean }> {
  const top = await runGit(directory, ["rev-parse", "--show-toplevel"], { timeout: 10_000 })
  if (!top.ok) return { repo: null, error: top.error, notRepo: isNotRepo(top.error) }
  const root = top.stdout.trim()
  if (!root) return { repo: null, error: "无法定位 Git 仓库根目录", notRepo: true }
  const dir = await runGit(root, ["rev-parse", "--absolute-git-dir"], { timeout: 10_000 })
  if (!dir.ok) return { repo: null, error: dir.error, notRepo: isNotRepo(dir.error) }
  return { repo: { root, gitDir: dir.stdout.trim() }, error: "" }
}

function detectOperation(gitDir: string): string {
  const has = (name: string) => existsSync(path.join(gitDir, name))
  if (has("rebase-merge") || has("rebase-apply")) return "rebase"
  if (has("MERGE_HEAD")) return "merge"
  if (has("CHERRY_PICK_HEAD")) return "cherry-pick"
  if (has("REVERT_HEAD")) return "revert"
  if (has("BISECT_LOG")) return "bisect"
  return ""
}

interface ParsedStatus {
  branch: string
  detached: boolean
  unborn: boolean
  upstream: string
  ahead: number
  behind: number
  staged: FileChange[]
  changes: FileChange[]
  untracked: FileChange[]
  conflicts: FileChange[]
}

function byPath(a: FileChange, b: FileChange): number {
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0
}

/** Parses `git status --porcelain=v2 --branch -z` output. Exported for tests. */
export function parsePorcelainV2(output: string): ParsedStatus {
  const result: ParsedStatus = {
    branch: "",
    detached: false,
    unborn: false,
    upstream: "",
    ahead: 0,
    behind: 0,
    staged: [],
    changes: [],
    untracked: [],
    conflicts: [],
  }

  const tokens = output.split("\0")
  for (let index = 0; index < tokens.length; index++) {
    const line = tokens[index]
    if (!line) continue

    if (line.startsWith("# ")) {
      if (line.startsWith("# branch.oid ")) {
        result.unborn = line.slice("# branch.oid ".length) === "(initial)"
      } else if (line.startsWith("# branch.head ")) {
        const head = line.slice("# branch.head ".length)
        if (head === "(detached)") result.detached = true
        else result.branch = head
      } else if (line.startsWith("# branch.upstream ")) {
        result.upstream = line.slice("# branch.upstream ".length)
      } else if (line.startsWith("# branch.ab ")) {
        const match = /^\+(\d+) -(\d+)$/.exec(line.slice("# branch.ab ".length).trim())
        if (match) {
          result.ahead = Number(match[1])
          result.behind = Number(match[2])
        }
      }
      continue
    }

    const type = line[0]

    if (type === "1" || type === "2") {
      // 1 <XY> <sub> <mH> <mI> <mW> <hH> <hI> <path>
      // 2 <XY> <sub> <mH> <mI> <mW> <hH> <hI> <X><score> <path>\0<origPath>
      const match = (type === "1" ? /^1 ([^ ]{2}) (?:[^ ]+ ){6}(.*)$/s : /^2 ([^ ]{2}) (?:[^ ]+ ){7}(.*)$/s).exec(line)
      if (!match) continue
      const xy = match[1]
      const filePath = match[2]
      let origPath = ""
      if (type === "2") {
        // In -z mode the original path is its own NUL-terminated field.
        origPath = tokens[index + 1] ?? ""
        index++
      }
      const [x, y] = [xy[0], xy[1]]
      const base: FileChange = {
        path: filePath,
        origPath,
        status: "",
        index: x,
        worktree: y,
        kind: type === "2" ? "renamed" : "ordinary",
      }
      if (x !== ".") result.staged.push({ ...base, status: x })
      if (y !== ".") result.changes.push({ ...base, status: y })
      continue
    }

    if (type === "u") {
      // u <XY> <sub> <m1> <m2> <m3> <mW> <h1> <h2> <h3> <path>
      const match = /^u ([^ ]{2}) (?:[^ ]+ ){8}(.*)$/s.exec(line)
      if (!match) continue
      const xy = match[1]
      result.conflicts.push({
        path: match[2],
        origPath: "",
        status: "!",
        index: xy[0],
        worktree: xy[1],
        kind: "unmerged",
      })
      continue
    }

    if (type === "?") {
      result.untracked.push({
        path: line.slice(2),
        origPath: "",
        status: "U",
        index: "?",
        worktree: "?",
        kind: "untracked",
      })
      continue
    }
    // "!" ignored entries and unknown records are skipped.
  }

  result.staged.sort(byPath)
  result.changes.sort(byPath)
  result.untracked.sort(byPath)
  result.conflicts.sort(byPath)
  return result
}

async function statusForRepo(repo: Repo): Promise<RepoStatus> {
  const result = await runGit(repo.root, ["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=normal"], {
    timeout: 30_000,
    noLocks: true,
  })
  if (!result.ok) {
    if (isNotRepo(result.error)) return { ...emptyStatus("", "no-repo"), root: repo.root }
    return { ...emptyStatus(result.error), root: repo.root }
  }
  const parsed = parsePorcelainV2(result.stdout)
  return {
    kind: "repo",
    root: repo.root,
    branch: parsed.branch,
    detached: parsed.detached,
    unborn: parsed.unborn,
    upstream: parsed.upstream,
    ahead: parsed.ahead,
    behind: parsed.behind,
    operation: detectOperation(repo.gitDir),
    staged: parsed.staged,
    changes: parsed.changes,
    untracked: parsed.untracked,
    conflicts: parsed.conflicts,
    error: "",
  }
}

export async function readStatus(directory: string): Promise<RepoStatus> {
  if (!validDirectory(directory)) return emptyStatus("无效的工作目录")
  const found = await findRepo(directory)
  if (!found.repo) {
    if (found.notRepo) return { ...emptyStatus("", "no-repo"), root: directory }
    return emptyStatus(found.error)
  }
  return statusForRepo(found.repo)
}

export const DEFAULT_SCAN_DEPTH: ScanDepth = 2

/** Folder names never traversed while looking for repositories (VS Code also skips `.git` and ignores `node_modules` by default). */
const SCAN_IGNORED = new Set([".git", "node_modules"])

/** Folder listings are reused for a few seconds so polling statuses does not re-walk the directory tree on every tick. */
const SCAN_CACHE_TTL = 4000

interface ScanResult {
  candidates: string[]
  scanned: number
}

const scanCache = new Map<string, { at: number; result: ScanResult }>()

/** Drops cached folder scans. Exported for tests. */
export function clearScanCache(): void {
  scanCache.clear()
}

async function canonicalPath(target: string): Promise<string> {
  try {
    return await realpath(target)
  } catch {
    return path.resolve(target)
  }
}

function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }) || (a < b ? -1 : a > b ? 1 : 0)
}

function relativePathFrom(base: string, root: string): string {
  const rel = path.relative(base, root).split(path.sep).join("/")
  return rel || "."
}

/** A working-tree repository has a `.git` entry: a directory for normal repos, a file for worktrees and submodules. */
async function hasGitMarker(directory: string): Promise<boolean> {
  try {
    await stat(path.join(directory, ".git"))
    return true
  } catch {
    return false
  }
}

/**
 * Walks subfolders breadth-first down to `maxDepth` levels below `base`.
 * Only real directories are entered: symlinks, `.git` and `node_modules` are skipped, and unreadable
 * folders are ignored, mirroring VS Code's `Model.traverseWorkspaceFolder`.
 */
async function scanSubfolders(base: string, maxDepth: ScanDepth): Promise<ScanResult> {
  const candidates: string[] = []
  let scanned = 0
  let frontier: string[] = [base]
  for (let level = 1; level <= maxDepth; level++) {
    const next: string[] = []
    for (const parent of frontier) {
      let entries
      try {
        entries = await readdir(parent, { withFileTypes: true })
      } catch {
        continue
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        if (SCAN_IGNORED.has(entry.name)) continue
        const full = path.join(parent, entry.name)
        scanned++
        if (await hasGitMarker(full)) candidates.push(full)
        next.push(full)
      }
    }
    frontier = next
    if (frontier.length === 0) break
  }
  candidates.sort(naturalCompare)
  return { candidates, scanned }
}

async function readScan(base: string, depth: ScanDepth, refresh: boolean): Promise<ScanResult> {
  const key = `${base}\0${depth}`
  const now = Date.now()
  if (!refresh) {
    const hit = scanCache.get(key)
    if (hit && now - hit.at < SCAN_CACHE_TTL) return hit.result
  }
  const result = await scanSubfolders(base, depth)
  scanCache.set(key, { at: Date.now(), result })
  if (scanCache.size > 64) {
    for (const [entryKey, entry] of scanCache) {
      if (now - entry.at >= SCAN_CACHE_TTL) scanCache.delete(entryKey)
    }
  }
  return result
}

/**
 * Explores `directory` (like VS Code's workspace folder scan) and returns every repository with its
 * current status:
 * 1. the repository enclosing `directory` itself, if any;
 * 2. repositories in subfolders one or two levels below `directory` that contain their own `.git` entry.
 * Scanned repositories are deduplicated by root, sorted by path, and never include the enclosing repository twice.
 */
export async function exploreWorkspace(
  directory: string,
  depthInput: unknown = DEFAULT_SCAN_DEPTH,
  options: { refresh?: boolean } = {},
): Promise<WorkspaceResult> {
  const depth: ScanDepth = depthInput === 1 ? 1 : 2
  if (!validDirectory(directory)) return emptyWorkspace(typeof directory === "string" ? directory : "", depth, "无效的工作目录")
  const base = await canonicalPath(directory)

  const found = await findRepo(base)
  if (!found.repo && !found.notRepo) return emptyWorkspace(base, depth, found.error)

  const entries: Array<{ root: string; origin: WorkspaceRepo["origin"]; depth: number; relativePath: string; repo: Repo }> = []
  const seen = new Set<string>()
  const add = (repo: Repo, origin: WorkspaceRepo["origin"], repoDepth: number) => {
    const root = path.resolve(repo.root)
    if (seen.has(root)) return
    seen.add(root)
    entries.push({
      root,
      origin,
      depth: repoDepth,
      relativePath: relativePathFrom(base, root),
      repo: { root, gitDir: repo.gitDir },
    })
  }

  if (found.repo) add(found.repo, "enclosing", 0)

  const scan = await readScan(base, depth, options.refresh === true)
  for (const candidate of scan.candidates) {
    const real = await canonicalPath(candidate)
    if (seen.has(real)) continue
    const candidateRepo = await findRepo(real)
    if (!candidateRepo.repo) continue
    const root = path.resolve(candidateRepo.repo.root)
    if (seen.has(root)) continue
    const rel = relativePathFrom(base, root)
    const repoDepth = rel === "." ? 0 : rel.startsWith("..") ? 0 : rel.split("/").length
    if (repoDepth < 1 || repoDepth > depth) continue
    add(candidateRepo.repo, "subfolder", repoDepth)
  }

  const repos: WorkspaceRepo[] = await Promise.all(
    entries.map(async (entry) => ({
      root: entry.root,
      origin: entry.origin,
      depth: entry.depth,
      relativePath: entry.relativePath,
      status: await statusForRepo(entry.repo),
    })),
  )
  return { kind: "workspace", directory: base, depth, repos, scanned: scan.scanned, error: "" }
}

/** Serializes mutating git commands per directory so rapid key presses cannot interleave. */
const queues = new Map<string, Promise<unknown>>()

function exclusive<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve()
  const run = previous.then(task, task)
  const tail = run.then(
    () => undefined,
    () => undefined,
  )
  queues.set(key, tail)
  void tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key)
  })
  return run
}

async function repoFor(directory: string): Promise<{ repo: Repo; error: "" } | { repo: null; error: string }> {
  if (!validDirectory(directory)) return { repo: null, error: "无效的工作目录" }
  const found = await findRepo(directory)
  if (!found.repo) return { repo: null, error: found.notRepo ? "当前目录不是 Git 仓库" : found.error }
  return { repo: found.repo, error: "" }
}

export function stageChanges(directory: string, paths: string[]): Promise<StageResult> {
  return exclusive(directory, async () => {
    const target = await repoFor(directory)
    if (!target.repo) return { ok: false, error: target.error }
    const args = paths.length > 0 ? ["add", "-A", "--", ...paths] : ["add", "-A"]
    const result = await runGit(target.repo.root, args, { literal: true, timeout: 60_000 })
    return result.ok ? { ok: true, error: "" } : { ok: false, error: result.error }
  })
}

export function unstageChanges(directory: string, paths: string[]): Promise<StageResult> {
  return exclusive(directory, async () => {
    const target = await repoFor(directory)
    if (!target.repo) return { ok: false, error: target.error }
    const root = target.repo.root
    const head = await runGit(root, ["rev-parse", "--verify", "--quiet", "HEAD"], { timeout: 10_000 })
    const pathspec = paths.length > 0 ? ["--", ...paths] : ["--", "."]
    const args = head.ok ? ["restore", "--staged", ...pathspec] : ["rm", "--cached", "-r", "-q", ...pathspec]
    const result = await runGit(root, args, { literal: true, timeout: 60_000 })
    return result.ok ? { ok: true, error: "" } : { ok: false, error: result.error }
  })
}

export function commitChanges(directory: string, message: string, stageAll: boolean): Promise<CommitResult> {
  return exclusive(directory, async () => {
    const fail = (error: string): CommitResult => ({ ok: false, error, hash: "", subject: "" })
    const text = typeof message === "string" ? message.trim() : ""
    if (!text) return fail("提交信息不能为空")
    const target = await repoFor(directory)
    if (!target.repo) return fail(target.error)
    const root = target.repo.root

    if (stageAll) {
      const added = await runGit(root, ["add", "-A"], { timeout: 60_000 })
      if (!added.ok) return fail(added.error)
    }

    const committed = await runGit(root, ["commit", "-m", text], { timeout: 120_000 })
    if (!committed.ok) return fail(committed.error)

    const hash = await runGit(root, ["rev-parse", "--short", "HEAD"], { timeout: 10_000 })
    const subject = await runGit(root, ["log", "-1", "--pretty=%s"], { timeout: 10_000 })
    return {
      ok: true,
      error: "",
      hash: hash.ok ? hash.stdout.trim() : "",
      subject: subject.ok ? subject.stdout.trim() : text.split("\n")[0],
    }
  })
}
