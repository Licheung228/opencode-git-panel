"use strict";

// Pure helpers shared by the Psychoscript window half and the unit tests. Nothing in this file
// touches host services, so it can be loaded by both Psychoscript and Bun/Node.

const DIFF_PREFIX = "diff:";
const MAX_SCAN_DEPTH = 2;
const POLL_INTERVAL_SECONDS = 2;

const STATUS_LABELS = {
  A: "新增",
  M: "修改",
  D: "删除",
  R: "重命名",
  C: "复制",
  T: "类型变更",
  U: "未跟踪",
  "!": "合并冲突",
  "?": "未跟踪",
};

const OPERATION_LABELS = {
  merge: "合并中",
  rebase: "变基中",
  "cherry-pick": "拣选中",
  revert: "回退中",
  bisect: "二分查找中",
};

function errorText(error) {
  if (typeof error === "string") return error.trim() || "Git 操作失败";
  if (error && typeof error === "object") {
    for (const key of ["message", "error", "reason", "detail"]) {
      const value = error[key];
      if (typeof value === "string" && value.trim()) return value;
    }
  }
  return "Git 操作失败";
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function sectionsOf(status) {
  const source = status || {};
  return [
    { key: "conflicts", title: "合并冲突", files: asArray(source.conflicts) },
    { key: "staged", title: "暂存的更改", files: asArray(source.staged) },
    { key: "changes", title: "更改", files: asArray(source.changes) },
    { key: "untracked", title: "未跟踪的文件", files: asArray(source.untracked) },
  ];
}

function sectionTitle(key) {
  switch (key) {
    case "conflicts":
      return "合并冲突";
    case "staged":
      return "暂存的更改";
    case "changes":
      return "更改";
    case "untracked":
      return "未跟踪的文件";
    default:
      return String(key || "");
  }
}

function basename(filePath) {
  const value = String(filePath == null ? "" : filePath);
  const clean = value.endsWith("/") ? value.slice(0, -1) : value;
  const index = clean.lastIndexOf("/");
  return index === -1 ? value : clean.slice(index + 1) + (value.endsWith("/") ? "/" : "");
}

function dirname(filePath) {
  const value = String(filePath == null ? "" : filePath);
  const clean = value.endsWith("/") ? value.slice(0, -1) : value;
  const index = clean.lastIndexOf("/");
  return index === -1 ? "" : clean.slice(0, index);
}

function displayPath(file) {
  return file && file.origPath ? `${file.origPath} → ${file.path}` : file ? file.path : "";
}

function compactDisplayPath(file) {
  if (!file || !file.origPath) return file ? file.path : "";
  const target = dirname(file.path) === dirname(file.origPath) ? basename(file.path) : file.path;
  return `${file.origPath} → ${target}`;
}

function operationLabel(operation) {
  return OPERATION_LABELS[operation] || String(operation || "");
}

function branchLabel(status) {
  if (!status) return "HEAD";
  if (status.detached) return "分离的 HEAD";
  return status.branch || "HEAD";
}

function repoName(root) {
  const value = String(root == null ? "" : root);
  return basename(value.replace(/\/+$/, "") || value) || value;
}

function repoLocation(repo) {
  if (!repo || !repo.relativePath || repo.relativePath === ".") return "当前目录";
  if (repo.origin === "enclosing") return `上级目录（${repo.relativePath}）`;
  return repo.relativePath.includes("/") ? repo.relativePath : `./${repo.relativePath}`;
}

function repoFooterLabel(repo) {
  const name = repoName(repo.root);
  const location = repoLocation(repo);
  return location === `./${name}` ? name : `${name} · ${location}`;
}

function totalChanges(status) {
  if (!status) return 0;
  const staged = new Set(asArray(status.staged).map((file) => file.path));
  const rest = new Set();
  for (const file of asArray(status.changes)) rest.add(file.path);
  for (const file of asArray(status.untracked)) rest.add(file.path);
  for (const file of asArray(status.conflicts)) rest.add(file.path);
  for (const path of staged) rest.delete(path);
  return staged.size + rest.size;
}

function repoSummary(status) {
  if (!status || status.kind !== "repo") return "读取失败";
  const count = totalChanges(status);
  return count === 0 ? "干净" : `${count} 项更改`;
}

function statusTone(status) {
  switch (status) {
    case "A":
    case "U":
    case "?":
      return "success";
    case "M":
    case "T":
      return "warning";
    case "D":
    case "!":
      return "danger";
    case "R":
    case "C":
      return "info";
    default:
      return "muted";
  }
}

function statusLetter(file) {
  if (!file) return "?";
  if (file.kind === "untracked") return "U";
  if (file.kind === "unmerged") return "!";
  return file.status === "." ? "?" : file.status || "?";
}

function statusLabel(file) {
  if (!file) return "已更改";
  if (file.kind === "unmerged") return "合并冲突";
  return STATUS_LABELS[statusLetter(file)] || "已更改";
}

function unstagePaths(files) {
  const paths = new Set();
  for (const file of asArray(files)) {
    if (file.origPath) paths.add(file.origPath);
    paths.add(file.path);
  }
  return Array.from(paths);
}

function rowKey(section, file) {
  return `${section}:${file.path}`;
}

function commitHint(repo) {
  if (totalChanges(repo) === 0) return "没有可提交的更改";
  if (asArray(repo && repo.staged).length > 0) {
    return `${repo.staged.length} 个文件已暂存 · Ctrl/⌘ + Enter 提交`;
  }
  return "尚未暂存文件，提交时将询问是否全部暂存";
}

function defaultRoot(result) {
  const repos = asArray(result && result.repos);
  if (repos.length === 0) return "";
  for (const repo of repos) {
    if (repo.origin === "enclosing") return repo.root;
  }
  return repos[0].root;
}

function encodeDiffTab(request) {
  const file = request && request.file ? request.file : {};
  const root = request && request.root ? request.root : "";
  const section = request && request.section ? request.section : "";
  // Only a staged diff has a meaningful source path: worktree sections always compare the path with itself.
  const origPath = section === "staged" ? file.origPath || "" : "";
  const payload = [root, section, file.path || "", origPath]
    .map((part) => encodeURIComponent(String(part == null ? "" : part)))
    .join("|");
  return `${DIFF_PREFIX}${payload}`;
}

function decodeDiffTab(id) {
  if (typeof id !== "string" || !id.startsWith(DIFF_PREFIX)) return null;
  const parts = id.slice(DIFF_PREFIX.length).split("|");
  if (parts.length !== 4) return null;
  try {
    const root = decodeURIComponent(parts[0]);
    const section = decodeURIComponent(parts[1]);
    const filePath = decodeURIComponent(parts[2]);
    const origPath = decodeURIComponent(parts[3]);
    if (!root || !filePath) return null;
    if (section !== "staged" && section !== "changes" && section !== "untracked" && section !== "conflicts") {
      return null;
    }
    return { root, section, path: filePath, origPath };
  } catch (cause) {
    return null;
  }
}

/** Absolute path of a repository-relative POSIX path; a trailing slash is dropped. */
function absolutePath(root, repoPath) {
  const base = String(root == null ? "" : root);
  const clean = String(repoPath == null ? "" : repoPath).replace(/\/+$/, "");
  return base.endsWith("/") ? `${base}${clean}` : `${base}/${clean}`;
}

function isHtmlPath(filePath) {
  return /\.(html?|xhtml)$/i.test(String(filePath == null ? "" : filePath));
}

function pathWithin(root, target) {
  const cleanRoot = String(root == null ? "" : root).replace(/\\/g, "/").replace(/\/+$/, "");
  const cleanTarget = String(target == null ? "" : target).replace(/\\/g, "/");
  if (!cleanRoot) return false;
  return cleanTarget === cleanRoot || cleanTarget.startsWith(`${cleanRoot}/`);
}

/** Whether the session's repository (and therefore native Review) is the repository the file belongs to. */
function repoCoversSession(root, session) {
  if (!session) return false;
  const directory = session.directory;
  if (session.pending) return false;
  if (typeof directory !== "string" || !directory) return true;
  return pathWithin(root, directory);
}

function sameDiff(previous, next) {
  if (!previous || !next) return false;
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
    asArray(previous.hunks).length !== asArray(next.hunks).length
  ) {
    return false;
  }
  const previousHunks = asArray(previous.hunks);
  const nextHunks = asArray(next.hunks);
  for (let h = 0; h < previousHunks.length; h++) {
    const a = previousHunks[h];
    const b = nextHunks[h];
    const aLines = asArray(a && a.lines);
    const bLines = asArray(b && b.lines);
    if (
      !a ||
      !b ||
      a.oldStart !== b.oldStart ||
      a.oldLines !== b.oldLines ||
      a.newStart !== b.newStart ||
      a.newLines !== b.newLines ||
      aLines.length !== bLines.length
    ) {
      return false;
    }
    for (let i = 0; i < aLines.length; i++) {
      const x = aLines[i];
      const y = bLines[i];
      if (
        !x ||
        !y ||
        x.kind !== y.kind ||
        x.oldNumber !== y.oldNumber ||
        x.newNumber !== y.newNumber ||
        x.text !== y.text ||
        x.noNewline !== y.noNewline
      ) {
        return false;
      }
    }
  }
  return true;
}

/** Whether the "用 OpenCode 打开" action can target the file the diff describes. */
function canOpenDiff(target, diff) {
  if (!target || !target.path || String(target.path).endsWith("/")) return false;
  if (!diff) return true;
  if (diff.status === "folder" || diff.status === "missing") return false;
  if (diff.status === "ok" || diff.status === "binary" || diff.status === "too-large") {
    return diff.newPath !== "";
  }
  return true;
}

function hunkHeader(hunk) {
  return `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`;
}

/**
 * Rebuilds a unified diff patch from the server's FileDiff so the host's native `Diff.FromPatch`
 * can parse and render it. Returns "" when there is no textual hunk to show.
 */
function patchFromFileDiff(diff) {
  if (!diff || diff.status !== "ok") return "";
  const hunks = asArray(diff.hunks);
  if (hunks.length === 0) return "";
  const oldName = diff.oldPath ? `a/${diff.oldPath}` : "/dev/null";
  const newName = diff.newPath ? `b/${diff.newPath}` : "/dev/null";
  const out = [`--- ${oldName}`, `+++ ${newName}`];
  for (const hunk of hunks) {
    if (!hunk) throw new Error("差异数据缺少 hunk");
    out.push(hunkHeader(hunk));
    for (const line of asArray(hunk.lines)) {
      if (!line) throw new Error("差异数据缺少行内容");
      let sign;
      if (line.kind === "add") sign = "+";
      else if (line.kind === "del") sign = "-";
      else if (line.kind === "context") sign = " ";
      else throw new Error(`未知的差异行类型：${String(line.kind)}`);
      out.push(sign + String(line.text == null ? "" : line.text));
      if (line.noNewline) out.push("\\ No newline at end of file");
    }
  }
  return `${out.join("\n")}\n`;
}

/** Rebuilds a readable plain-text diff; unlike patchFromFileDiff it never throws on odd data. */
function plainDiffFromFileDiff(diff) {
  if (!diff || diff.status !== "ok") return "";
  const hunks = asArray(diff.hunks);
  if (hunks.length === 0) return "";
  const oldName = diff.oldPath ? `a/${diff.oldPath}` : "/dev/null";
  const newName = diff.newPath ? `b/${diff.newPath}` : "/dev/null";
  const out = [`--- ${oldName}`, `+++ ${newName}`];
  for (const hunk of hunks) {
    if (!hunk) continue;
    out.push(
      `@@ -${hunk.oldStart == null ? 0 : hunk.oldStart},${hunk.oldLines == null ? 0 : hunk.oldLines} +${
        hunk.newStart == null ? 0 : hunk.newStart
      },${hunk.newLines == null ? 0 : hunk.newLines} @@`
    );
    for (const line of asArray(hunk.lines)) {
      if (!line) continue;
      let sign = " ";
      if (line.kind === "add") sign = "+";
      else if (line.kind === "del") sign = "-";
      else if (line.kind !== "context") sign = "?";
      out.push(sign + String(line.text == null ? "" : line.text));
      if (line.noNewline) out.push("\\ No newline at end of file");
    }
  }
  return `${out.join("\n")}\n`;
}

function normalizeDiffMode(value, fallback) {
  if (value === "split" || value === "unified") return value;
  return fallback === "split" ? "split" : "unified";
}

function formatErrorDetail(output) {
  if (!output) return "";
  if (typeof output === "string") return output.trim();
  if (typeof output === "object") {
    for (const key of ["message", "error", "reason", "detail"]) {
      const value = output[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  return "";
}

module.exports = {
  DIFF_PREFIX,
  MAX_SCAN_DEPTH,
  POLL_INTERVAL_SECONDS,
  errorText,
  asArray,
  sectionsOf,
  sectionTitle,
  basename,
  dirname,
  displayPath,
  compactDisplayPath,
  operationLabel,
  branchLabel,
  repoName,
  repoLocation,
  repoFooterLabel,
  repoSummary,
  totalChanges,
  statusTone,
  statusLetter,
  statusLabel,
  unstagePaths,
  rowKey,
  commitHint,
  defaultRoot,
  encodeDiffTab,
  decodeDiffTab,
  absolutePath,
  isHtmlPath,
  pathWithin,
  repoCoversSession,
  sameDiff,
  canOpenDiff,
  hunkHeader,
  patchFromFileDiff,
  plainDiffFromFileDiff,
  normalizeDiffMode,
  formatErrorDetail,
};
