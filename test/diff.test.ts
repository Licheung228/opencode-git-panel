import { afterAll, describe, expect, test } from "bun:test"
import { execFileSync } from "node:child_process"
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import {
  buildDiffHunks,
  computeDiffOps,
  isSafeRepoPath,
  MAX_DIFF_BYTES,
  MAX_DIFF_LINES,
  myersDiff,
  readFileDiff,
  splitSourceLines,
  type SourceLine,
} from "../src/diff"
import { readStatus, stageChanges } from "../src/git"
import { GitRpc } from "../src/rpc"

const temps: string[] = []
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, LC_ALL: "C" } })
}

function makeTempDir(label = "diff"): string {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), `git-panel-${label}-`)))
  temps.push(dir)
  return dir
}

function makeRepo(): string {
  const dir = makeTempDir()
  git(dir, "init", "-q", "-b", "main")
  git(dir, "config", "user.name", "Test User")
  git(dir, "config", "user.email", "test@example.com")
  git(dir, "config", "commit.gpgsign", "false")
  return dir
}

function write(dir: string, name: string, content: string | Buffer) {
  const file = path.join(dir, name)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, content)
}

function commitAll(dir: string, message = "seed") {
  git(dir, "add", "-A")
  git(dir, "commit", "-q", "-m", message)
}

function numbered(from: number, to: number, prefix = "line"): string {
  const lines: string[] = []
  for (let n = from; n <= to; n++) lines.push(`${prefix}${n}`)
  return lines.join("\n") + "\n"
}

function lines(texts: string[], lastNoNewline = false): SourceLine[] {
  return texts.map((text, index) => ({
    text,
    noNewline: lastNoNewline && index === texts.length - 1,
  }))
}

function lineTexts(diff: Awaited<ReturnType<typeof readFileDiff>>): string[] {
  return diff.hunks.flatMap((hunk) => hunk.lines.map((line) => `${line.kind}:${line.text}`))
}

describe("diff helpers", () => {
  test("isSafeRepoPath rejects traversal, absolute paths and .git metadata", () => {
    expect(isSafeRepoPath("a.txt")).toBe(true)
    expect(isSafeRepoPath("dir with space/中文.txt")).toBe(true)
    expect(isSafeRepoPath("")).toBe(false)
    expect(isSafeRepoPath("../secret")).toBe(false)
    expect(isSafeRepoPath("dir/../secret")).toBe(false)
    expect(isSafeRepoPath("/etc/passwd")).toBe(false)
    expect(isSafeRepoPath(".git/config")).toBe(false)
    expect(isSafeRepoPath("dir//a.txt")).toBe(false)
    expect(isSafeRepoPath("dir/./a.txt")).toBe(false)
    expect(isSafeRepoPath("dir\\a.txt")).toBe(false)
  })

  test("splitSourceLines handles empty input, CRLF, BOM and missing trailing newline", () => {
    expect(splitSourceLines(Buffer.from(""))).toEqual([])
    expect(splitSourceLines(Buffer.from("\n"))).toEqual([{ text: "", noNewline: false }])
    expect(splitSourceLines(Buffer.from("a\nb\n"))).toEqual([
      { text: "a", noNewline: false },
      { text: "b", noNewline: false },
    ])
    expect(splitSourceLines(Buffer.from("a\r\nb"))).toEqual([
      { text: "a", noNewline: false },
      { text: "b", noNewline: true },
    ])
    expect(splitSourceLines(Buffer.from("\uFEFFhello\nworld"))).toEqual([
      { text: "hello", noNewline: false },
      { text: "world", noNewline: true },
    ])
  })

  test("builds a hunk with three lines of context and correct line numbers", () => {
    const oldTexts = ["a", "b", "c", "d", "e", "f", "g", "h", "i"]
    const newTexts = ["a", "B", "c", "d", "e", "f", "g", "h", "x", "i"]
    const ops = computeDiffOps(oldTexts, newTexts)
    const { hunks, additions, deletions } = buildDiffHunks(ops, lines(oldTexts), lines(newTexts))
    expect(additions).toBe(2)
    expect(deletions).toBe(1)
    expect(hunks).toHaveLength(1)
    expect(hunks[0]).toMatchObject({ oldStart: 1, oldLines: 9, newStart: 1, newLines: 10 })
    expect(hunks[0].lines.map((line) => [line.kind, line.oldNumber, line.newNumber, line.text])).toEqual([
      ["context", 1, 1, "a"],
      ["del", 2, 0, "b"],
      ["add", 0, 2, "B"],
      ["context", 3, 3, "c"],
      ["context", 4, 4, "d"],
      ["context", 5, 5, "e"],
      ["context", 6, 6, "f"],
      ["context", 7, 7, "g"],
      ["context", 8, 8, "h"],
      ["add", 0, 9, "x"],
      ["context", 9, 10, "i"],
    ])
  })

  test("splits distant changes into separate hunks", () => {
    const oldTexts = Array.from({ length: 20 }, (_, index) => `a${index + 1}`)
    const newTexts = [...oldTexts]
    newTexts[1] = "b2"
    newTexts[18] = "b19"
    const { hunks } = buildDiffHunks(computeDiffOps(oldTexts, newTexts), lines(oldTexts), lines(newTexts))
    expect(hunks).toHaveLength(2)
    expect(hunks[0]).toMatchObject({ oldStart: 1, oldLines: 5, newStart: 1, newLines: 5 })
    expect(hunks[1]).toMatchObject({ oldStart: 16, oldLines: 5, newStart: 16, newLines: 5 })
  })

  test("added and deleted files use zero start lines on the empty side", () => {
    const added = buildDiffHunks(
      computeDiffOps([], ["x", "y"]),
      lines([]),
      lines(["x", "y"]),
    )
    expect(added.additions).toBe(2)
    expect(added.deletions).toBe(0)
    expect(added.hunks).toHaveLength(1)
    expect(added.hunks[0]).toMatchObject({ oldStart: 0, oldLines: 0, newStart: 1, newLines: 2 })

    const deleted = buildDiffHunks(computeDiffOps(["x", "y"], []), lines(["x", "y"]), lines([]))
    expect(deleted.deletions).toBe(2)
    expect(deleted.hunks[0]).toMatchObject({ oldStart: 1, oldLines: 2, newStart: 0, newLines: 0 })
  })

  test("distinguishes a missing trailing newline", () => {
    const oldLines = lines(["same"])
    const newLines = lines(["same"], true)
    const ops = computeDiffOps(
      oldLines.map((line) => line.text),
      newLines.map((line) => `${line.text}\u0000`),
    )
    const { hunks } = buildDiffHunks(ops, oldLines, newLines)
    expect(hunks).toHaveLength(1)
    expect(hunks[0].lines.map((line) => [line.kind, line.noNewline])).toEqual([
      ["del", false],
      ["add", true],
    ])
  })

  test("falls back to a whole-block replacement when the edit distance exceeds the cap", () => {
    const a = Array.from({ length: 30 }, (_, index) => `a${index}`)
    const b = Array.from({ length: 30 }, (_, index) => `b${index}`)
    expect(myersDiff(a, b, 5)).toBeNull()
    const ops = computeDiffOps(a, b, 5)
    expect(ops).toHaveLength(60)
    expect(ops.slice(0, 30).every((op) => op.kind === "del")).toBe(true)
    expect(ops.slice(30).every((op) => op.kind === "add")).toBe(true)
  })
})

describe("readFileDiff", () => {
  test("staged and worktree diffs compare the right sides for partially staged files", async () => {
    const dir = makeRepo()
    write(dir, "a.txt", numbered(1, 10))
    commitAll(dir)

    write(dir, "a.txt", numbered(1, 10).replace("line2", "line2 worktree"))
    let status = await readStatus(dir)
    let change = status.changes.find((file) => file.path === "a.txt")!
    let diff = await readFileDiff({ directory: dir, path: change.path, origPath: change.origPath, section: "changes" })
    expect(diff).toMatchObject({
      status: "ok",
      oldLabel: "暂存区",
      newLabel: "工作区",
      oldPath: "a.txt",
      newPath: "a.txt",
      additions: 1,
      deletions: 1,
    })
    expect(lineTexts(diff)).toContain("del:line2")
    expect(lineTexts(diff)).toContain("add:line2 worktree")

    // Stage that edit, then change another line in the worktree.
    await stageChanges(dir, ["a.txt"])
    write(dir, "a.txt", numbered(1, 10).replace("line2", "line2 worktree").replace("line9", "line9 again"))
    status = await readStatus(dir)
    const staged = status.staged.find((file) => file.path === "a.txt")!
    change = status.changes.find((file) => file.path === "a.txt")!

    const stagedDiff = await readFileDiff({
      directory: dir,
      path: staged.path,
      origPath: staged.origPath,
      section: "staged",
    })
    expect(stagedDiff).toMatchObject({
      status: "ok",
      oldLabel: "HEAD",
      newLabel: "暂存区",
      oldPath: "a.txt",
      newPath: "a.txt",
      additions: 1,
      deletions: 1,
    })
    expect(lineTexts(stagedDiff)).toContain("add:line2 worktree")
    expect(lineTexts(stagedDiff)).not.toContain("add:line9 again")

    const worktreeDiff = await readFileDiff({
      directory: dir,
      path: change.path,
      origPath: change.origPath,
      section: "changes",
    })
    expect(worktreeDiff).toMatchObject({ status: "ok", additions: 1, deletions: 1 })
    expect(lineTexts(worktreeDiff)).toContain("del:line9")
    expect(lineTexts(worktreeDiff)).toContain("add:line9 again")
    expect(lineTexts(worktreeDiff)).not.toContain("add:line2 worktree")
  })

  test("unborn repositories diff staged additions against an empty old side", async () => {
    const dir = makeRepo()
    write(dir, "x.txt", "one\ntwo\n")
    await stageChanges(dir, ["x.txt"])
    const status = await readStatus(dir)
    const staged = status.staged[0]
    const diff = await readFileDiff({ directory: dir, path: staged.path, origPath: staged.origPath, section: "staged" })
    expect(diff).toMatchObject({
      status: "ok",
      oldLabel: "尚无提交",
      newLabel: "暂存区",
      oldPath: "",
      newPath: "x.txt",
      additions: 2,
      deletions: 0,
    })
    expect(diff.hunks).toHaveLength(1)
    expect(diff.hunks[0]).toMatchObject({ oldStart: 0, oldLines: 0, newStart: 1, newLines: 2 })
    expect(lineTexts(diff)).toEqual(["add:one", "add:two"])
  })

  test("untracked files and untracked folders", async () => {
    const dir = makeRepo()
    write(dir, "seed.txt", "seed\n")
    commitAll(dir)
    write(dir, "notes.txt", "first\nsecond\n")
    write(dir, "folder/inner.txt", "inner\n")

    const status = await readStatus(dir)
    expect(status.untracked.map((file) => file.path)).toEqual(["folder/", "notes.txt"])

    const file = status.untracked.find((entry) => entry.path === "notes.txt")!
    const diff = await readFileDiff({ directory: dir, path: file.path, origPath: "", section: "untracked" })
    expect(diff).toMatchObject({
      status: "ok",
      oldLabel: "空",
      newLabel: "工作区",
      oldPath: "",
      newPath: "notes.txt",
      additions: 2,
      deletions: 0,
    })

    const folder = await readFileDiff({ directory: dir, path: "folder/", origPath: "", section: "untracked" })
    expect(folder.status).toBe("folder")
    expect(folder.hunks).toEqual([])
    expect(folder.message).toContain("文件夹")
  })

  test("staged rename uses HEAD:origPath and the index:path, and further worktree edits compare against the index", async () => {
    const dir = makeRepo()
    write(dir, "orig.txt", numbered(1, 20))
    commitAll(dir)

    renameSync(path.join(dir, "orig.txt"), path.join(dir, "renamed.txt"))
    write(dir, "renamed.txt", numbered(1, 20) + "21\n")
    git(dir, "add", "-A")
    let status = await readStatus(dir)
    let staged = status.staged.find((file) => file.path === "renamed.txt")!
    expect(staged.kind).toBe("renamed")
    expect(staged.origPath).toBe("orig.txt")

    let diff = await readFileDiff({
      directory: dir,
      path: staged.path,
      origPath: staged.origPath,
      section: "staged",
    })
    expect(diff).toMatchObject({
      status: "ok",
      origPath: "orig.txt",
      oldLabel: "HEAD",
      newLabel: "暂存区",
      oldPath: "orig.txt",
      newPath: "renamed.txt",
      additions: 1,
      deletions: 0,
    })
    expect(diff.hunks).toHaveLength(1)
    expect(diff.hunks[0]).toMatchObject({ oldStart: 18, oldLines: 3, newStart: 18, newLines: 4 })
    expect(diff.hunks[0].lines.at(-1)).toMatchObject({ kind: "add", newNumber: 21, text: "21" })

    // Edit the renamed file again in the worktree: the changes diff compares index:renamed.txt with the worktree.
    write(dir, "renamed.txt", numbered(1, 20).replace("line1", "line1 edited") + "21\n")
    status = await readStatus(dir)
    const change = status.changes.find((file) => file.path === "renamed.txt")!
    diff = await readFileDiff({
      directory: dir,
      path: change.path,
      origPath: change.origPath,
      section: "changes",
    })
    expect(diff).toMatchObject({
      status: "ok",
      origPath: "",
      oldPath: "renamed.txt",
      newPath: "renamed.txt",
      oldLabel: "暂存区",
      newLabel: "工作区",
      additions: 1,
      deletions: 1,
    })
    expect(lineTexts(diff)).toContain("del:line1")
    expect(lineTexts(diff)).toContain("add:line1 edited")
  })

  test("deleted files show an empty new side in the worktree and stages", async () => {
    const dir = makeRepo()
    write(dir, "del.txt", "a\nb\n")
    commitAll(dir)
    unlinkSync(path.join(dir, "del.txt"))
    let status = await readStatus(dir)
    const change = status.changes.find((file) => file.path === "del.txt")!
    let diff = await readFileDiff({ directory: dir, path: change.path, origPath: change.origPath, section: "changes" })
    expect(diff).toMatchObject({
      status: "ok",
      oldPath: "del.txt",
      newPath: "",
      additions: 0,
      deletions: 2,
    })
    expect(lineTexts(diff)).toEqual(["del:a", "del:b"])

    await stageChanges(dir, ["del.txt"])
    status = await readStatus(dir)
    const staged = status.staged.find((file) => file.path === "del.txt")!
    diff = await readFileDiff({ directory: dir, path: staged.path, origPath: staged.origPath, section: "staged" })
    expect(diff).toMatchObject({
      status: "ok",
      oldLabel: "HEAD",
      newLabel: "暂存区",
      oldPath: "del.txt",
      newPath: "",
      additions: 0,
      deletions: 2,
    })
  })

  test("binary files are reported without text hunks", async () => {
    const dir = makeRepo()
    write(dir, "seed.txt", "seed\n")
    commitAll(dir)
    write(dir, "image.bin", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02, 0x0a]))
    const diff = await readFileDiff({ directory: dir, path: "image.bin", origPath: "", section: "untracked" })
    expect(diff.status).toBe("binary")
    expect(diff.hunks).toEqual([])
    expect(diff.additions).toBe(0)
    expect(diff.deletions).toBe(0)
    expect(diff.message).toContain("二进制")
  })

  test("oversized and very long files are skipped with an explanation", async () => {
    const dir = makeRepo()
    write(dir, "seed.txt", "seed\n")
    commitAll(dir)

    write(dir, "big.txt", Buffer.alloc(MAX_DIFF_BYTES + 1, 0x61))
    const big = await readFileDiff({ directory: dir, path: "big.txt", origPath: "", section: "untracked" })
    expect(big.status).toBe("too-large")
    expect(big.hunks).toEqual([])
    expect(big.message).toContain("KB")

    write(dir, "long.txt", "x\n".repeat(MAX_DIFF_LINES + 1))
    const long = await readFileDiff({ directory: dir, path: "long.txt", origPath: "", section: "untracked" })
    expect(long.status).toBe("too-large")
    expect(long.hunks).toEqual([])
    expect(long.message).toContain("行")
  })

  test("merges conflicts by comparing the staged ours blob with the worktree markers", async () => {
    const dir = makeRepo()
    write(dir, "c.txt", "base\n")
    commitAll(dir)
    git(dir, "checkout", "-q", "-b", "feature")
    write(dir, "c.txt", "theirs\n")
    commitAll(dir, "theirs")
    git(dir, "checkout", "-q", "main")
    write(dir, "c.txt", "ours\n")
    commitAll(dir, "ours")
    let conflicted = false
    try {
      git(dir, "merge", "--no-edit", "feature")
    } catch {
      conflicted = true
    }
    expect(conflicted).toBe(true)

    const status = await readStatus(dir)
    expect(status.conflicts.map((file) => file.path)).toContain("c.txt")
    const diff = await readFileDiff({ directory: dir, path: "c.txt", origPath: "", section: "conflicts" })
    expect(diff.status).toBe("ok")
    expect(diff.oldLabel).toContain("暂存区")
    expect(diff.newLabel).toContain("工作区")
    expect(diff.oldPath).toBe("c.txt")
    expect(diff.newPath).toBe("c.txt")
    const texts = lineTexts(diff)
    expect(texts.some((line) => line.startsWith("add:<<<<<<<"))).toBe(true)
    expect(texts).toContain("context:ours")
    expect(texts).toContain("add:=======")
    expect(texts).toContain("add:theirs")
    expect(texts.some((line) => line.startsWith("add:>>>>>>>"))).toBe(true)
    expect(texts.some((line) => line.startsWith("del:base"))).toBe(false)
  })

  test("a mode-only change has no hunks and explains why", async () => {
    const dir = makeRepo()
    write(dir, "run.sh", "echo hi\n")
    commitAll(dir)
    chmodSync(path.join(dir, "run.sh"), 0o755)
    const status = await readStatus(dir)
    const change = status.changes.find((file) => file.path === "run.sh")!
    const diff = await readFileDiff({ directory: dir, path: change.path, origPath: change.origPath, section: "changes" })
    expect(diff.status).toBe("ok")
    expect(diff.hunks).toEqual([])
    expect(diff.additions).toBe(0)
    expect(diff.deletions).toBe(0)
    expect(diff.message).toContain("一致")
  })

  test("falls back gracefully for very large rewrites under the line limit", async () => {
    const dir = makeRepo()
    write(dir, "seed.txt", "seed\n")
    commitAll(dir)
    const count = 2100
    write(dir, "huge.txt", Array.from({ length: count }, (_, index) => `new-${index}`).join("\n") + "\n")
    git(dir, "add", "huge.txt")
    commitAll(dir, "huge")
    write(dir, "huge.txt", Array.from({ length: count }, (_, index) => `changed-${index}`).join("\n") + "\n")
    const diff = await readFileDiff({ directory: dir, path: "huge.txt", origPath: "", section: "changes" })
    expect(diff.status).toBe("ok")
    expect(diff.additions).toBe(count)
    expect(diff.deletions).toBe(count)
    expect(diff.hunks).toHaveLength(1)
  })

  test("rejects invalid paths, directories and unknown sections without throwing", async () => {
    const dir = makeRepo()
    write(dir, "a.txt", "a\n")
    commitAll(dir)
    write(dir, "a.txt", "b\n")

    expect((await readFileDiff({ directory: dir, path: "../escape.txt", origPath: "", section: "changes" })).status).toBe(
      "error",
    )
    expect((await readFileDiff({ directory: dir, path: ".git/config", origPath: "", section: "changes" })).status).toBe(
      "error",
    )
    expect((await readFileDiff({ directory: dir, path: "/etc/passwd", origPath: "", section: "changes" })).status).toBe(
      "error",
    )
    expect((await readFileDiff({ directory: dir, path: "a.txt", origPath: "../old.txt", section: "staged" })).status).toBe(
      "error",
    )
    expect((await readFileDiff({ directory: dir, path: "a.txt", origPath: "", section: "bogus" })).status).toBe("error")
    expect((await readFileDiff({ directory: "relative/dir", path: "a.txt", origPath: "", section: "changes" })).status).toBe(
      "error",
    )
    const plain = makeTempDir("not-a-repo")
    expect((await readFileDiff({ directory: plain, path: "a.txt", origPath: "", section: "changes" })).status).toBe(
      "error",
    )
    // A missing worktree file that is also missing from the index is reported as missing, not thrown.
    const missing = await readFileDiff({ directory: dir, path: "never.txt", origPath: "", section: "changes" })
    expect(["missing", "error"]).toContain(missing.status)
  })

  test("results match the RPC schema keys", async () => {
    const dir = makeRepo()
    write(dir, "a.txt", "one\ntwo\n")
    commitAll(dir)
    write(dir, "a.txt", "one\nTWO\n")
    const diff = await readFileDiff({ directory: dir, path: "a.txt", origPath: "", section: "changes" })
    expect(diff.hunks.length).toBeGreaterThan(0)

    const methods = (GitRpc as unknown as { methods: Record<string, { output: Record<string, any> }> }).methods
    const schema = methods.diff.output
    expect(Object.keys(diff).sort()).toEqual(Object.keys(schema.properties).sort())
    expect(schema.required.slice().sort()).toEqual(Object.keys(diff).sort())
    expect(schema.additionalProperties).toBe(false)

    const hunkSchema = schema.properties.hunks.items
    expect(Object.keys(diff.hunks[0]).sort()).toEqual(Object.keys(hunkSchema.properties).sort())
    expect(hunkSchema.required.slice().sort()).toEqual(Object.keys(diff.hunks[0]).sort())
    expect(hunkSchema.additionalProperties).toBe(false)

    const lineSchema = hunkSchema.properties.lines.items
    expect(Object.keys(diff.hunks[0].lines[0]).sort()).toEqual(Object.keys(lineSchema.properties).sort())
    expect(lineSchema.required.slice().sort()).toEqual(Object.keys(diff.hunks[0].lines[0]).sort())
    expect(lineSchema.additionalProperties).toBe(false)
  })
})
