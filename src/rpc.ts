import type { Rpc } from "@opencode/plugin/rpc"

/**
 * RPC contract shared by the server, TUI and Desktop parts.
 * Only JSON Schema + types live here, so this module is safe to import from any runtime.
 */

const string = { type: "string" }
const boolean = { type: "boolean" }
const number = { type: "number" }

const fileSchema = {
  type: "object",
  properties: {
    path: string,
    origPath: string,
    status: string,
    index: string,
    worktree: string,
    kind: string,
  },
  required: ["path", "origPath", "status", "index", "worktree", "kind"],
  additionalProperties: false,
}

const statusSchema = {
  type: "object",
  properties: {
    kind: string,
    root: string,
    branch: string,
    detached: boolean,
    unborn: boolean,
    upstream: string,
    ahead: number,
    behind: number,
    operation: string,
    staged: { type: "array", items: fileSchema },
    changes: { type: "array", items: fileSchema },
    untracked: { type: "array", items: fileSchema },
    conflicts: { type: "array", items: fileSchema },
    error: string,
  },
  required: [
    "kind",
    "root",
    "branch",
    "detached",
    "unborn",
    "upstream",
    "ahead",
    "behind",
    "operation",
    "staged",
    "changes",
    "untracked",
    "conflicts",
    "error",
  ],
  additionalProperties: false,
}

const repoEntrySchema = {
  type: "object",
  properties: {
    root: string,
    origin: string,
    depth: number,
    relativePath: string,
    status: statusSchema,
  },
  required: ["root", "origin", "depth", "relativePath", "status"],
  additionalProperties: false,
}

const workspaceSchema = {
  type: "object",
  properties: {
    kind: string,
    directory: string,
    depth: number,
    repos: { type: "array", items: repoEntrySchema },
    scanned: number,
    error: string,
  },
  required: ["kind", "directory", "depth", "repos", "scanned", "error"],
  additionalProperties: false,
}

const stageResultSchema = {
  type: "object",
  properties: { ok: boolean, error: string },
  required: ["ok", "error"],
  additionalProperties: false,
}

const commitResultSchema = {
  type: "object",
  properties: { ok: boolean, error: string, hash: string, subject: string },
  required: ["ok", "error", "hash", "subject"],
  additionalProperties: false,
}

const diffLineSchema = {
  type: "object",
  properties: {
    kind: string,
    oldNumber: number,
    newNumber: number,
    text: string,
    noNewline: boolean,
  },
  required: ["kind", "oldNumber", "newNumber", "text", "noNewline"],
  additionalProperties: false,
}

const diffHunkSchema = {
  type: "object",
  properties: {
    oldStart: number,
    oldLines: number,
    newStart: number,
    newLines: number,
    lines: { type: "array", items: diffLineSchema },
  },
  required: ["oldStart", "oldLines", "newStart", "newLines", "lines"],
  additionalProperties: false,
}

const fileDiffSchema = {
  type: "object",
  properties: {
    status: string,
    directory: string,
    path: string,
    origPath: string,
    section: string,
    oldLabel: string,
    newLabel: string,
    oldPath: string,
    newPath: string,
    additions: number,
    deletions: number,
    hunks: { type: "array", items: diffHunkSchema },
    error: string,
    message: string,
  },
  required: [
    "status",
    "directory",
    "path",
    "origPath",
    "section",
    "oldLabel",
    "newLabel",
    "oldPath",
    "newPath",
    "additions",
    "deletions",
    "hunks",
    "error",
    "message",
  ],
  additionalProperties: false,
}

const diffInput = {
  type: "object",
  properties: {
    directory: string,
    path: string,
    origPath: string,
    // One of: staged, changes, untracked, conflicts.
    section: string,
  },
  required: ["directory", "path", "origPath", "section"],
  additionalProperties: false,
}

const directory = {
  type: "object",
  properties: { directory: string },
  required: ["directory"],
  additionalProperties: false,
}

const exploreInput = {
  type: "object",
  properties: {
    directory: string,
    // 1 or 2 levels below the directory are scanned; other values fall back to 2.
    depth: number,
    // Bypass the short-lived folder-scan cache (manual refresh, actions, depth changes).
    refresh: boolean,
  },
  required: ["directory", "depth", "refresh"],
  additionalProperties: false,
}

const fileActionInput = {
  type: "object",
  properties: {
    directory: string,
    // Empty array acts on everything.
    paths: { type: "array", items: string },
  },
  required: ["directory", "paths"],
  additionalProperties: false,
}

const commitInput = {
  type: "object",
  properties: {
    directory: string,
    message: string,
    // Stage every change before committing.
    stageAll: boolean,
  },
  required: ["directory", "message", "stageAll"],
  additionalProperties: false,
}

const definition = {
  id: "git-panel",
  methods: {
    status: { input: directory, output: statusSchema },
    explore: { input: exploreInput, output: workspaceSchema },
    stage: { input: fileActionInput, output: stageResultSchema },
    unstage: { input: fileActionInput, output: stageResultSchema },
    commit: { input: commitInput, output: commitResultSchema },
    diff: { input: diffInput, output: fileDiffSchema },
  },
  events: {},
}

export const GitRpc: Rpc.PortableDefinition = definition as unknown as Rpc.PortableDefinition

export interface GitStatusInput {
  directory: string
}

export interface GitExploreInput {
  directory: string
  /** 1 or 2 levels of subfolders below `directory` are scanned. */
  depth: 1 | 2
  /** Bypass the short-lived folder-scan cache. */
  refresh: boolean
}

export interface GitFileActionInput {
  directory: string
  /** Repository-relative paths. An empty list acts on every file. */
  paths: string[]
}

export interface GitCommitInput {
  directory: string
  message: string
  stageAll: boolean
}

export interface GitDiffInput {
  /** Repository root (or any directory inside the repository). */
  directory: string
  /** Repository-relative POSIX path of the file. Untracked folders end with `/`. */
  path: string
  /** Source path for a staged rename/copy, otherwise empty. */
  origPath: string
  section: "staged" | "changes" | "untracked" | "conflicts"
}
