import { afterAll, describe, expect, test } from "bun:test"
import { execFileSync } from "node:child_process"
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, realpathSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { compactDisplayPath, displayPath, repoFooterLabel, repoLocation, repoName, repoSummary } from "../src/api"
import { clearScanCache, commitChanges, exploreWorkspace, readStatus } from "../src/git"

const temps: string[] = []
afterAll(() => {
  clearScanCache()
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, LC_ALL: "C" } })
}

function makeTempDir(label = "explore"): string {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), `git-panel-${label}-`)))
  temps.push(dir)
  return dir
}

function initRepo(dir: string, branch = "main"): string {
  mkdirSync(dir, { recursive: true })
  git(dir, "init", "-q", "-b", branch)
  git(dir, "config", "user.name", "Test User")
  git(dir, "config", "user.email", "test@example.com")
  git(dir, "config", "commit.gpgsign", "false")
  return realpathSync(dir)
}

function makeRepo(parent: string, name: string, branch = "main"): string {
  return initRepo(path.join(parent, name), branch)
}

function write(dir: string, name: string, content: string) {
  const file = path.join(dir, name)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, content)
}

function seed(dir: string, files: Record<string, string>, message = "chore: seed") {
  for (const [name, content] of Object.entries(files)) write(dir, name, content)
  git(dir, "add", "-A")
  git(dir, "commit", "-q", "-m", message)
}

describe("exploreWorkspace", () => {
  test("scans one or two levels deep, skipping deeper repos, node_modules, .git and symlinks", async () => {
    const base = makeTempDir()
    const outside = makeTempDir("outside")
    initRepo(outside, "outside")
    seed(outside, { "x.txt": "x\n" })

    const alpha = makeRepo(base, "alpha", "main")
    seed(alpha, { "README.md": "alpha\n" })
    write(alpha, "untracked.txt", "new\n")

    const gamma = makeRepo(path.join(base, "group"), "gamma", "feature/ui")
    // depth 3: must never show up with max depth 2
    makeRepo(path.join(base, "deep", "level2"), "level3")
    // ignored default folders
    makeRepo(path.join(base, "node_modules"), "pkg")
    // symlinked folders are not followed
    symlinkSync(outside, path.join(base, "linked"))
    // plain folders and files are just skipped
    mkdirSync(path.join(base, "group", "empty"), { recursive: true })
    write(base, "notes.txt", "hello\n")

    const one = await exploreWorkspace(base, 1, { refresh: true })
    expect(one.kind).toBe("workspace")
    expect(one.directory).toBe(base)
    expect(one.depth).toBe(1)
    expect(one.error).toBe("")
    expect(one.repos.map((r) => [r.relativePath, r.depth, r.origin])).toEqual([["alpha", 1, "subfolder"]])
    expect(one.repos[0].root).toBe(alpha)
    expect(one.repos[0].status.kind).toBe("repo")
    expect(one.repos[0].status.untracked.map((f) => f.path)).toEqual(["untracked.txt"])
    // depth-1 candidates: alpha, deep, group. node_modules is ignored, linked is a symlink, notes.txt is a file.
    expect(one.scanned).toBe(3)

    const two = await exploreWorkspace(base, 2, { refresh: true })
    expect(two.depth).toBe(2)
    expect(two.repos.map((r) => [r.relativePath, r.depth, r.origin])).toEqual([
      ["alpha", 1, "subfolder"],
      ["group/gamma", 2, "subfolder"],
    ])
    expect(two.repos[1].root).toBe(gamma)
    expect(two.repos[1].status.branch).toBe("feature/ui")
    // plus level-2 candidates inside the depth-1 folders: deep/level2, group/gamma, group/empty
    expect(two.scanned).toBe(6)

    // default depth is two
    const fallback = await exploreWorkspace(base, 99, { refresh: true })
    expect(fallback.depth).toBe(2)
    expect(fallback.repos).toHaveLength(2)
  })

  test("returns an empty workspace for a plain directory", async () => {
    const base = makeTempDir()
    mkdirSync(path.join(base, "empty"))
    write(base, "readme.md", "plain\n")
    const result = await exploreWorkspace(base, 2, { refresh: true })
    expect(result).toMatchObject({ kind: "workspace", directory: base, depth: 2, repos: [], scanned: 1, error: "" })
  })

  test("rejects invalid directories with an error result instead of throwing", async () => {
    const relative = await exploreWorkspace("relative/path", 2, { refresh: true })
    expect(relative.kind).toBe("error")
    expect(relative.repos).toEqual([])
    expect(relative.error).toBe("无效的工作目录")

    const missing = path.join(tmpdir(), "git-panel-missing-dir-does-not-exist")
    const result = await exploreWorkspace(missing, 1, { refresh: true })
    expect(result.kind).toBe("error")
    expect(result.repos).toEqual([])
    expect(result.error.length).toBeGreaterThan(0)
  })

  test("keeps the enclosing repository and adds nested repositories as separate entries", async () => {
    const outer = makeTempDir()
    initRepo(outer)
    seed(outer, { "root.txt": "root\n", "plain/sub/file.txt": "sub\n" })

    const nested = makeRepo(path.join(outer, "packages"), "one", "nested-branch")
    seed(nested, { "index.txt": "one\n" })
    write(outer, "root.txt", "changed\n")

    const one = await exploreWorkspace(outer, 1, { refresh: true })
    expect(one.repos.map((r) => [r.relativePath, r.origin, r.depth])).toEqual([["." , "enclosing", 0]])
    expect(one.repos[0].root).toBe(outer)
    expect(one.repos[0].status.changes.map((f) => f.path)).toContain("root.txt")

    const two = await exploreWorkspace(outer, 2, { refresh: true })
    expect(two.repos.map((r) => [r.relativePath, r.origin, r.depth, r.status.branch])).toEqual([
      [".", "enclosing", 0, "main"],
      ["packages/one", "subfolder", 2, "nested-branch"],
    ])
    expect(two.repos[1].root).toBe(nested)

    // From a plain subfolder inside the outer repository, the enclosing repo is an ancestor.
    const sub = path.join(outer, "plain", "sub")
    const fromSub = await exploreWorkspace(sub, 2, { refresh: true })
    expect(fromSub.repos).toHaveLength(1)
    expect(fromSub.repos[0]).toMatchObject({ root: outer, origin: "enclosing", depth: 0, relativePath: "../.." })
    expect(fromSub.repos[0].status.root).toBe(outer)
  })

  test("discovers linked worktrees through their .git file and operates on them independently", async () => {
    const base = makeTempDir()
    const main = makeRepo(base, "main-repo")
    seed(main, { "a.txt": "a\n" })
    const worktree = path.join(base, "wt")
    git(main, "worktree", "add", "-q", "-b", "wt-branch", worktree)

    const found = await exploreWorkspace(base, 1, { refresh: true })
    expect(found.repos.map((r) => [r.relativePath, r.status.branch, r.status.kind])).toEqual([
      ["main-repo", "main", "repo"],
      ["wt", "wt-branch", "repo"],
    ])

    // A change inside the nested worktree is shown on it only, and committing targets the worktree root.
    write(worktree, "wt.txt", "worktree\n")
    const dirty = await exploreWorkspace(base, 1, { refresh: true })
    const wtEntry = dirty.repos.find((r) => r.relativePath === "wt")!
    const mainEntry = dirty.repos.find((r) => r.relativePath === "main-repo")!
    expect(wtEntry.status.untracked.map((f) => f.path)).toEqual(["wt.txt"])
    expect(repoSummary(wtEntry.status)).toBe("1 项更改")
    expect(repoSummary(mainEntry.status)).toBe("干净")
    expect(mainEntry.status.untracked).toHaveLength(0)

    const committed = await commitChanges(wtEntry.root, "feat: worktree change", true)
    expect(committed.ok).toBe(true)
    const after = await exploreWorkspace(base, 1, { refresh: true })
    expect(repoSummary(after.repos.find((r) => r.relativePath === "wt")!.status)).toBe("干净")
    expect(repoSummary(after.repos.find((r) => r.relativePath === "main-repo")!.status)).toBe("干净")
    // The main repository never tracked the worktree file.
    expect((await readStatus(main)).untracked).toHaveLength(0)
  })

  test("reuses cached folder scans briefly, keyed by directory and depth; refresh bypasses the cache", async () => {
    const base = makeTempDir()
    mkdirSync(path.join(base, "empty"))
    clearScanCache()

    expect((await exploreWorkspace(base, 2, { refresh: false })).repos).toHaveLength(0)

    const first = makeRepo(base, "first")
    seed(first, { "a.txt": "a\n" })
    const second = makeRepo(path.join(base, "group"), "second")
    seed(second, { "b.txt": "b\n" })

    // Cached scan for this directory and depth does not see the new repositories yet.
    expect((await exploreWorkspace(base, 2, { refresh: false })).repos).toHaveLength(0)

    // A forced refresh finds them.
    const forced = await exploreWorkspace(base, 2, { refresh: true })
    expect(forced.repos.map((r) => r.relativePath)).toEqual(["first", "group/second"])

    // Another depth has its own cache entry and scans immediately.
    const third = makeRepo(base, "third")
    seed(third, { "c.txt": "c\n" })
    const shallow = await exploreWorkspace(base, 1, { refresh: false })
    expect(shallow.repos.map((r) => r.relativePath)).toEqual(["first", "third"])

    // The depth-2 entry is still the old listing, until forced.
    expect((await exploreWorkspace(base, 2, { refresh: false })).repos.map((r) => r.relativePath)).toEqual([
      "first",
      "group/second",
    ])
    expect((await exploreWorkspace(base, 2, { refresh: true })).repos.map((r) => r.relativePath)).toEqual([
      "first",
      "group/second",
      "third",
    ])
  })
})

describe("repository display helpers", () => {
  test("names, locations and summaries", () => {
    expect(repoName("/Users/dev/projects/frontend")).toBe("frontend")
    expect(repoName("/Users/dev/projects/frontend/")).toBe("frontend")
    expect(repoLocation({ relativePath: ".", origin: "enclosing" })).toBe("当前目录")
    expect(repoLocation({ relativePath: "apps", origin: "subfolder" })).toBe("./apps")
    expect(repoLocation({ relativePath: "apps/web", origin: "subfolder" })).toBe("apps/web")
    expect(repoFooterLabel({ root: "/Users/dev/apps", relativePath: "apps", origin: "subfolder" })).toBe("apps")
    expect(repoFooterLabel({ root: "/Users/dev/apps/web", relativePath: "apps/web", origin: "subfolder" })).toBe(
      "web · apps/web",
    )
    expect(repoFooterLabel({ root: "/Users/dev", relativePath: ".", origin: "enclosing" })).toBe("dev · 当前目录")
    expect(repoLocation({ relativePath: "../..", origin: "enclosing" })).toBe("上级目录（../..）")
    expect(repoSummary({ ...emptyStatusForTest(), kind: "error" })).toBe("读取失败")
    expect(repoSummary({ ...emptyStatusForTest(), kind: "repo", untracked: [] })).toBe("干净")
  })
})

describe("file display helpers", () => {
  test("compact rename labels keep cross-directory targets unambiguous", () => {
    expect(compactDisplayPath({ path: "lib/new-name.txt", origPath: "lib/old-name.txt" })).toBe(
      "lib/old-name.txt → new-name.txt",
    )
    expect(compactDisplayPath({ path: "docs/guide.md", origPath: "README.md" })).toBe("README.md → docs/guide.md")
    expect(compactDisplayPath({ path: "src/", origPath: "src/" })).toBe("src/ → src/")
    expect(compactDisplayPath({ path: "notes.txt" })).toBe("notes.txt")
    expect(displayPath({ path: "docs/guide.md", origPath: "README.md" })).toBe("README.md → docs/guide.md")
  })
})

function emptyStatusForTest() {
  return {
    kind: "repo" as const,
    root: "/tmp/x",
    branch: "main",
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
    error: "",
  }
}
