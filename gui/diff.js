"use strict";

const ui = require("@opencode/ui");
const logic = require("./logic");
const actions = require("./actions");

function createDiff(env) {
  const { Diff, Sessions, Layout, Dialog, Toast, App, review, changed, redraw, rpc, diffMode } = env;
  const states = new Map();
  let disposed = false;
  let appVisible = true;

  function currentMode(dialog) {
    return logic.normalizeDiffMode(diffMode.Get(), dialog ? "unified" : "split");
  }

  function closeDoc(state) {
    if (!state.doc) return;
    try {
      state.doc.Close();
    } catch (cause) {
      // The document is already gone or the host has disposed it.
    }
    state.doc = null;
  }

  function ensureState(tabId) {
    let state = states.get(tabId);
    if (!state) {
      state = {
        tabId,
        diff: null,
        loading: true,
        refreshing: false,
        error: "",
        doc: null,
        patchText: "",
        patchFailed: false,
        seq: 0,
        inFlight: null,
        started: false,
        active: false,
        wasActive: false,
      };
      states.set(tabId, state);
    }
    return state;
  }

  function applyDiffToState(state, next) {
    let plain = "";
    let strict = "";
    if (next && next.status === "ok" && logic.asArray(next.hunks).length > 0) {
      plain = logic.plainDiffFromFileDiff(next);
      try {
        strict = logic.patchFromFileDiff(next);
      } catch (cause) {
        strict = "";
      }
    }
    if (strict) {
      let doc = null;
      try {
        doc = Diff.FromPatch(strict);
        const status = doc && typeof doc.Status === "function" ? doc.Status() : "";
        if (!doc || status === "error") {
          if (doc && typeof doc.Close === "function") {
            try {
              doc.Close();
            } catch (cause) {
              // Ignore cleanup failure for a rejected document.
            }
          }
          throw new Error("原生差异解析失败");
        }
        closeDoc(state);
        state.doc = doc;
        state.patchText = strict;
        state.patchFailed = false;
        return;
      } catch (cause) {
        // The native parser rejected this patch; keep the text diff as a fallback.
      }
    }
    closeDoc(state);
    state.doc = null;
    state.patchText = plain || strict;
    state.patchFailed = state.patchText !== "";
  }

  async function load(tabId, manual) {
    const target = logic.decodeDiffTab(tabId);
    const state = ensureState(tabId);
    if (!target) {
      state.loading = false;
      state.refreshing = false;
      state.error = "差异标签无效或已损坏，请从 Git 面板重新打开文件。";
      redraw();
      return;
    }
    if (state.inFlight && !manual) return state.inFlight;

    const mySeq = ++state.seq;
    if (manual) {
      state.refreshing = true;
      state.error = "";
      redraw();
    }

    const request = (async () => {
      try {
        const next = await rpc("diff", {
          directory: target.root,
          path: target.path,
          origPath: target.origPath,
          section: target.section,
        });
        if (disposed || mySeq !== state.seq) return;
        if (!next || typeof next.status !== "string") {
          if (manual || !state.diff) {
            state.error = "无法读取差异：服务端返回了空结果。";
            redraw();
          }
          return;
        }
        const hadError = state.error !== "";
        state.error = "";
        let dirty = hadError;
        if (!logic.sameDiff(state.diff, next)) {
          state.diff = next;
          applyDiffToState(state, next);
          dirty = true;
        }
        if (dirty) redraw();
      } catch (cause) {
        if (disposed || mySeq !== state.seq) return;
        // A failed background poll keeps the last good diff on screen; manual refreshes and
        // first loads report the error.
        if (manual || !state.diff) {
          state.error = logic.errorText(cause);
          redraw();
        }
      } finally {
        if (mySeq === state.seq) {
          state.inFlight = null;
          state.loading = false;
          state.refreshing = false;
          if (!disposed) redraw();
        }
      }
    })();

    state.inFlight = request;
    return request;
  }

  function poll() {
    if (disposed || !appVisible) return;
    for (const state of states.values()) {
      if (!state.active || state.inFlight || state.refreshing) continue;
      const target = logic.decodeDiffTab(state.tabId);
      if (!target) continue;
      if (!state.started) continue;
      load(state.tabId, false);
    }
  }

  function onAppVisible(visible) {
    appVisible = visible;
    if (!visible || disposed) return;
    for (const state of states.values()) {
      if (!state.active || state.inFlight || !state.diff) continue;
      const target = logic.decodeDiffTab(state.tabId);
      if (target) load(state.tabId, false);
    }
  }

  function dispose() {
    disposed = true;
    for (const state of states.values()) {
      state.seq++;
      state.inFlight = null;
      closeDoc(state);
    }
  }

  function notice(iconName, color, title, description, extraChildren) {
    const children = [
      ui.icon(iconName, { size: 30, color: color || "icon-weak" }),
      ui.text(title, {
        size: 15,
        weight: "semibold",
        color: "text-strong",
        textAlign: "center",
      }),
    ];
    if (description) {
      children.push(
        ui.text(description, {
          size: 12,
          color: "text-weak",
          wrap: true,
          textAlign: "center",
          maxW: 540,
        })
      );
    }
    if (Array.isArray(extraChildren)) {
      for (const child of extraChildren) {
        if (child) children.push(child);
      }
    }
    return ui.col(
      {
        key: "gp-diff-notice",
        w: "full",
        grow: 1,
        minH: 0,
        align: "center",
        justify: "center",
        gap: 10,
        pad: 24,
      },
      children
    );
  }

  function retryButton(tabId) {
    return ui.button({
      key: "gp-diff-retry",
      text: "重试",
      variant: "neutral",
      size: "small",
      onPress: () => {
        load(tabId, true);
      },
    });
  }

  function renderFallback(state, dialog) {
    return ui.col(
      { key: "gp-diff-fallback", w: "full", grow: 1, minH: 0, gap: 8 },
      [
        ui.row({ key: "gp-diff-fallback-tip", gap: 6, align: "center", shrink: false }, [
          ui.icon("warning", { size: 14, color: "status-warning" }),
          ui.text("原生差异视图不可用，已切换为纯文本差异", {
            size: 12,
            color: "text-weak",
            wrap: true,
            shrink: true,
            minW: 0,
          }),
        ]),
        ui.frame(
          {
            key: "gp-diff-fallback-scroll",
            w: "full",
            grow: 1,
            minH: 0,
            scrollY: true,
            scrollX: true,
            fill: "surface-1",
            border: "border-base",
            borderWidth: 1,
            radius: 8,
            clip: true,
            pad: 12,
          },
          [
            ui.code({
              key: "gp-diff-fallback-code",
              content: state.patchText,
              language: "diff",
              wrap: false,
              lineNumbers: true,
            }),
          ]
        ),
      ]
    );
  }

  function renderBody(view, state, target, tabId, dialog) {
    if (!target) {
      return notice(
        "circle-exclamation",
        "status-danger",
        "无法显示差异",
        "差异标签无效或已损坏，请从 Git 面板重新打开文件。"
      );
    }
    if (state.error) {
      return notice("circle-exclamation", "status-danger", "无法读取差异", state.error, [retryButton(tabId)]);
    }
    if (!state.diff && state.loading) {
      return ui.col(
        {
          key: "gp-diff-loading",
          w: "full",
          grow: 1,
          minH: 0,
          align: "center",
          justify: "center",
          gap: 10,
          pad: 24,
        },
        [ui.loader({ size: 24 }), ui.text("正在读取差异…", { size: 12, color: "text-weak" })]
      );
    }
    const current = state.diff;
    if (!current) {
      return notice("file-document", "icon-weak", "无法显示差异", "没有可显示的差异内容。", [retryButton(tabId)]);
    }
    if (current.status === "error") {
      return notice(
        "circle-exclamation",
        "status-danger",
        "无法读取差异",
        current.message || current.error || "未知错误",
        [retryButton(tabId)]
      );
    }
    if (current.status === "binary") {
      return notice("circle-ban-sign", "icon-weak", "二进制文件", current.message || "二进制文件无法显示文本差异。");
    }
    if (current.status === "too-large") {
      return notice("file-document", "icon-weak", "文件过大，已跳过差异", current.message || "文件过大，无法显示差异。");
    }
    if (current.status === "folder") {
      return notice(
        "folder",
        "icon-weak",
        "未跟踪的文件夹",
        current.message || "这是一个未跟踪的文件夹，请选择其中的文件查看差异。"
      );
    }
    if (current.status === "missing") {
      return notice("circle-ban-sign", "icon-weak", "没有可显示的内容", current.message || "文件可能已被移除或状态已变化。");
    }
    if (current.status !== "ok" || logic.asArray(current.hunks).length === 0) {
      return notice("circle-check", "status-success", "没有文本差异", current.message || "两边的文本内容一致。");
    }
    if (state.doc) {
      return ui.frame(
        {
          key: "gp-diff-native-frame-" + tabId,
          w: "full",
          grow: 1,
          minH: 160,
          fill: "bg-base",
          border: "border-base",
          borderWidth: 1,
          radius: 8,
          clip: true,
        },
        [
          ui.diffView({
            key: "gp-diff-native-" + tabId,
            diff: state.doc,
            mode: currentMode(dialog),
            grow: 1,
            w: "full",
            h: "full",
          }),
        ]
      );
    }
    if (state.patchText) return renderFallback(state, dialog);
    return notice("circle-exclamation", "status-danger", "无法显示差异", "原生差异视图不可用，且没有可显示的文本差异。");
  }

  function renderDiff(view, tabId, sessionId, dialog, panelActive) {
    const target = logic.decodeDiffTab(tabId);
    const state = ensureState(tabId);
    const nowActive = dialog ? true : panelActive !== false;
    const becameActive = nowActive && !state.wasActive;
    state.active = nowActive;
    state.wasActive = nowActive;
    if (target) {
      if (!state.started) {
        state.started = true;
        load(tabId, false);
      } else if (becameActive && state.diff && !state.inFlight) {
        setTimeout(() => {
          if (!disposed && state.active && !state.inFlight) load(tabId, false);
        }, 0);
      }
    } else {
      state.loading = false;
    }

    const displayName = target ? logic.basename(target.path) || target.path : "差异";
    const displayFullPath = target ? logic.absolutePath(target.root, target.path) : "";
    const displayChangePath = target
      ? target.section === "staged" && target.origPath
        ? `${target.origPath} → ${target.path}`
        : target.path
      : "";
    const session = (sessionId && Sessions.Get(sessionId)) || Sessions.Routed();
    const canOpen = logic.canOpenDiff(target, state.diff);
    const reviewReady = target ? actions.reviewAvailable(env, target.root, session) : false;
    const mode = currentMode(dialog);
    const current = state.diff;
    const hasHunks = !!current && current.status === "ok" && logic.asArray(current.hunks).length > 0;

    const titleNode = ui.row({ key: "gp-diff-title", gap: 8, align: "center", shrink: true, minW: 0 }, [
      ui.icon("code-lines", { size: 16, color: "icon-base" }),
      ui.col({ key: "gp-diff-title-text", gap: 1, shrink: true, minW: 0 }, [
        ui.text(displayName, {
          size: 14,
          weight: "semibold",
          color: "text-strong",
          truncate: true,
          shrink: true,
          minW: 0,
          help: displayFullPath || displayName,
        }),
        ui.text(displayChangePath || " ", {
          size: 11,
          color: "text-weak",
          truncate: true,
          shrink: true,
          minW: 0,
          help: displayFullPath || displayChangePath,
        }),
      ]),
    ]);

    const actionsRow = [];
    actionsRow.push(
      ui.segmented({
        key: "gp-diff-mode",
        shrink: false,
        value: mode,
        items: [
          { id: "split", icon: "review-split", label: "分栏", key: "gp-diff-mode-split" },
          { id: "unified", icon: "review-unified", label: "统一", key: "gp-diff-mode-unified" },
        ],
        onChange: (event) => {
          const value = event && event.value;
          if (value === "split" || value === "unified") {
            diffMode.Set(value);
            redraw();
          }
        },
      })
    );
    if (canOpen) {
      actionsRow.push(
        ui.button({
          key: "gp-diff-open",
          text: "用 OpenCode 打开",
          icon: "open-file",
          variant: "neutral",
          size: "small",
          onPress: () => {
            if (!target) return;
            actions
              .openWithOpenCode(env, logic.absolutePath(target.root, target.path), sessionId)
              .then((result) => {
                if (!result.ok) {
                  Toast.Error(
                    "无法用 OpenCode 打开文件",
                    result.message || "当前没有可用的文件打开器，请确认文件存在且当前会话可用。"
                  );
                }
              })
              .catch((cause) => {
                Toast.Error("无法用 OpenCode 打开文件", logic.errorText(cause));
              });
          },
        })
      );
    }
    if (reviewReady && canOpen) {
      actionsRow.push(
        ui.iconButton({
          key: "gp-diff-review",
          icon: "review",
          variant: "ghost-muted",
          size: "small",
          label: "用原生 Review 打开",
          help: "用原生 Review 打开（当前会话仓库的未提交更改）",
          onPress: () => {
            if (!target) return;
            actions.openReview(env, sessionId, target.path);
          },
        })
      );
    }
    actionsRow.push(
      ui.iconButton({
        key: "gp-diff-refresh",
        icon: "refresh",
        variant: "ghost-muted",
        size: "small",
        label: "刷新差异",
        help: "刷新差异",
        disabled: state.refreshing,
        onPress: () => {
          load(tabId, true);
        },
      })
    );

    const header = ui.row(
      {
        key: "gp-diff-head",
        w: "full",
        px: dialog ? 16 : 14,
        py: 10,
        gap: 10,
        align: "center",
        justify: "between",
        wrap: true,
        shrink: false,
      },
      [titleNode, ui.row({ key: "gp-diff-actions", gap: 6, align: "center", wrap: true, shrink: false }, actionsRow)]
    );

    const subChildren = [];
    if (target) {
      subChildren.push(
        ui.row({ key: "gp-diff-repo", gap: 4, align: "center", shrink: true, minW: 0, help: target.root }, [
          ui.icon("folder", { size: 12, color: "icon-weak" }),
          ui.text(logic.repoName(target.root), {
            size: 11,
            color: "text-weak",
            truncate: true,
            shrink: true,
            minW: 0,
          }),
        ]),
        ui.text(logic.sectionTitle(target.section), { size: 11, color: "text-weak", shrink: false })
      );
      if (hasHunks) {
        subChildren.push(
          ui.text(`+${current.additions}`, {
            size: 11,
            color: "status-success",
            tabular: true,
            shrink: false,
            help: "新增行数",
          }),
          ui.text(`−${current.deletions}`, {
            size: 11,
            color: "status-danger",
            tabular: true,
            shrink: false,
            help: "删除行数",
          }),
          ui.text(`${current.oldLabel} → ${current.newLabel}`, {
            size: 11,
            color: "text-weak",
            truncate: true,
            shrink: true,
            minW: 0,
          })
        );
      }
    }
    const subHeader = ui.row(
      {
        key: "gp-diff-sub",
        w: "full",
        px: dialog ? 16 : 14,
        pb: 8,
        gap: 10,
        align: "center",
        wrap: true,
        shrink: false,
      },
      subChildren
    );

    const body = ui.col(
      {
        key: "gp-diff-body-wrap",
        w: "full",
        grow: 1,
        minH: 0,
        px: dialog ? 16 : 12,
        pb: dialog ? 8 : 12,
      },
      [renderBody(view, state, target, tabId, dialog)]
    );

    return ui.col(
      {
        key: "gp-diff-root-" + (dialog ? "dialog" : "panel"),
        w: "full",
        h: "full",
        minH: 0,
        gap: 0,
        fill: "bg-base",
      },
      [header, subHeader, body]
    );
  }

  const panelSpec = {
    id: "diff",
    title: "差异",
    icon: "file-document",
    width: 720,
    launcher: false,
    list(sessionId, open) {
      const tabs = [];
      for (const id of open) {
        const target = logic.decodeDiffTab(id);
        if (!target) continue;
        const name = logic.basename(target.path) || target.path;
        tabs.push({
          instance: id,
          title: `${name} · ${logic.repoName(target.root)}`,
          icon: "file-document",
        });
      }
      return tabs;
    },
    label(view, props) {
      const target = logic.decodeDiffTab(props.instance);
      if (!target) return null;
      const name = logic.basename(target.path) || target.path;
      return ui.row({ key: "gp-diff-tab-label", gap: 4, align: "center" }, [
        ui.icon("file-document", { size: 12 }),
        ui.text(name, { size: 12, truncate: true }),
      ]);
    },
    render(view, props) {
      return renderDiff(view, props.instance, props.sessionId, false, props.active);
    },
  };

  const dialogSpec = {
    id: "diff",
    title: "差异",
    size: "x-large",
    render(view, props) {
      const data = props && props.data ? props.data : {};
      const tabId = typeof data.tabId === "string" ? data.tabId : "";
      const sessionId = typeof data.sessionId === "string" ? data.sessionId : "";
      return ui.col(
        {
          key: "gp-diff-dialog",
          w: "full",
          h: "full",
          minH: 0,
          gap: 0,
          fill: "bg-base",
        },
        [
          ui.dialogHeader({ key: "gp-diff-dialog-header", title: "差异", closeLabel: "关闭", wrapTitle: false }),
          ui.col({ key: "gp-diff-dialog-content", w: "full", grow: 1, minH: 0 }, [
            renderDiff(view, tabId, sessionId, true, true),
          ]),
          ui.divider({ color: "border-weak" }),
          ui.row({ key: "gp-diff-dialog-footer", w: "full", px: 16, py: 10, justify: "end", shrink: false }, [
            ui.button({
              key: "gp-diff-dialog-close",
              text: "关闭",
              variant: "neutral",
              size: "small",
              onPress: () => {
                Dialog.Close();
                redraw();
              },
            }),
          ]),
        ]
      );
    },
  };

  function openDiff(request, sessionId) {
    const session = (sessionId && Sessions.Get(sessionId)) || Sessions.Routed();
    if (!session) {
      Toast.Error("无法查看差异", "请先打开一个会话。");
      return;
    }
    const tabId = logic.encodeDiffTab(request);
    if (Layout.Narrow()) {
      Dialog.Open("diff", { tabId, sessionId: session.id });
      redraw();
      return;
    }
    Layout.OpenPanel("diff", { sessionId: session.id, instance: tabId });
    redraw();
  }

  return {
    panelSpec,
    dialogSpec,
    openDiff,
    poll,
    onAppVisible,
    dispose,
  };
}

module.exports = { createDiff };
