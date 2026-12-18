import { lstat, readFile, readlink } from "node:fs/promises"
import path from "node:path"
import { findRepo, runGit, runGitBuffer } from "./git"
import type { DiffHunk, DiffLine, DiffSection, FileDiff } from "./types"
import { emptyFileDiff } from "./types"

/** Files larger than this on either side are not diffed. */
export const MAX_DIFF_BYTES = 512 * 1024
/** Lines per side above this are not diffed. */
export const MAX_DIFF_LINES = 4000
/** Myers edit distance above which the changed middle is shown as a whole-block replacement. */
export const MAX_DIFF_EDITS = 2000
/** Unchanged lines kept around each change in a hunk. */
export const DIFF_CONTEXT = 3

const MISSING_OBJECT = /does not exist|not at stage|invalid object name|valid object name|exists on disk, but not in/i

interface BlobResult {
  ok: boolean
  data: Buffer | null
  error: string
  directory?: boolean
}

function validDirectory(directory: unknown): directory is string {
  return typeof directory === "string" && directory.length > 0 && path.isAbsolute(directory)
}

function isSection(value: string): value is DiffSection {
  return value === "staged" || value === "changes" || value === "untracked" || value === "conflicts"
}

/**
 * Accepts only repository-relative POSIX paths that stay inside the repository. `.git` metadata and
 * traversal segments are rejected before any path is handed to git or the filesystem.
 */
export function isSafeRepoPath(value: string): boolean {
  if (!value || value.length > 4096) return false
  if (value.includes("\0") || value.includes("\\")) return false
  if (value.startsWith("/")) return false
  const segments = value.split("/")
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) return false
  if (segments[0] === ".git") return false
  return true
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === "string" && error) return error
  return "读取差异失败"
}

/** Git's own binary heuristic: a NUL byte in the first 8000 bytes. */
export function isBinaryBuffer(buffer: Buffer): boolean {
  const limit = Math.min(buffer.length, 8000)
  for (let index = 0; index < limit; index++) {
    if (buffer[index] === 0) return true
  }
  return false
}

export interface SourceLine {
  text: string
  noNewline: boolean
}

/** Splits text into display lines, keeping CRLF handling and a missing trailing newline on the last line. */
export function splitSourceLines(buffer: Buffer): SourceLine[] {
  if (buffer.length === 0) return []
  let text = buffer.toString("utf8")
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  if (text.length === 0) return []
  const noEol = !text.endsWith("\n")
  const parts = text.split("\n")
  if (!noEol) parts.pop()
  return parts.map((part, index) => ({
    text: part.endsWith("\r") ? part.slice(0, -1) : part,
    noNewline: noEol && index === parts.length - 1,
  }))
}

function lineKey(line: SourceLine): string {
  return line.noNewline ? `${line.text}\u0000` : line.text
}

type OpKind = "context" | "add" | "del"

interface Op {
  kind: OpKind
  oldIndex: number
  newIndex: number
}

function coarseDiff(oldCount: number, newCount: number): Op[] {
  const ops: Op[] = []
  for (let index = 0; index < oldCount; index++) ops.push({ kind: "del", oldIndex: index, newIndex: -1 })
  for (let index = 0; index < newCount; index++) ops.push({ kind: "add", oldIndex: -1, newIndex: index })
  return ops
}

/**
 * Myers O(ND) line diff. Returns null when the edit distance exceeds `maxEdits`, so callers can
 * fall back to a whole-block replacement instead of spending unbounded time or memory.
 */
export function myersDiff(a: string[], b: string[], maxEdits: number = MAX_DIFF_EDITS): Op[] | null {
  const n = a.length
  const m = b.length
  if (n === 0) return b.map((_, index) => ({ kind: "add", oldIndex: -1, newIndex: index }))
  if (m === 0) return a.map((_, index) => ({ kind: "del", oldIndex: index, newIndex: -1 }))

  const max = n + m
  const cap = Math.min(max, maxEdits)
  const offset = max + 1
  // v[offset + k] is the furthest x reached on diagonal k.
  const v = new Int32Array(2 * max + 5)
  const trace: Int32Array[] = []
  let distance = -1

  for (let d = 0; d <= cap; d++) {
    // Snapshot the diagonals reachable after d - 1 edits, indexed by (k + d + 1).
    trace.push(v.slice(offset - d - 1, offset + d + 2))
    for (let k = -d; k <= d; k += 2) {
      let x: number
      if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) x = v[offset + k + 1]
      else x = v[offset + k - 1] + 1
      let y = x - k
      while (x < n && y < m && a[x] === b[y]) {
        x++
        y++
      }
      v[offset + k] = x
      if (x >= n && y >= m) {
        distance = d
        break
      }
    }
    if (distance !== -1) break
  }
  if (distance === -1) return null

  let x = n
  let y = m
  const reversed: Op[] = []
  for (let d = distance; d > 0; d--) {
    const snapshot = trace[d]
    const width = d + 1
    const k = x - y
    let prevK: number
    if (k === -d || (k !== d && snapshot[k - 1 + width] < snapshot[k + 1 + width])) prevK = k + 1
    else prevK = k - 1
    const prevX = snapshot[prevK + width]
    const prevY = prevX - prevK
    while (x > prevX && y > prevY) {
      reversed.push({ kind: "context", oldIndex: x - 1, newIndex: y - 1 })
      x--
      y--
    }
    if (x === prevX) {
      reversed.push({ kind: "add", oldIndex: -1, newIndex: y - 1 })
      y--
    } else {
      reversed.push({ kind: "del", oldIndex: x - 1, newIndex: -1 })
      x--
    }
  }
  while (x > 0 && y > 0) {
    reversed.push({ kind: "context", oldIndex: x - 1, newIndex: y - 1 })
    x--
    y--
  }
  reversed.reverse()
  return reversed
}

/** Computes ordered edit operations for two line arrays, trimming shared prefix and suffix first. */
export function computeDiffOps(a: string[], b: string[], maxEdits: number = MAX_DIFF_EDITS): Op[] {
  let prefix = 0
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++
  let suffix = 0
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++
  }
  const oldMiddle = a.slice(prefix, a.length - suffix)
  const newMiddle = b.slice(prefix, b.length - suffix)
  const middle = myersDiff(oldMiddle, newMiddle, maxEdits) ?? coarseDiff(oldMiddle.length, newMiddle.length)

  const ops: Op[] = []
  for (let index = 0; index < prefix; index++) ops.push({ kind: "context", oldIndex: index, newIndex: index })
  for (const op of middle) {
    ops.push({
      kind: op.kind,
      oldIndex: op.oldIndex === -1 ? -1 : op.oldIndex + prefix,
      newIndex: op.newIndex === -1 ? -1 : op.newIndex + prefix,
    })
  }
  for (let index = 0; index < suffix; index++) {
    ops.push({
      kind: "context",
      oldIndex: a.length - suffix + index,
      newIndex: b.length - suffix + index,
    })
  }
  return ops
}

/** Builds unified hunks from edit operations: deletions precede additions in each change block. */
export function buildDiffHunks(
  ops: Op[],
  oldLines: SourceLine[],
  newLines: SourceLine[],
  context: number = DIFF_CONTEXT,
): { hunks: DiffHunk[]; additions: number; deletions: number } {
  const ordered: Op[] = []
  let additions = 0
  let deletions = 0
  for (let index = 0; index < ops.length; ) {
    if (ops[index].kind === "context") {
      ordered.push(ops[index])
      index++
      continue
    }
    const deletes: Op[] = []
    const adds: Op[] = []
    while (index < ops.length && ops[index].kind !== "context") {
      if (ops[index].kind === "del") deletes.push(ops[index])
      else adds.push(ops[index])
      index++
    }
    ordered.push(...deletes, ...adds)
    deletions += deletes.length
    additions += adds.length
  }

  const ranges: Array<[number, number]> = []
  for (let index = 0; index < ordered.length; index++) {
    if (ordered[index].kind === "context") continue
    const start = Math.max(0, index - context)
    const end = Math.min(ordered.length, index + 1 + context)
    const last = ranges[ranges.length - 1]
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else ranges.push([start, end])
  }

  const hunks: DiffHunk[] = ranges.map(([start, end]) => {
    const lines: DiffLine[] = []
    let oldStart = 0
    let newStart = 0
    let oldLinesCount = 0
    let newLinesCount = 0
    for (let index = start; index < end; index++) {
      const op = ordered[index]
      if (op.kind === "context") {
        const oldLine = oldLines[op.oldIndex]
        const newLine = newLines[op.newIndex]
        const oldNumber = op.oldIndex + 1
        const newNumber = op.newIndex + 1
        if (oldLinesCount === 0) oldStart = oldNumber
        if (newLinesCount === 0) newStart = newNumber
        oldLinesCount++
        newLinesCount++
        lines.push({
          kind: "context",
          oldNumber,
          newNumber,
          text: oldLine.text,
          noNewline: oldLine.noNewline || newLine.noNewline,
        })
      } else if (op.kind === "del") {
        const oldLine = oldLines[op.oldIndex]
        if (oldLinesCount === 0) oldStart = op.oldIndex + 1
        oldLinesCount++
        lines.push({
          kind: "del",
          oldNumber: op.oldIndex + 1,
          newNumber: 0,
          text: oldLine.text,
          noNewline: oldLine.noNewline,
        })
      } else {
        const newLine = newLines[op.newIndex]
        if (newLinesCount === 0) newStart = op.newIndex + 1
        newLinesCount++
        lines.push({
          kind: "add",
          oldNumber: 0,
          newNumber: op.newIndex + 1,
          text: newLine.text,
          noNewline: newLine.noNewline,
        })
      }
    }
    return { oldStart, oldLines: oldLinesCount, newStart, newLines: newLinesCount, lines }
  })

  return { hunks, additions, deletions }
}

async function readBlob(root: string, spec: string): Promise<BlobResult> {
  const result = await runGitBuffer(root, ["cat-file", "blob", spec])
  if (result.ok) return { ok: true, data: result.stdout, error: "" }
  const text = `${result.stderr}\n${result.error}`
  if (MISSING_OBJECT.test(text)) return { ok: true, data: null, error: "" }
  return { ok: false, data: null, error: result.error || result.stderr || "读取 Git 对象失败" }
}

async function readWorktree(root: string, relative: string): Promise<BlobResult> {
  const absolute = path.resolve(root, relative)
  const prefix = root.endsWith(path.sep) ? root : root + path.sep
  if (!absolute.startsWith(prefix)) return { ok: false, data: null, error: "路径超出仓库范围" }
  try {
    const info = await lstat(absolute)
    if (info.isSymbolicLink()) {
      const target = await readlink(absolute)
      return { ok: true, data: Buffer.from(target), error: "" }
    }
    if (info.isDirectory()) return { ok: true, data: null, directory: true, error: "" }
    const data = await readFile(absolute)
    return { ok: true, data, error: "" }
  } catch (cause) {
    const code = (cause as NodeJS.ErrnoException).code
    if (code === "ENOENT" || code === "ENOTDIR") return { ok: true, data: null, error: "" }
    return { ok: false, data: null, error: `无法读取工作区文件：${describeError(cause)}` }
  }
}

export interface ReadDiffInput {
  directory: string
  path: string
  origPath?: string
  section: string
}

/**
 * Reads both sides of one changed file and computes its line diff. Never throws: every failure is
 * returned as a `FileDiff` with a non-ok status and a Chinese message.
 */
export async function readFileDiff(input: ReadDiffInput): Promise<FileDiff> {
  const directory = typeof input?.directory === "string" ? input.directory : ""
  const rawPath = typeof input?.path === "string" ? input.path : ""
  const rawOrig = typeof input?.origPath === "string" ? input.origPath : ""
  const rawSection = typeof input?.section === "string" ? input.section : ""
  const section: DiffSection = isSection(rawSection) ? rawSection : "changes"
  const cleanPath = rawPath.replace(/\/+$/, "")

  const fail = (status: FileDiff["status"], message: string, error = ""): FileDiff => ({
    ...emptyFileDiff(directory, section, cleanPath),
    status,
    origPath: section === "staged" ? rawOrig : "",
    error: error || message,
    message,
  })

  if (rawSection !== section) return fail("error", "未知的差异分组")
  if (!validDirectory(directory)) return fail("error", "无效的工作目录")
  if (!rawPath) return fail("error", "缺少文件路径")
  if (rawPath.endsWith("/")) {
    return fail(
      "folder",
      "这是一个未跟踪的文件夹，Git 只把它汇总成一行。请展开分组后选择其中的文件查看差异，或先暂存该文件夹。",
    )
  }
  if (!isSafeRepoPath(rawPath)) return fail("error", "非法的文件路径")
  if (section === "staged" && rawOrig && !isSafeRepoPath(rawOrig)) return fail("error", "非法的原文件路径")

  try {
    const found = await findRepo(directory)
    if (!found.repo) {
      return fail("error", found.notRepo ? "当前目录不是 Git 仓库" : found.error || "无法定位 Git 仓库")
    }
    const root = found.repo.root
    const result: FileDiff = {
      ...emptyFileDiff(root, section, rawPath),
      section,
      origPath: section === "staged" ? rawOrig : "",
    }

    let oldData: Buffer | null = null
    let newData: Buffer | null = null

    if (section === "staged") {
      const head = await runGit(root, ["rev-parse", "--verify", "--quiet", "HEAD"], { timeout: 10_000 })
      const unborn = !head.ok
      result.oldLabel = unborn ? "尚无提交" : "HEAD"
      result.newLabel = "暂存区"
      const oldPath = rawOrig || rawPath
      if (!unborn) {
        const blob = await readBlob(root, `HEAD:${oldPath}`)
        if (!blob.ok) return { ...result, status: "error", error: blob.error, message: blob.error }
        oldData = blob.data
      }
      const staged = await readBlob(root, `:${rawPath}`)
      if (!staged.ok) return { ...result, status: "error", error: staged.error, message: staged.error }
      newData = staged.data
      result.oldPath = oldData !== null ? oldPath : ""
      result.newPath = newData !== null ? rawPath : ""
      if (rawOrig) result.origPath = rawOrig
    } else if (section === "changes") {
      result.oldLabel = "暂存区"
      result.newLabel = "工作区"
      const index = await readBlob(root, `:${rawPath}`)
      if (!index.ok) return { ...result, status: "error", error: index.error, message: index.error }
      oldData = index.data
      const worktree = await readWorktree(root, rawPath)
      if (!worktree.ok) return { ...result, status: "error", error: worktree.error, message: worktree.error }
      if (worktree.directory) {
        return {
          ...result,
          status: "folder",
          message: "工作区中的该路径是一个文件夹，无法按文件比较。",
        }
      }
      newData = worktree.data
      result.oldPath = oldData !== null ? rawPath : ""
      result.newPath = newData !== null ? rawPath : ""
    } else if (section === "untracked") {
      result.oldLabel = "空"
      result.newLabel = "工作区"
      const worktree = await readWorktree(root, rawPath)
      if (!worktree.ok) return { ...result, status: "error", error: worktree.error, message: worktree.error }
      if (worktree.directory) {
        return { ...result, status: "folder", message: "这是一个未跟踪的文件夹，请选择其中的文件查看差异。" }
      }
      newData = worktree.data
      result.newPath = newData !== null ? rawPath : ""
    } else {
      result.oldLabel = "暂存区（当前）"
      result.newLabel = "工作区（含冲突标记）"
      let ours = await readBlob(root, `:2:${rawPath}`)
      if (ours.ok && ours.data === null) {
        // Cases like "deleted by us" have no stage 2; show the other staged side instead of an empty pane.
        const theirs = await readBlob(root, `:3:${rawPath}`)
        if (!theirs.ok) return { ...result, status: "error", error: theirs.error, message: theirs.error }
        if (theirs.data !== null) {
          ours = theirs
          result.oldLabel = "暂存区（冲突的另一侧）"
        }
      }
      if (!ours.ok) return { ...result, status: "error", error: ours.error, message: ours.error }
      oldData = ours.data
      const worktree = await readWorktree(root, rawPath)
      if (!worktree.ok) return { ...result, status: "error", error: worktree.error, message: worktree.error }
      if (worktree.directory) {
        return { ...result, status: "folder", message: "工作区中的该路径是一个文件夹，无法按文件比较。" }
      }
      newData = worktree.data
      result.oldPath = oldData !== null ? rawPath : ""
      result.newPath = newData !== null ? rawPath : ""
    }

    if (oldData === null && newData === null) {
      return {
        ...result,
        status: "missing",
        message: "比较双方都没有内容：文件可能已被移除、暂存状态已变化，或尚未添加。",
      }
    }

    if ((oldData && isBinaryBuffer(oldData)) || (newData && isBinaryBuffer(newData))) {
      return { ...result, status: "binary", message: "二进制文件无法显示文本差异。" }
    }
    if ((oldData && oldData.length > MAX_DIFF_BYTES) || (newData && newData.length > MAX_DIFF_BYTES)) {
      return {
        ...result,
        status: "too-large",
        message: `文件超过 ${Math.round(MAX_DIFF_BYTES / 1024)} KB，已跳过差异计算。`,
      }
    }

    const oldLines = oldData ? splitSourceLines(oldData) : []
    const newLines = newData ? splitSourceLines(newData) : []
    if (oldLines.length > MAX_DIFF_LINES || newLines.length > MAX_DIFF_LINES) {
      return {
        ...result,
        status: "too-large",
        message: `文件超过 ${MAX_DIFF_LINES} 行，已跳过差异计算。`,
      }
    }

    const ops = computeDiffOps(oldLines.map(lineKey), newLines.map(lineKey))
    const { hunks, additions, deletions } = buildDiffHunks(ops, oldLines, newLines)
    const message =
      hunks.length > 0
        ? ""
        : oldData !== null && newData !== null
          ? "两边的文本内容一致，可能只有权限、文件模式或编码标记的变化。"
          : "没有可显示的差异。"

    return { ...result, status: "ok", additions, deletions, hunks, error: "", message }
  } catch (cause) {
    const message = describeError(cause)
    return fail("error", message, message)
  }
}
