"use strict";

const {
  absolutePath,
  errorText,
  isHtmlPath,
  pathWithin,
  repoCoversSession,
} = require("./logic");

function platformRevealLabel(platform) {
  if (platform === "windows") return "在文件资源管理器中显示";
  if (platform === "linux") return "在文件管理器中显示";
  return "在访达中显示";
}

function fileOpenable(file) {
  if (!file) return false;
  if (String(file.path || "").endsWith("/")) return false;
  return file.status !== "D";
}

function revealErrorMessage(result) {
  if (!result) return "系统未返回结果";
  if (result.error) return String(result.error);
  if (result.timedOut) return "操作超时";
  if (result.stderr) return String(result.stderr).trim();
  if (typeof result.code === "number") return `退出码 ${result.code}`;
  return "未知错误";
}

/**
 * Opens a path with the system's default application. The host helper is preferred; the
 * per-platform launcher is a fallback for hosts where OpenPath refuses the path.
 */
async function launchWithDefaultApp(env, absolute) {
  const platform = env.App && env.App.Platform ? env.App.Platform : "";
  try {
    if (env.System && typeof env.System.OpenPath === "function" && env.System.OpenPath(absolute)) {
      return { ok: true, error: "" };
    }
  } catch (cause) {
    // Fall through to the process launcher and keep the more specific failure below.
  }
  if (platform === "web") {
    return { ok: false, error: "当前平台不支持打开系统默认应用。" };
  }
  let program = "open";
  if (platform === "windows") program = "explorer.exe";
  else if (platform === "linux") program = "xdg-open";
  try {
    const result = await env.Process.RunAsync({
      program,
      args: [absolute],
      timeout: 15,
    });
    if (result && result.ok) return { ok: true, error: "" };
    return { ok: false, error: revealErrorMessage(result) };
  } catch (cause) {
    return { ok: false, error: errorText(cause) };
  }
}

async function revealInFileManager(env, absolute) {
  const platform = env.App && env.App.Platform ? env.App.Platform : "";
  if (platform === "macos") {
    try {
      env.System.Reveal(absolute);
      return { ok: true, error: "" };
    } catch (cause) {
      // Some builds reject paths the host helper cannot reveal; fall back to Finder's `open -R`.
      try {
        const result = await env.Process.RunAsync({
          program: "open",
          args: ["-R", absolute],
          timeout: 15,
        });
        if (result && result.ok) return { ok: true, error: "" };
        return { ok: false, error: revealErrorMessage(result) };
      } catch (fallbackCause) {
        return { ok: false, error: errorText(fallbackCause) };
      }
    }
  }
  if (platform === "windows") {
    try {
      const result = await env.Process.RunAsync({
        program: "explorer.exe",
        args: [`/select,${absolute}`],
        timeout: 15,
      });
      // explorer.exe often exits with a non-zero code even when it opens a window; treat a
      // normal launch without stderr as success.
      if (result && (result.ok || (!result.error && !result.timedOut && !result.stderr))) {
        return { ok: true, error: "" };
      }
      return { ok: false, error: revealErrorMessage(result) };
    } catch (cause) {
      return { ok: false, error: errorText(cause) };
    }
  }
  if (platform === "linux") {
    try {
      const slash = absolute.lastIndexOf("/");
      const directory = slash > 0 ? absolute.slice(0, slash) : absolute;
      const result = await env.Process.RunAsync({
        program: "xdg-open",
        args: [directory],
        timeout: 15,
      });
      if (result && result.ok) return { ok: true, error: "" };
      return { ok: false, error: revealErrorMessage(result) };
    } catch (cause) {
      return { ok: false, error: errorText(cause) };
    }
  }
  return { ok: false, error: "当前平台不支持在文件管理器中显示。" };
}

function copyPath(env, absolute) {
  try {
    env.System.CopyText(absolute);
    env.Toast.Success("已复制路径", absolute);
    return { ok: true, error: "" };
  } catch (cause) {
    const message = errorText(cause);
    env.Toast.Error("复制失败", message);
    return { ok: false, error: message };
  }
}

/**
 * Opens a file in OpenCode's built-in file viewer. The viewer refuses HTML outside the session
 * workspace, so those files fall back to the system default application.
 */
async function openWithOpenCode(env, absolute, preferredSessionId) {
  let session = null;
  if (preferredSessionId) {
    session = env.Sessions.Get(preferredSessionId);
  }
  if (!session) session = env.Sessions.Routed();
  if (!session) return { ok: false, message: "请先打开一个会话，再打开文件。" };

  const workspace = session.directory;
  if (isHtmlPath(absolute) && typeof workspace === "string" && workspace && !pathWithin(workspace, absolute)) {
    env.Toast.Info(
      "工作区外的 HTML 文件",
      "内置查看器只能预览工作区内的 HTML，已交给系统默认应用打开。"
    );
    const launched = await launchWithDefaultApp(env, absolute);
    if (!launched.ok) {
      env.Toast.Error("无法用系统默认应用打开", launched.error || "系统未返回错误信息");
    }
    return { ok: true, message: "" };
  }

  try {
    const rel = env.Workspace.Relative(absolute, session.directory);
    if (rel != null) {
      env.Workspace.OpenFile(session.id, rel, { preview: false });
      return { ok: true, message: "" };
    }
  } catch (cause) {
    return { ok: false, message: errorText(cause) };
  }
  return { ok: false, message: "当前没有可用的文件打开器，请确认文件存在且当前会话可用。" };
}

function reviewAvailable(env, root, session) {
  if (!env.review) return false;
  if (env.review.State() !== "active") return false;
  if (!session) return false;
  return repoCoversSession(root, session);
}

function openReview(env, sessionId, filePath) {
  let session = sessionId ? env.Sessions.Get(sessionId) : null;
  if (!session) session = env.Sessions.Routed();
  if (!session) {
    env.Toast.Error("无法打开原生 Review", "请先打开一个会话。");
    return { ok: false, error: "请先打开一个会话。" };
  }
  try {
    const live = env.review.Get();
    if (!live || typeof live.open !== "function" || typeof live.focus !== "function") {
      env.Toast.Error("无法打开原生 Review", "原生 Review 当前不可用。");
      return { ok: false, error: "原生 Review 当前不可用。" };
    }
    live.open(session.id);
    live.focus(session.id, filePath);
    return { ok: true, error: "" };
  } catch (cause) {
    const message = errorText(cause);
    env.Toast.Error("无法打开原生 Review", message);
    return { ok: false, error: message };
  }
}

async function runFileAction(env, request, actionId, sessionId) {
  const file = request.file;
  const absolute = absolutePath(request.root, file.path);
  const openable = fileOpenable(file);

  if (actionId === "open") {
    if (!openable) return { ok: false, error: "该文件无法打开。" };
    const result = await openWithOpenCode(env, absolute, sessionId);
    if (!result.ok) {
      env.Toast.Error("无法用 OpenCode 打开文件", result.message || "请先打开一个会话，并确认文件存在。");
    }
    return result;
  }

  if (actionId === "launch") {
    if (!openable) return { ok: false, error: "该文件无法打开。" };
    const result = await launchWithDefaultApp(env, absolute);
    if (!result.ok) {
      env.Toast.Error("无法用系统默认应用打开", result.error || "系统未返回错误信息");
    }
    return result;
  }

  if (actionId === "reveal") {
    const result = await revealInFileManager(env, absolute);
    if (!result.ok) {
      env.Toast.Error("无法在文件管理器中显示", result.error || absolute);
    }
    return result;
  }

  if (actionId === "copy") {
    return copyPath(env, absolute);
  }

  if (actionId === "review") {
    if (!openable) return { ok: false, error: "该文件无法打开。" };
    return openReview(env, sessionId, file.path);
  }

  return { ok: false, error: `未知操作：${String(actionId)}` };
}

module.exports = {
  platformRevealLabel,
  fileOpenable,
  launchWithDefaultApp,
  revealInFileManager,
  copyPath,
  openWithOpenCode,
  reviewAvailable,
  openReview,
  runFileAction,
};
