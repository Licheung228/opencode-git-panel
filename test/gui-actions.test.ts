import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const actions = require("../gui/actions.js")

type Call = { name: string; args: any[] }

function makeEnv(options: {
  platform?: string
  sessions?: Record<string, any>
  routed?: any
  reviewState?: string
  live?: any
  openPath?: (path: string) => boolean
  reveal?: (path: string) => void
  processResult?: any
  processError?: Error
  relative?: (absolute: string, directory: string) => string | null
} = {}) {
  const calls: Call[] = []
  const record = (name: string, args: any[]) => calls.push({ name, args })
  const sessions = options.sessions || {}
  const env: any = {
    App: { Platform: options.platform || "macos" },
    System: {
      OpenPath(path: string) {
        record("OpenPath", [path])
        return options.openPath ? options.openPath(path) : true
      },
      Reveal(path: string) {
        record("Reveal", [path])
        if (options.reveal) options.reveal(path)
      },
      CopyText(text: string) {
        record("CopyText", [text])
      },
    },
    Process: {
      async RunAsync(request: any) {
        record("RunAsync", [request])
        if (options.processError) throw options.processError
        return options.processResult || { ok: true }
      },
    },
    Sessions: {
      Get(id: string) {
        return sessions[id] || null
      },
      Routed() {
        return options.routed || null
      },
    },
    Workspace: {
      Relative(absolute: string, directory: string) {
        record("Relative", [absolute, directory])
        if (options.relative) return options.relative(absolute, directory)
        return absolute.startsWith(directory + "/") ? absolute.slice(directory.length + 1) : null
      },
      OpenFile(sessionId: string, rel: string, opts: any) {
        record("OpenFile", [sessionId, rel, opts])
      },
    },
    Toast: {
      Info(title: string, description?: string) {
        record("Toast.Info", [title, description])
      },
      Success(title: string, description?: string) {
        record("Toast.Success", [title, description])
      },
      Error(title: string, description?: string) {
        record("Toast.Error", [title, description])
      },
      Show(payload: any) {
        record("Toast.Show", [payload])
      },
    },
    review: {
      State() {
        return options.reviewState || "inactive"
      },
      Get() {
        return options.live
      },
    },
  }
  return { env, calls, names: () => calls.map((call) => call.name) }
}

describe("gui actions: platform labels and openability", () => {
  test("platformRevealLabel uses the right file manager name", () => {
    expect(actions.platformRevealLabel("macos")).toBe("在访达中显示")
    expect(actions.platformRevealLabel("windows")).toBe("在文件资源管理器中显示")
    expect(actions.platformRevealLabel("linux")).toBe("在文件管理器中显示")
    expect(actions.platformRevealLabel("web")).toBe("在访达中显示")
  })

  test("fileOpenable rejects folders, deleted files and missing files", () => {
    expect(actions.fileOpenable(null)).toBe(false)
    expect(actions.fileOpenable({ path: "newdir/", status: "?", kind: "untracked" })).toBe(false)
    expect(actions.fileOpenable({ path: "src/main.txt", status: "D", kind: "changed" })).toBe(false)
    expect(actions.fileOpenable({ path: "src/main.txt", status: "M", kind: "changed" })).toBe(true)
    expect(actions.fileOpenable({ path: "README-new.md", origPath: "README.md", status: "R", kind: "changed" })).toBe(true)
    expect(actions.fileOpenable({ path: "new.txt", status: "?", kind: "untracked" })).toBe(true)
  })
})

describe("gui actions: launching the system default application", () => {
  test("prefers System.OpenPath when the host accepts the path", async () => {
    const { env, names } = makeEnv({ openPath: () => true })
    expect(await actions.launchWithDefaultApp(env, "/repo/src/main.txt")).toEqual({ ok: true, error: "" })
    expect(names()).toEqual(["OpenPath"])
  })

  test("falls back to the platform launcher when OpenPath declines", async () => {
    const mac = makeEnv({ platform: "macos", openPath: () => false })
    expect(await actions.launchWithDefaultApp(mac.env, "/repo/a.txt")).toEqual({ ok: true, error: "" })
    expect(mac.calls[1]).toEqual({ name: "RunAsync", args: [{ program: "open", args: ["/repo/a.txt"], timeout: 15 }] })

    const win = makeEnv({ platform: "windows", openPath: () => false })
    await actions.launchWithDefaultApp(win.env, "C:/repo/a.txt")
    expect(win.calls[1].args[0].program).toBe("explorer.exe")

    const linux = makeEnv({ platform: "linux", openPath: () => false })
    await actions.launchWithDefaultApp(linux.env, "/repo/a.txt")
    expect(linux.calls[1].args[0].program).toBe("xdg-open")
  })

  test("falls back when OpenPath throws and reports launcher failures", async () => {
    const { env, calls } = makeEnv({
      openPath: () => {
        throw new Error("host refused")
      },
      processResult: { ok: false, code: 1, stderr: " 无法打开 " },
    })
    expect(await actions.launchWithDefaultApp(env, "/repo/a.txt")).toEqual({ ok: false, error: "无法打开" })
    expect(calls.map((call) => call.name)).toEqual(["OpenPath", "RunAsync"])
  })

  test("reports process errors and unsupported web platforms", async () => {
    const thrown = makeEnv({ openPath: () => false, processError: new Error("启动失败") })
    expect(await actions.launchWithDefaultApp(thrown.env, "/repo/a.txt")).toEqual({ ok: false, error: "启动失败" })

    const web = makeEnv({ platform: "web", openPath: () => false })
    const result = await actions.launchWithDefaultApp(web.env, "/repo/a.txt")
    expect(result.ok).toBe(false)
    expect(result.error).toContain("不支持")
  })
})

describe("gui actions: revealing files", () => {
  test("uses System.Reveal on macOS", async () => {
    const { env, names } = makeEnv({ platform: "macos" })
    expect(await actions.revealInFileManager(env, "/repo/src/main.txt")).toEqual({ ok: true, error: "" })
    expect(names()).toEqual(["Reveal"])
  })

  test("falls back to Finder's open -R when System.Reveal throws", async () => {
    const { env, calls } = makeEnv({
      platform: "macos",
      reveal: () => {
        throw new Error("nope")
      },
    })
    expect(await actions.revealInFileManager(env, "/repo/src/main.txt")).toEqual({ ok: true, error: "" })
    expect(calls[1]).toEqual({ name: "RunAsync", args: [{ program: "open", args: ["-R", "/repo/src/main.txt"], timeout: 15 }] })
  })

  test("reports when both macOS reveal strategies fail", async () => {
    const { env } = makeEnv({
      platform: "macos",
      reveal: () => {
        throw new Error("nope")
      },
      processResult: { ok: false, timedOut: true },
    })
    expect(await actions.revealInFileManager(env, "/repo/a.txt")).toEqual({ ok: false, error: "操作超时" })
  })

  test("selects the file with explorer.exe on Windows", async () => {
    const { env, calls } = makeEnv({ platform: "windows", processResult: { ok: false, code: 1, stderr: "" } })
    expect(await actions.revealInFileManager(env, "C:/repo/a.txt")).toEqual({ ok: true, error: "" })
    expect(calls[0]).toEqual({ name: "RunAsync", args: [{ program: "explorer.exe", args: ["/select,C:/repo/a.txt"], timeout: 15 }] })
  })

  test("opens the containing directory on Linux and rejects web", async () => {
    const linux = makeEnv({ platform: "linux" })
    expect(await actions.revealInFileManager(linux.env, "/repo/src/main.txt")).toEqual({ ok: true, error: "" })
    expect(linux.calls[0].args[0]).toEqual({ program: "xdg-open", args: ["/repo/src"], timeout: 15 })

    const web = makeEnv({ platform: "web" })
    const result = await actions.revealInFileManager(web.env, "/repo/a.txt")
    expect(result.ok).toBe(false)
    expect(result.error).toContain("不支持")
  })
})

describe("gui actions: copying paths", () => {
  test("copies the absolute path and confirms with a toast", () => {
    const { env, calls } = makeEnv()
    expect(actions.copyPath(env, "/repo/src/中文 文件.txt")).toEqual({ ok: true, error: "" })
    expect(calls).toEqual([
      { name: "CopyText", args: ["/repo/src/中文 文件.txt"] },
      { name: "Toast.Success", args: ["已复制路径", "/repo/src/中文 文件.txt"] },
    ])
  })

  test("reports clipboard failures", () => {
    const { env, calls } = makeEnv()
    env.System.CopyText = () => {
      throw new Error("剪贴板不可用")
    }
    expect(actions.copyPath(env, "/repo/a.txt")).toEqual({ ok: false, error: "剪贴板不可用" })
    expect(calls).toEqual([{ name: "Toast.Error", args: ["复制失败", "剪贴板不可用"] }])
  })
})

describe("gui actions: opening files in OpenCode", () => {
  test("opens workspace files in the preferred session's file viewer", async () => {
    const session = { id: "ses_a", directory: "/work" }
    const { env, calls } = makeEnv({ sessions: { ses_a: session } })
    expect(await actions.openWithOpenCode(env, "/work/apps/alpha/src/main.txt", "ses_a")).toEqual({ ok: true, message: "" })
    expect(calls.find((call) => call.name === "OpenFile")).toEqual({
      name: "OpenFile",
      args: ["ses_a", "apps/alpha/src/main.txt", { preview: false }],
    })
  })

  test("uses the routed session when the preferred one is missing", async () => {
    const routed = { id: "ses_r", directory: "/work" }
    const { env, calls } = makeEnv({ routed })
    expect(await actions.openWithOpenCode(env, "/work/src/a.txt", "ses_missing")).toEqual({ ok: true, message: "" })
    expect(calls.find((call) => call.name === "OpenFile")!.args[0]).toBe("ses_r")
  })

  test("fails without a session", async () => {
    const { env, calls } = makeEnv()
    const result = await actions.openWithOpenCode(env, "/work/src/a.txt")
    expect(result).toEqual({ ok: false, message: "请先打开一个会话，再打开文件。" })
    expect(calls).toEqual([])
  })

  test("hands HTML outside the workspace to the default application", async () => {
    const { env, names, calls } = makeEnv({ sessions: { ses_a: { id: "ses_a", directory: "/work" } } })
    expect(await actions.openWithOpenCode(env, "/outside/page.html", "ses_a")).toEqual({ ok: true, message: "" })
    expect(names()).toEqual(["Toast.Info", "OpenPath"])
    expect(calls[0].args[0]).toBe("工作区外的 HTML 文件")
    expect(calls[1].args).toEqual(["/outside/page.html"])
  })

  test("reports a failed default-application launch for outside HTML but still falls back", async () => {
    const { env, names } = makeEnv({
      sessions: { ses_a: { id: "ses_a", directory: "/work" } },
      openPath: () => false,
      processResult: { ok: false, code: 2, stderr: "找不到文件" },
    })
    expect(await actions.openWithOpenCode(env, "/outside/page.html", "ses_a")).toEqual({ ok: true, message: "" })
    expect(names()).toEqual(["Toast.Info", "OpenPath", "RunAsync", "Toast.Error"])
  })

  test("opens HTML inside the workspace with the built-in viewer", async () => {
    const { env, names } = makeEnv({ sessions: { ses_a: { id: "ses_a", directory: "/work" } } })
    expect(await actions.openWithOpenCode(env, "/work/docs/index.html", "ses_a")).toEqual({ ok: true, message: "" })
    expect(names()).toEqual(["Relative", "OpenFile"])
  })

  test("fails for non-HTML files outside the workspace", async () => {
    const { env, names } = makeEnv({ sessions: { ses_a: { id: "ses_a", directory: "/work" } } })
    const result = await actions.openWithOpenCode(env, "/outside/secret.txt", "ses_a")
    expect(result).toEqual({ ok: false, message: "当前没有可用的文件打开器，请确认文件存在且当前会话可用。" })
    expect(names()).toEqual(["Relative"])
  })

  test("surfaces workspace errors", async () => {
    const { env } = makeEnv({
      sessions: { ses_a: { id: "ses_a", directory: "/work" } },
      relative: () => {
        throw new Error("路径越界")
      },
    })
    expect(await actions.openWithOpenCode(env, "/work/a.txt", "ses_a")).toEqual({ ok: false, message: "路径越界" })
  })
})

describe("gui actions: native Review integration", () => {
  test("reviewAvailable requires an active Review covering the session repository", () => {
    const session = { id: "ses_a", directory: "/work/apps/alpha/src" }
    expect(actions.reviewAvailable(makeEnv({ reviewState: "active" }).env, "/work/apps/alpha", session)).toBe(true)
    expect(actions.reviewAvailable(makeEnv({ reviewState: "inactive" }).env, "/work/apps/alpha", session)).toBe(false)
    expect(actions.reviewAvailable(makeEnv({ reviewState: "pending" }).env, "/work/apps/alpha", session)).toBe(false)
    expect(actions.reviewAvailable(makeEnv({ reviewState: "active" }).env, "/work/apps/alpha", null)).toBe(false)
    expect(actions.reviewAvailable(makeEnv({ reviewState: "active" }).env, "/work/apps/alpha", { id: "s", directory: "/work" })).toBe(false)
    const { env } = makeEnv({ reviewState: "active" })
    env.review = null
    expect(actions.reviewAvailable(env, "/work/apps/alpha", session)).toBe(false)
  })

  test("openReview opens and focuses the native Review at the file", () => {
    const calls: any[] = []
    const live = {
      open(sessionId: string) {
        calls.push(["open", sessionId])
      },
      focus(sessionId: string, path: string) {
        calls.push(["focus", sessionId, path])
      },
    }
    const session = { id: "ses_a", directory: "/work/apps/alpha" }
    const { env, names } = makeEnv({ live, sessions: { ses_a: session } })
    expect(actions.openReview(env, "ses_a", "src/main.txt")).toEqual({ ok: true, error: "" })
    expect(calls).toEqual([
      ["open", "ses_a"],
      ["focus", "ses_a", "src/main.txt"],
    ])
    expect(names()).toEqual([])
  })

  test("openReview reports missing sessions, missing live handles and thrown errors", () => {
    const missingSession = makeEnv({ live: {} })
    expect(actions.openReview(missingSession.env, "", "a.txt").ok).toBe(false)
    expect(missingSession.names()).toEqual(["Toast.Error"])

    const noLive = makeEnv({ routed: { id: "ses_r", directory: "/work" } })
    expect(actions.openReview(noLive.env, "", "a.txt")).toEqual({ ok: false, error: "原生 Review 当前不可用。" })
    expect(noLive.calls[0]).toEqual({ name: "Toast.Error", args: ["无法打开原生 Review", "原生 Review 当前不可用。"] })

    const broken = makeEnv({
      routed: { id: "ses_r", directory: "/work" },
      live: {
        open() {
          throw new Error("审查尚未就绪")
        },
        focus() {},
      },
    })
    expect(actions.openReview(broken.env, "", "a.txt")).toEqual({ ok: false, error: "审查尚未就绪" })
    expect(broken.calls[0]).toEqual({ name: "Toast.Error", args: ["无法打开原生 Review", "审查尚未就绪"] })
  })
})

describe("gui actions: runFileAction dispatch", () => {
  const request = { root: "/repo", section: "changes", file: { path: "src/a.txt", status: "M", kind: "changed" } }

  test("copies the absolute path for copy", async () => {
    const { env, calls } = makeEnv()
    expect(await actions.runFileAction(env, request, "copy", "ses_a")).toEqual({ ok: true, error: "" })
    expect(calls[0]).toEqual({ name: "CopyText", args: ["/repo/src/a.txt"] })
  })

  test("rejects opening deleted files and folders without calling the host", async () => {
    const { env, calls } = makeEnv()
    expect(await actions.runFileAction(env, { root: "/repo", file: { path: "gone.txt", status: "D" } }, "open", "ses_a")).toEqual({
      ok: false,
      error: "该文件无法打开。",
    })
    expect(await actions.runFileAction(env, { root: "/repo", file: { path: "dir/" } }, "launch", "ses_a")).toEqual({
      ok: false,
      error: "该文件无法打开。",
    })
    expect(await actions.runFileAction(env, { root: "/repo", file: { path: "dir/" } }, "review", "ses_a")).toEqual({
      ok: false,
      error: "该文件无法打开。",
    })
    expect(calls).toEqual([])
  })

  test("open and launch surface errors with Chinese toasts", async () => {
    const open = makeEnv({ routed: { id: "ses_a", directory: "/repo" }, relative: () => null })
    const opened = await actions.runFileAction(open.env, request, "open", "ses_a")
    expect(opened.ok).toBe(false)
    expect(open.names()).toEqual(["Relative", "Toast.Error"])
    expect(open.calls[1].args[0]).toBe("无法用 OpenCode 打开文件")

    const launch = makeEnv({ openPath: () => false, processResult: { ok: false, code: 127, stderr: "" } })
    const launched = await actions.runFileAction(launch.env, request, "launch", "ses_a")
    expect(launched).toEqual({ ok: false, error: "退出码 127" })
    expect(launch.calls.at(-1)).toEqual({ name: "Toast.Error", args: ["无法用系统默认应用打开", "退出码 127"] })
  })

  test("reveal reports failures with a Chinese toast", async () => {
    const { env, calls } = makeEnv({
      platform: "web",
    })
    const result = await actions.runFileAction(env, request, "reveal", "ses_a")
    expect(result.ok).toBe(false)
    expect(calls).toEqual([{ name: "Toast.Error", args: ["无法在文件管理器中显示", result.error] }])
  })

  test("review delegates to the native Review when the file is openable", async () => {
    const liveCalls: any[] = []
    const { env, calls } = makeEnv({
      routed: { id: "ses_a", directory: "/repo" },
      live: {
        open(id: string) {
          liveCalls.push(["open", id])
        },
        focus(id: string, path: string) {
          liveCalls.push(["focus", id, path])
        },
      },
    })
    expect(await actions.runFileAction(env, request, "review", "ses_a")).toEqual({ ok: true, error: "" })
    expect(liveCalls).toEqual([
      ["open", "ses_a"],
      ["focus", "ses_a", "src/a.txt"],
    ])
    expect(calls).toEqual([])
  })

  test("unknown actions are rejected", async () => {
    const { env } = makeEnv()
    expect(await actions.runFileAction(env, request, "explode", "ses_a")).toEqual({ ok: false, error: "未知操作：explode" })
  })
})
