import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const logic = require("../gui/logic.js")

function diffLine(kind: string, oldNumber: number, newNumber: number, text: string, noNewline = false) {
  return { kind, oldNumber, newNumber, text, noNewline }
}

function fileDiff(overrides: Record<string, unknown> = {}) {
  return {
    status: "ok",
    directory: "/repo",
    path: "src/a.txt",
    origPath: "",
    section: "changes",
    oldLabel: "暂存区",
    newLabel: "工作区",
    oldPath: "src/a.txt",
    newPath: "src/a.txt",
    additions: 1,
    deletions: 1,
    error: "",
    message: "",
    hunks: [
      {
        oldStart: 1,
        oldLines: 2,
        newStart: 1,
        newLines: 2,
        lines: [
          diffLine("context", 1, 1, "keep"),
          diffLine("del", 2, 0, "old"),
          diffLine("add", 0, 2, "new"),
        ],
      },
    ],
    ...overrides,
  }
}

describe("gui logic: text and error helpers", () => {
  test("errorText reads strings and error-like objects", () => {
    expect(logic.errorText("  出错了 ")).toBe("出错了")
    expect(logic.errorText("")).toBe("Git 操作失败")
    expect(logic.errorText(new Error("boom"))).toBe("boom")
    expect(logic.errorText({ message: "消息", error: "错误" })).toBe("消息")
    expect(logic.errorText({ reason: "原因" })).toBe("原因")
    expect(logic.errorText({ detail: "细节" })).toBe("细节")
    expect(logic.errorText(null)).toBe("Git 操作失败")
  })

  test("formatErrorDetail extracts server messages and ignores blanks", () => {
    expect(logic.formatErrorDetail(null)).toBe("")
    expect(logic.formatErrorDetail("  纯文本 ")).toBe("纯文本")
    expect(logic.formatErrorDetail({ message: "  服务端消息 " })).toBe("服务端消息")
    expect(logic.formatErrorDetail({ error: "失败" })).toBe("失败")
    expect(logic.formatErrorDetail({ reason: "原因" })).toBe("原因")
    expect(logic.formatErrorDetail({ detail: "细节" })).toBe("细节")
    expect(logic.formatErrorDetail({ message: "  " })).toBe("")
    expect(logic.formatErrorDetail(42)).toBe("")
  })

  test("asArray only accepts arrays", () => {
    expect(logic.asArray([1, 2])).toEqual([1, 2])
    expect(logic.asArray(null)).toEqual([])
    expect(logic.asArray({ length: 1 })).toEqual([])
  })

  test("constants match the server contract", () => {
    expect(logic.DIFF_PREFIX).toBe("diff:")
    expect(logic.MAX_SCAN_DEPTH).toBe(2)
    expect(logic.POLL_INTERVAL_SECONDS).toBe(2)
  })
})

describe("gui logic: paths and repository labels", () => {
  test("basename and dirname handle nested and trailing-slash paths", () => {
    expect(logic.basename("src/main.txt")).toBe("main.txt")
    expect(logic.basename("README.md")).toBe("README.md")
    expect(logic.basename("newdir/")).toBe("newdir/")
    expect(logic.basename("a/b/")).toBe("b/")
    expect(logic.basename("/a/b")).toBe("b")
    expect(logic.dirname("src/main.txt")).toBe("src")
    expect(logic.dirname("main.txt")).toBe("")
    expect(logic.dirname("a/b/")).toBe("a")
  })

  test("displayPath and compactDisplayPath show renames", () => {
    expect(logic.displayPath({ path: "a.txt" })).toBe("a.txt")
    expect(logic.displayPath({ path: "b.txt", origPath: "a.txt" })).toBe("a.txt → b.txt")
    expect(logic.compactDisplayPath({ path: "b.txt", origPath: "a.txt" })).toBe("a.txt → b.txt")
    expect(logic.compactDisplayPath({ path: "dir/b.txt", origPath: "old/a.txt" })).toBe("old/a.txt → dir/b.txt")
    expect(logic.compactDisplayPath(null)).toBe("")
  })

  test("repoName and repoLocation describe single and nested repositories", () => {
    expect(logic.repoName("/work/apps/alpha/")).toBe("alpha")
    expect(logic.repoName("/work/apps/alpha")).toBe("alpha")
    expect(logic.repoLocation({ relativePath: ".", origin: "here" })).toBe("当前目录")
    expect(logic.repoLocation({ relativePath: "apps/alpha", origin: "nested" })).toBe("apps/alpha")
    expect(logic.repoLocation({ relativePath: "alpha", origin: "nested" })).toBe("./alpha")
    expect(logic.repoLocation({ relativePath: "..", origin: "enclosing" })).toBe("上级目录（..）")
    expect(logic.repoFooterLabel({ root: "/w/alpha", relativePath: ".", origin: "here" })).toBe("alpha · 当前目录")
    expect(logic.repoFooterLabel({ root: "/w/apps/alpha", relativePath: "apps/alpha", origin: "nested" })).toBe(
      "alpha · apps/alpha"
    )
    expect(logic.repoFooterLabel({ root: "/w/apps/alpha", relativePath: "alpha", origin: "nested" })).toBe("alpha")
  })

  test("absolutePath joins repository-relative paths", () => {
    expect(logic.absolutePath("/repo", "src/main.txt")).toBe("/repo/src/main.txt")
    expect(logic.absolutePath("/repo/", "src/main.txt")).toBe("/repo/src/main.txt")
    expect(logic.absolutePath("/repo", "newdir/")).toBe("/repo/newdir")
  })

  test("isHtmlPath recognizes HTML extensions case-insensitively", () => {
    expect(logic.isHtmlPath("/tmp/report.html")).toBe(true)
    expect(logic.isHtmlPath("INDEX.HTM")).toBe(true)
    expect(logic.isHtmlPath("page.xhtml")).toBe(true)
    expect(logic.isHtmlPath("main.txt")).toBe(false)
    expect(logic.isHtmlPath(null)).toBe(false)
  })

  test("pathWithin respects directory boundaries", () => {
    expect(logic.pathWithin("/work/apps/alpha", "/work/apps/alpha")).toBe(true)
    expect(logic.pathWithin("/work/apps/alpha/", "/work/apps/alpha/src/main.txt")).toBe(true)
    expect(logic.pathWithin("/work/apps/alpha", "/work/apps/alphabet")).toBe(false)
    expect(logic.pathWithin("C:\\work\\alpha", "C:/work/alpha/src/a.txt")).toBe(true)
    expect(logic.pathWithin("", "/work/alpha")).toBe(false)
  })

  test("repoCoversSession only enables Review for the repository of the routed session", () => {
    const root = "/work/apps/alpha"
    expect(logic.repoCoversSession(root, null)).toBe(false)
    expect(logic.repoCoversSession(root, { directory: "/work/apps/alpha/src" })).toBe(true)
    expect(logic.repoCoversSession(root, { directory: "/work/apps/alpha" })).toBe(true)
    expect(logic.repoCoversSession(root, { directory: "/work" })).toBe(false)
    expect(logic.repoCoversSession(root, { directory: "/work/apps/beta" })).toBe(false)
    expect(logic.repoCoversSession(root, { directory: "/work/apps/alpha", pending: true })).toBe(false)
    expect(logic.repoCoversSession(root, { directory: "" })).toBe(true)
  })
})

describe("gui logic: git status helpers", () => {
  const status = {
    kind: "repo",
    branch: "main",
    staged: [
      { path: "src/main.txt", status: "M", kind: "changed" },
      { path: "README-new.md", origPath: "README.md", status: "R", kind: "changed" },
    ],
    changes: [{ path: "src/main.txt", status: "M", kind: "changed" }],
    untracked: [{ path: "new.txt", status: "?", kind: "untracked" }],
    conflicts: [{ path: "conflict.txt", status: "!", kind: "unmerged" }],
  }

  test("sectionsOf always returns the four sections in display order", () => {
    const sections = logic.sectionsOf(status)
    expect(sections.map((section: any) => section.key)).toEqual(["conflicts", "staged", "changes", "untracked"])
    expect(sections.map((section: any) => section.title)).toEqual(["合并冲突", "暂存的更改", "更改", "未跟踪的文件"])
    expect(sections.map((section: any) => section.files.length)).toEqual([1, 2, 1, 1])
    expect(logic.sectionsOf(null).every((section: any) => section.files.length === 0)).toBe(true)
    expect(logic.sectionTitle("staged")).toBe("暂存的更改")
    expect(logic.sectionTitle("untracked")).toBe("未跟踪的文件")
    expect(logic.sectionTitle("changes")).toBe("更改")
    expect(logic.sectionTitle("conflicts")).toBe("合并冲突")
    expect(logic.sectionTitle("other")).toBe("other")
  })

  test("totalChanges counts a file once when it is staged and modified again", () => {
    // staged: src/main.txt, README-new.md; remaining: new.txt, conflict.txt (src/main.txt is not counted twice)
    expect(logic.totalChanges(status)).toBe(4)
    expect(logic.totalChanges(null)).toBe(0)
    expect(logic.totalChanges({ staged: [], changes: [], untracked: [], conflicts: [] })).toBe(0)
    expect(logic.totalChanges({ staged: [{ path: "a" }], changes: [{ path: "a" }] })).toBe(1)
  })

  test("repoSummary and commitHint describe clean, dirty and staged repositories", () => {
    expect(logic.repoSummary(status)).toBe("4 项更改")
    expect(logic.repoSummary({ kind: "repo", staged: [], changes: [], untracked: [] })).toBe("干净")
    expect(logic.repoSummary({ kind: "error", error: "x" })).toBe("读取失败")
    expect(logic.repoSummary(null)).toBe("读取失败")
    expect(logic.commitHint(status)).toBe("2 个文件已暂存 · Ctrl/⌘ + Enter 提交")
    expect(logic.commitHint({ staged: [], changes: [{ path: "a" }] })).toBe("尚未暂存文件，提交时将询问是否全部暂存")
    expect(logic.commitHint({ staged: [], changes: [] })).toBe("没有可提交的更改")
    expect(logic.commitHint(null)).toBe("没有可提交的更改")
  })

  test("branch and operation labels are localized", () => {
    expect(logic.branchLabel({ branch: "main" })).toBe("main")
    expect(logic.branchLabel({ branch: "main", detached: true })).toBe("分离的 HEAD")
    expect(logic.branchLabel(null)).toBe("HEAD")
    expect(logic.branchLabel({ branch: "" })).toBe("HEAD")
    expect(logic.operationLabel("rebase")).toBe("变基中")
    expect(logic.operationLabel("merge")).toBe("合并中")
    expect(logic.operationLabel("cherry-pick")).toBe("拣选中")
    expect(logic.operationLabel("revert")).toBe("回退中")
    expect(logic.operationLabel("bisect")).toBe("二分查找中")
    expect(logic.operationLabel("custom")).toBe("custom")
  })

  test("status helpers cover every file kind", () => {
    expect(logic.statusLetter({ kind: "untracked", status: "?" })).toBe("U")
    expect(logic.statusLetter({ kind: "unmerged", status: "U" })).toBe("!")
    expect(logic.statusLetter({ kind: "changed", status: "M" })).toBe("M")
    expect(logic.statusLetter({ kind: "changed", status: "." })).toBe("?")
    expect(logic.statusLetter(null)).toBe("?")
    expect(logic.statusLabel({ kind: "changed", status: "M" })).toBe("修改")
    expect(logic.statusLabel({ kind: "untracked", status: "?" })).toBe("未跟踪")
    expect(logic.statusLabel({ kind: "unmerged", status: "!" })).toBe("合并冲突")
    expect(logic.statusLabel({ kind: "changed", status: "A" })).toBe("新增")
    expect(logic.statusLabel({ kind: "changed", status: "D" })).toBe("删除")
    expect(logic.statusLabel({ kind: "changed", status: "R" })).toBe("重命名")
    expect(logic.statusLabel({ kind: "changed", status: "C" })).toBe("复制")
    expect(logic.statusLabel({ kind: "changed", status: "T" })).toBe("类型变更")
    expect(logic.statusLabel(null)).toBe("已更改")
    expect(logic.statusTone("U")).toBe("success")
    expect(logic.statusTone("M")).toBe("warning")
    expect(logic.statusTone("D")).toBe("danger")
    expect(logic.statusTone("R")).toBe("info")
    expect(logic.statusTone("X")).toBe("muted")
  })

  test("unstagePaths includes rename sources without duplicates", () => {
    expect(logic.unstagePaths([{ path: "README-new.md", origPath: "README.md" }, { path: "README-new.md" }])).toEqual([
      "README.md",
      "README-new.md",
    ])
    expect(logic.unstagePaths(null)).toEqual([])
    expect(logic.rowKey("staged", { path: "a.txt" })).toBe("staged:a.txt")
  })

  test("defaultRoot prefers an enclosing repository, then the first one", () => {
    expect(logic.defaultRoot({ repos: [{ root: "/w/a" }, { root: "/w", origin: "enclosing" }] })).toBe("/w")
    expect(logic.defaultRoot({ repos: [{ root: "/w/a" }, { root: "/w/b" }] })).toBe("/w/a")
    expect(logic.defaultRoot({ repos: [] })).toBe("")
    expect(logic.defaultRoot(null)).toBe("")
  })
})

describe("gui logic: diff tab identifiers", () => {
  test("encodeDiffTab and decodeDiffTab round-trip special characters", () => {
    const request = {
      root: "/Users/测试/默认项目/apps/alpha",
      section: "staged",
      file: { path: "src/中文|名称%.txt", origPath: "old/来源.txt" },
    }
    const id = logic.encodeDiffTab(request)
    expect(id.startsWith("diff:")).toBe(true)
    expect(id.split("|").length).toBe(4)
    expect(id).toContain("%7C")
    expect(logic.decodeDiffTab(id)).toEqual({
      root: request.root,
      section: "staged",
      path: "src/中文|名称%.txt",
      origPath: "old/来源.txt",
    })
  })

  test("encodeDiffTab keeps origPath only for staged diffs", () => {
    const worktree = logic.encodeDiffTab({
      root: "/repo",
      section: "changes",
      file: { path: "src/a.txt", origPath: "src/old.txt" },
    })
    expect(logic.decodeDiffTab(worktree)).toEqual({
      root: "/repo",
      section: "changes",
      path: "src/a.txt",
      origPath: "",
    })
    expect(logic.decodeDiffTab(logic.encodeDiffTab({ root: "/repo", section: "untracked", file: { path: "new.txt" } })))
      .toEqual({ root: "/repo", section: "untracked", path: "new.txt", origPath: "" })
  })

  test("decodeDiffTab rejects malformed identifiers", () => {
    expect(logic.decodeDiffTab(null)).toBeNull()
    expect(logic.decodeDiffTab("other:/repo|staged|a.txt|")).toBeNull()
    expect(logic.decodeDiffTab("diff:/repo|staged|a.txt")).toBeNull()
    expect(logic.decodeDiffTab("diff:/repo|bogus|a.txt|")).toBeNull()
    expect(logic.decodeDiffTab("diff:|staged|a.txt|")).toBeNull()
    expect(logic.decodeDiffTab("diff:/repo|staged||")).toBeNull()
    expect(logic.decodeDiffTab("diff:%E0%A4%A|staged|a.txt|")).toBeNull()
  })
})

describe("gui logic: diff model helpers", () => {
  test("sameDiff detects identical, changed and missing diffs", () => {
    const base = fileDiff()
    expect(logic.sameDiff(base, JSON.parse(JSON.stringify(base)))).toBe(true)
    expect(logic.sameDiff(null, base)).toBe(false)
    expect(logic.sameDiff(base, null)).toBe(false)
    expect(logic.sameDiff(base, { ...base, additions: 2 })).toBe(false)
    expect(logic.sameDiff(base, { ...base, message: "已移除" })).toBe(false)
    expect(logic.sameDiff(base, { ...base, hunks: [] })).toBe(false)
    const changed = JSON.parse(JSON.stringify(base))
    changed.hunks[0].lines[2].text = "newer"
    expect(logic.sameDiff(base, changed)).toBe(false)
    const renumbered = JSON.parse(JSON.stringify(base))
    renumbered.hunks[0].lines[0].newNumber = 9
    expect(logic.sameDiff(base, renumbered)).toBe(false)
    const noNewline = JSON.parse(JSON.stringify(base))
    noNewline.hunks[0].lines[1].noNewline = true
    expect(logic.sameDiff(base, noNewline)).toBe(false)
    expect(logic.sameDiff(base, { ...base, status: "missing" })).toBe(false)
  })

  test("canOpenDiff rejects folders, missing files and deleted worktree files", () => {
    const target = { root: "/repo", section: "changes", path: "src/a.txt", origPath: "" }
    expect(logic.canOpenDiff(null, fileDiff())).toBe(false)
    expect(logic.canOpenDiff({ ...target, path: "newdir/" }, fileDiff())).toBe(false)
    expect(logic.canOpenDiff(target, null)).toBe(true)
    expect(logic.canOpenDiff(target, fileDiff({ status: "missing" }))).toBe(false)
    expect(logic.canOpenDiff(target, fileDiff({ status: "folder" }))).toBe(false)
    expect(logic.canOpenDiff(target, fileDiff({ status: "ok", newPath: "" }))).toBe(false)
    expect(logic.canOpenDiff(target, fileDiff({ status: "ok", newPath: "src/a.txt" }))).toBe(true)
    expect(logic.canOpenDiff(target, fileDiff({ status: "binary", newPath: "src/a.txt" }))).toBe(true)
    expect(logic.canOpenDiff(target, fileDiff({ status: "too-large", newPath: "src/a.txt" }))).toBe(true)
    expect(logic.canOpenDiff(target, fileDiff({ status: "error", newPath: "" }))).toBe(true)
  })

  test("hunkHeader formats unified diff ranges", () => {
    expect(logic.hunkHeader({ oldStart: 1, oldLines: 2, newStart: 1, newLines: 2 })).toBe("@@ -1,2 +1,2 @@")
    expect(logic.hunkHeader({ oldStart: 0, oldLines: 0, newStart: 1, newLines: 3 })).toBe("@@ -0,0 +1,3 @@")
  })

  test("patchFromFileDiff builds a unified patch the native diff parser accepts", () => {
    expect(
      logic.patchFromFileDiff(fileDiff())
    ).toBe("--- a/src/a.txt\n+++ b/src/a.txt\n@@ -1,2 +1,2 @@\n keep\n-old\n+new\n")
  })

  test("patchFromFileDiff uses /dev/null for added and deleted files", () => {
    expect(
      logic.patchFromFileDiff(fileDiff({ oldPath: "", newPath: "temp-new.txt" }))
    ).toBe("--- /dev/null\n+++ b/temp-new.txt\n@@ -1,2 +1,2 @@\n keep\n-old\n+new\n")
    expect(
      logic.patchFromFileDiff(fileDiff({ oldPath: "gone.txt", newPath: "" }))
    ).toBe("--- a/gone.txt\n+++ /dev/null\n@@ -1,2 +1,2 @@\n keep\n-old\n+new\n")
  })

  test("patchFromFileDiff marks missing trailing newlines", () => {
    const diff = fileDiff({
      hunks: [
        {
          oldStart: 1,
          oldLines: 1,
          newStart: 1,
          newLines: 1,
          lines: [diffLine("context", 1, 1, "last line", true)],
        },
      ],
    })
    expect(logic.patchFromFileDiff(diff)).toBe(
      "--- a/src/a.txt\n+++ b/src/a.txt\n@@ -1,1 +1,1 @@\n last line\n\\ No newline at end of file\n"
    )
  })

  test("patchFromFileDiff returns an empty patch for non-text states", () => {
    expect(logic.patchFromFileDiff(null)).toBe("")
    expect(logic.patchFromFileDiff(fileDiff({ status: "binary" }))).toBe("")
    expect(logic.patchFromFileDiff(fileDiff({ status: "missing", hunks: [] }))).toBe("")
    expect(logic.patchFromFileDiff(fileDiff({ hunks: [] }))).toBe("")
  })

  test("patchFromFileDiff throws on malformed hunks and lines", () => {
    expect(() => logic.patchFromFileDiff(fileDiff({ hunks: [null] }))).toThrow("差异数据缺少 hunk")
    expect(() => logic.patchFromFileDiff(fileDiff({ hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: [null] }] }))).toThrow(
      "差异数据缺少行内容"
    )
    expect(() =>
      logic.patchFromFileDiff(
        fileDiff({
          hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: [diffLine("weird", 1, 1, "x")] }],
        })
      )
    ).toThrow("未知的差异行类型")
  })

  test("plainDiffFromFileDiff mirrors the patch format for valid diffs", () => {
    const diff = fileDiff()
    expect(logic.plainDiffFromFileDiff(diff)).toBe(logic.patchFromFileDiff(diff))
    expect(
      logic.plainDiffFromFileDiff(fileDiff({ oldPath: "", newPath: "new.txt" }))
    ).toBe(logic.patchFromFileDiff(fileDiff({ oldPath: "", newPath: "new.txt" })))
    expect(logic.plainDiffFromFileDiff(fileDiff({ status: "binary" }))).toBe("")
    expect(logic.plainDiffFromFileDiff(fileDiff({ hunks: [] }))).toBe("")
    expect(logic.plainDiffFromFileDiff(null)).toBe("")
  })

  test("plainDiffFromFileDiff degrades gracefully instead of throwing", () => {
    const diff = fileDiff({
      hunks: [
        null,
        {
          oldStart: 3,
          oldLines: 1,
          newStart: 3,
          newLines: 1,
          lines: [null, diffLine("weird", 1, 1, "mystery", true)],
        },
      ],
    })
    expect(logic.plainDiffFromFileDiff(diff)).toBe(
      "--- a/src/a.txt\n+++ b/src/a.txt\n@@ -3,1 +3,1 @@\n?mystery\n\\ No newline at end of file\n"
    )
    const sparse = fileDiff({ hunks: [{ lines: [] }] })
    expect(logic.plainDiffFromFileDiff(sparse)).toBe("--- a/src/a.txt\n+++ b/src/a.txt\n@@ -0,0 +0,0 @@\n")
  })

  test("normalizeDiffMode only accepts split and unified", () => {
    expect(logic.normalizeDiffMode("unified", "split")).toBe("unified")
    expect(logic.normalizeDiffMode("split", "unified")).toBe("split")
    expect(logic.normalizeDiffMode("bogus", "split")).toBe("split")
    expect(logic.normalizeDiffMode(undefined, "unified")).toBe("unified")
    expect(logic.normalizeDiffMode(null, undefined)).toBe("unified")
  })
})
