import { afterAll, describe, expect, test } from "bun:test"
import { execFileSync } from "node:child_process"
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, renameSync, unlinkSync, existsSync, realpathSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { unstagePaths } from "../src/api"
import { commitChanges, parsePorcelainV2, readStatus, stageChanges, unstageChanges } from "../src/git"

const temps: string[] = []
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, LC_ALL: "C" } })
}

function makeRepo() {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "git-panel-test-")))
  temps.push(dir)
  git(dir, "init", "-q", "-b", "main")
  git(dir, "config", "user.name", "Test User")
  git(dir, "config", "user.email", "test@example.com")
  git(dir, "config", "commit.gpgsign", "false")
  return dir
}

function write(dir: string, name: string, content: string) {
  const file = path.join(dir, name)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, content)
}

describe("parsePorcelainV2", () => {
  test("parses headers and entries", () => {
    const raw = [
      "# branch.oid 1234567890abcdef",
      "# branch.head feature/x",
      "# branch.upstream origin/feature/x",
      "# branch.ab +2 -1",
      "1 .M N... 100644 100644 100644 aaa bbb src/server.ts",
      "1 MM N... 100644 100644 100644 aaa bbb src/both.ts",
      "1 A. N... 000000 100644 100644 000 bbb added.txt",
      "2 R. N... 100644 100644 100644 aaa bbb R100 new name.ts",
      "old name.ts",
      "u UU N... 100644 100644 100644 100644 aaa bbb ccc conflict.ts",
      "? untracked dir/file.txt",
      "1 .D N... 100644 100644 000000 aaa bbb deleted.txt",
      "",
    ].join("\0")
    const parsed = parsePorcelainV2(raw)
    expect(parsed.branch).toBe("feature/x")
    expect(parsed.detached).toBe(false)
    expect(parsed.unborn).toBe(false)
    expect(parsed.upstream).toBe("origin/feature/x")
    expect(parsed.ahead).toBe(2)
    expect(parsed.behind).toBe(1)
    expect(parsed.staged.map((f) => [f.path, f.status, f.origPath])).toEqual([
      ["added.txt", "A", ""],
      ["new name.ts", "R", "old name.ts"],
      ["src/both.ts", "M", ""],
    ])
    expect(parsed.changes.map((f) => [f.path, f.status])).toEqual([
      ["deleted.txt", "D"],
      ["src/both.ts", "M"],
      ["src/server.ts", "M"],
    ])
    expect(parsed.untracked.map((f) => f.path)).toEqual(["untracked dir/file.txt"])
    expect(parsed.conflicts.map((f) => [f.path, f.index, f.worktree])).toEqual([["conflict.ts", "U", "U"]])
  })

  test("detached, unborn, no upstream", () => {
    const parsed = parsePorcelainV2("# branch.oid (initial)\0# branch.head (detached)\0? a.txt\0")
    expect(parsed.unborn).toBe(true)
    expect(parsed.detached).toBe(true)
    expect(parsed.branch).toBe("")
    expect(parsed.ahead).toBe(0)
  })
})

describe("readStatus + mutations", () => {
  test("reports a non-repository directory", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "git-panel-norepo-"))
    temps.push(dir)
    const status = await readStatus(dir)
    expect(status.kind).toBe("no-repo")
    expect(status.root).toBe(dir)
  })

  test("unborn repo, staging, unstaging, committing", async () => {
    const dir = makeRepo()
    write(dir, "a.txt", "hello\n")
    write(dir, "dir with space/b[1].txt", "bracket\n")

    let status = await readStatus(dir)
    expect(status.kind).toBe("repo")
    expect(status.branch).toBe("main")
    expect(status.unborn).toBe(true)
    expect(status.detached).toBe(false)
    // Untracked directories are collapsed by --untracked-files=normal.
    expect(status.untracked.map((f) => f.path)).toEqual(["a.txt", "dir with space/"])
    expect(status.staged).toHaveLength(0)

    // Stage a single file, including pathspec-special characters.
    let result = await stageChanges(dir, ["dir with space/b[1].txt"])
    expect(result.ok).toBe(true)
    status = await readStatus(dir)
    expect(status.staged.map((f) => [f.path, f.status])).toEqual([["dir with space/b[1].txt", "A"]])
    expect(status.untracked.map((f) => f.path)).toEqual(["a.txt"])

    // Unstage on an unborn HEAD (no HEAD to restore from).
    result = await unstageChanges(dir, ["dir with space/b[1].txt"])
    expect(result.ok).toBe(true)
    status = await readStatus(dir)
    expect(status.staged).toHaveLength(0)
    expect(status.untracked).toHaveLength(2)

    // Stage everything and commit.
    result = await stageChanges(dir, [])
    expect(result.ok).toBe(true)
    const committed = await commitChanges(dir, "feat: initial commit", false)
    expect(committed).toMatchObject({ ok: true, error: "", subject: "feat: initial commit" })
    expect(committed.hash.length).toBeGreaterThan(3)

    status = await readStatus(dir)
    expect(status.unborn).toBe(false)
    expect(status.staged).toHaveLength(0)
    expect(status.untracked).toHaveLength(0)
    expect(status.changes).toHaveLength(0)
  })

  test("modify, delete, rename, partial staging and stageAll commit", async () => {
    const dir = makeRepo()
    write(dir, "one.txt", "one\n")
    write(dir, "two.txt", "two\n")
    write(dir, "old.txt", "rename me\n")
    write(dir, "del.txt", "delete me\n")
    await stageChanges(dir, [])
    expect((await commitChanges(dir, "chore: seed", false)).ok).toBe(true)

    // Worktree changes.
    write(dir, "one.txt", "one changed\n")
    unlinkSync(path.join(dir, "del.txt"))
    renameSync(path.join(dir, "old.txt"), path.join(dir, "new.txt"))
    write(dir, "untracked.txt", "new\n")

    let status = await readStatus(dir)
    expect(status.changes.map((f) => [f.path, f.status]).sort()).toEqual([
      ["del.txt", "D"],
      ["old.txt", "D"],
      ["one.txt", "M"],
    ])
    // Rename detection only happens in the index; unstaged it is D + untracked.
    expect(status.untracked.map((f) => f.path)).toEqual(["new.txt", "untracked.txt"])

    // Staging a modified tracked file stages its current content.
    expect((await stageChanges(dir, ["one.txt"])).ok).toBe(true)
    status = await readStatus(dir)
    expect(status.staged.map((f) => [f.path, f.status])).toEqual([["one.txt", "M"]])
    expect(status.changes.map((f) => f.path)).not.toContain("one.txt")

    // Editing it again yields MM: it is listed as staged and as an unstaged change.
    write(dir, "one.txt", "one changed twice\n")
    status = await readStatus(dir)
    expect(status.staged.map((f) => [f.path, f.status])).toEqual([["one.txt", "M"]])
    expect(status.changes.find((f) => f.path === "one.txt")?.status).toBe("M")

    // Stage the modified worktree version again => no longer in changes.
    expect((await stageChanges(dir, ["one.txt"])).ok).toBe(true)
    status = await readStatus(dir)
    expect(status.staged.filter((f) => f.path === "one.txt")).toHaveLength(1)
    expect(status.changes.map((f) => f.path)).not.toContain("one.txt")

    // Unstage restores the index entry to HEAD; working tree edits remain.
    expect((await unstageChanges(dir, ["one.txt"])).ok).toBe(true)
    status = await readStatus(dir)
    expect(status.staged).toHaveLength(0)
    expect(status.changes.find((f) => f.path === "one.txt")?.status).toBe("M")

    // Stage all: deletes, rename pair and untracked.
    expect((await stageChanges(dir, [])).ok).toBe(true)
    status = await readStatus(dir)
    expect(status.untracked).toHaveLength(0)
    expect(status.changes).toHaveLength(0)
    const stagedPaths = status.staged.map((f) => [f.path, f.status])
    expect(stagedPaths).toContainEqual(["del.txt", "D"])
    expect(stagedPaths).toContainEqual(["untracked.txt", "A"])
    // Rename may be detected as R with origPath.
    const renamed = status.staged.find((f) => f.kind === "renamed")
    expect(renamed?.origPath).toBe("old.txt")
    expect(renamed?.path).toBe("new.txt")

    // Unstaging just the renamed row must touch both index entries (old and new path).
    expect(renamed).toBeDefined()
    expect((await unstageChanges(dir, unstagePaths([renamed!]))).ok).toBe(true)
    status = await readStatus(dir)
    expect(status.staged.map((f) => f.path)).not.toContain("new.txt")
    expect(status.staged.map((f) => f.path)).not.toContain("old.txt")
    expect(unstagePaths([{ path: "new.txt", origPath: "old.txt" }, { path: "new.txt", origPath: "" }])).toEqual([
      "old.txt",
      "new.txt",
    ])
    expect((await stageChanges(dir, [])).ok).toBe(true)
    status = await readStatus(dir)
    expect(status.staged.find((f) => f.kind === "renamed")?.origPath).toBe("old.txt")

    // Unstage everything.
    expect((await unstageChanges(dir, [])).ok).toBe(true)
    status = await readStatus(dir)
    expect(status.staged).toHaveLength(0)

    // Commit with stageAll stages and commits the rest.
    const result = await commitChanges(dir, "refactor: rename and cleanup\n\nbody", true)
    expect(result.ok).toBe(true)
    expect(result.subject).toBe("refactor: rename and cleanup")
    status = await readStatus(dir)
    expect(status.staged).toHaveLength(0)
    expect(status.changes).toHaveLength(0)
    expect(status.untracked).toHaveLength(0)
    expect(git(dir, "log", "-1", "--pretty=%s").trim()).toBe("refactor: rename and cleanup")
    expect(readFileSync(path.join(dir, "new.txt"), "utf8")).toBe("rename me\n")
    expect(existsSync(path.join(dir, "old.txt"))).toBe(false)
  })

  test("commit errors are returned, not thrown", async () => {
    const dir = makeRepo()
    write(dir, "x.txt", "x\n")
    await stageChanges(dir, [])
    expect(await commitChanges(dir, "   ", false)).toMatchObject({ ok: false, hash: "", subject: "" })
    expect((await unstageChanges(dir, [])).ok).toBe(true)
    // Nothing staged: git itself rejects the commit and we surface its message.
    const failed = await commitChanges(dir, "nothing staged", false)
    expect(failed.ok).toBe(false)
    expect(failed.error.length).toBeGreaterThan(0)
    expect((await readStatus(dir)).error).toBe("")
    expect((await stageChanges(dir, [])).ok).toBe(true)
    expect((await commitChanges(dir, "chore: commit it", false)).ok).toBe(true)
  })

  test("works from a subdirectory of the repository", async () => {
    const dir = makeRepo()
    write(dir, "sub/file.txt", "x\n")
    await stageChanges(dir, [])
    await commitChanges(dir, "chore: seed", false)
    write(dir, "sub/file.txt", "y\n")
    write(dir, "top.txt", "z\n")
    const status = await readStatus(path.join(dir, "sub"))
    expect(status.kind).toBe("repo")
    expect(status.root).toBe(dir)
    expect(status.changes.map((f) => f.path)).toEqual(["sub/file.txt"])
    // Staging from subdirectory still targets the repository root.
    expect((await stageChanges(path.join(dir, "sub"), ["top.txt"])).ok).toBe(true)
    const after = await readStatus(path.join(dir, "sub"))
    expect(after.staged.map((f) => f.path)).toEqual(["top.txt"])
  })
})
