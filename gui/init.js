"use strict";

const plugin = require("@opencode/plugin");
const logic = require("./logic");
const { createDiff } = require("./diff");
const { createMain } = require("./main");

module.exports = plugin.defineWindow((ctx) => {
  const Sessions = ctx.GetService("Sessions");
  const Layout = ctx.GetService("Layout");
  const Server = ctx.GetService("Server");
  const Process = ctx.GetService("Process");
  const Store = ctx.GetService("Store");
  const Contracts = ctx.GetService("Contracts");
  const Workspace = ctx.GetService("Workspace");
  const System = ctx.GetService("System");
  const Toast = ctx.GetService("Toast");
  const Dialog = ctx.GetService("Dialog");
  const Menu = ctx.GetService("Menu");
  const App = ctx.GetService("App");
  const Diff = ctx.GetService("Diff");

  const changed = ctx.CreateSignal();
  let disposed = false;

  function redraw() {
    if (!disposed) changed.Fire();
  }

  const diffMode = Store.Value("diffMode", "split");
  const review = Contracts.Use("review.changes");
  const editor = ctx.CreateEditor("");

  // The host bridge can lose a response when several RpcAsync calls overlap (for example a
  // background diff poll and a manual refresh). Send one request at a time and time out a
  // stuck call so later requests still get a turn.
  const RPC_TIMEOUT_MS = 30000;
  let rpcTail = Promise.resolve();

  function rpc(method, input) {
    const result = rpcTail.then(() => rpcOnce(method, input));
    rpcTail = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  async function rpcOnce(method, input) {
    let response;
    let timeoutId = null;
    try {
      response = await Promise.race([
        Server.RpcAsync("git-panel", method, input),
        new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error("请求超时，请稍后重试。")), RPC_TIMEOUT_MS);
        }),
      ]);
    } catch (cause) {
      throw new Error(logic.errorText(cause));
    } finally {
      if (timeoutId != null) clearTimeout(timeoutId);
    }
    if (response && response.ok) {
      const payload = response.json;
      if (payload && typeof payload === "object" && Object.prototype.hasOwnProperty.call(payload, "output")) {
        return payload.output;
      }
      if (payload !== undefined) return payload;
      if (typeof response.text === "string" && response.text !== "") {
        try {
          const parsed = JSON.parse(response.text);
          if (parsed && typeof parsed === "object" && Object.prototype.hasOwnProperty.call(parsed, "output")) {
            return parsed.output;
          }
          return parsed;
        } catch (cause) {
          // Fall through to the malformed-response error.
        }
      }
      throw new Error("服务端返回了空结果。");
    }
    let detail = "";
    if (response) {
      detail = logic.formatErrorDetail(response.json) || logic.errorText(response.error || "") || "";
      if (!detail && typeof response.text === "string") {
        const trimmed = response.text.trim();
        if (trimmed) {
          try {
            detail = logic.formatErrorDetail(JSON.parse(trimmed)) || trimmed;
          } catch (cause) {
            detail = trimmed;
          }
        }
      }
      if (!detail && response.status) detail = `请求失败（HTTP ${response.status}）`;
    }
    throw new Error(detail || "请求失败。");
  }

  const env = {
    Sessions,
    Layout,
    Server,
    Process,
    Store,
    Contracts,
    Workspace,
    System,
    Toast,
    Dialog,
    Menu,
    App,
    Diff,
    review,
    changed,
    redraw,
    rpc,
    diffMode,
    editor,
  };

  const diffController = createDiff(env);
  const mainController = createMain(env, diffController);
  env.diffController = diffController;
  env.mainController = mainController;

  // Register both panels and the narrow-window diff dialog before any render runs.
  ctx.AddPanel(mainController.panelSpec);
  ctx.AddPanel(diffController.panelSpec);
  ctx.AddDialog(diffController.dialogSpec);

  function openPanel(sessionId) {
    let session = null;
    if (typeof sessionId === "string" && sessionId) {
      session = Sessions.Get(sessionId);
    }
    if (!session) session = Sessions.Routed();
    if (!session) {
      Toast.Show({
        title: "Git",
        description: "请先打开一个会话，再查看 Git 状态",
        variant: "default",
      });
      return;
    }
    Layout.OpenPanel("main", { sessionId: session.id, mode: "select" });
  }

  ctx.AddCommand({
    id: "open",
    title: "Git: 查看状态与提交",
    description: "打开源代码管理面板，探查当前目录及子文件夹中的 Git 仓库，查看分支、更改并提交",
    keywords: "git scm commit stage status 源代码管理 提交 暂存 仓库 子目录",
    group: "Git",
    section: "session",
    bind: "mod+shift+g",
    slash: { name: "git" },
    suggested: true,
    run() {
      openPanel();
    },
  });

  ctx.AddMenuItem({
    id: "git",
    menu: "session.panel",
    title: "Git",
    icon: "branch",
    keybind: "git-panel.open",
    order: 10,
    when(sessionId) {
      return Sessions.Get(sessionId) != null;
    },
    opened(sessionId) {
      return Layout.PanelState("main", sessionId) === "visible";
    },
    detail(sessionId) {
      const session = Sessions.Get(sessionId);
      if (!session) return "";
      return session.directory || "";
    },
    run(sessionId) {
      openPanel(sessionId);
    },
  });

  Sessions.RoutedChanged.Connect(() => {
    redraw();
  });
  review.Changed.Connect(() => {
    redraw();
  });
  diffMode.Changed.Connect(() => {
    redraw();
  });
  App.VisibilityChanged.Connect((visible) => {
    diffController.onAppVisible(visible);
    mainController.onAppVisible(visible);
    redraw();
  });

  const timer = setInterval(() => {
    if (disposed) return;
    try {
      mainController.poll();
      diffController.poll();
    } catch (cause) {
      // Polling is best effort; the next manual refresh reports errors.
    }
  }, logic.POLL_INTERVAL_SECONDS * 1000);

  ctx.Disposing.Connect(() => {
    disposed = true;
    clearInterval(timer);
    mainController.dispose();
    diffController.dispose();
  });
});
