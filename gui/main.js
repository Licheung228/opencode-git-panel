"use strict";

const ui = require("@opencode/ui");
const logic = require("./logic");
const actions = require("./actions");

function createMain(env, diffController) {
  const { Sessions, Toast, Menu, Dialog, App, changed, redraw, rpc, editor } = env;
  const state = {
    sessionKey: "",
    sessionId: "",
    directory: "",
    epoch: 0,
    workspace: null,
    error: "",
    busy: "",
    lastJson: "",
    inFlight: null,
    drafts: new Map(),
    collapsed: new Map(),
    selectedRoot: null,
    pickerOpen: true,
    editorOwner: null,
    active: false,
  };
  let disposed = false;
  let appVisible = true;

  function onEditorChanged(text) {
    if (state.editorOwner != null) {
      state.drafts.set(state.editorOwner, String(text == null ? "" : text));
    }
  }

  function bindEditor(root) {
    if (state.editorOwner === root) return;
    if (state.editorOwner != null) {
      state.drafts.set(state.editorOwner, editor.Text());
    }
    state.editorOwner = root;
    const next = state.drafts.get(root) || "";
    editor.SetText(next);
  }

  function clearDraft(root) {
    state.drafts.set(root, "");
    if (state.editorOwner === root) editor.SetText("");
  }

  function resetForSession(sessionId, directory) {
    state.epoch++;
    state.sessionKey = `${sessionId}\u0000${directory}`;
    state.sessionId = sessionId;
    state.directory = directory;
    state.workspace = null;
    state.error = "";
    state.busy = "";
    state.lastJson = "";
    state.inFlight = null;
    state.drafts = new Map();
    state.collapsed = new Map();
    state.selectedRoot = null;
    state.pickerOpen = true;
    state.editorOwner = null;
    try {
      editor.SetText("");
    } catch (cause) {
      // The editor is already gone during disposal.
    }
    refresh(true);
  }

  function applyWorkspace(next) {
    const previous = state.workspace;
    const hadRepos = !!previous && logic.asArray(previous.repos).length > 0;
    state.workspace = next;
    const repos = logic.asArray(next && next.repos);
    const current = state.selectedRoot;
    if (current && repos.some((repo) => repo.root === current)) return;
    if (current === "" && hadRepos) return;
    state.selectedRoot = logic.defaultRoot(next);
  }

  function refresh(force) {
    if (disposed) return Promise.resolve();
    if (state.inFlight) {
      if (!force) return state.inFlight;
      return state.inFlight
        .catch(() => undefined)
        .then(() => refresh(true));
    }
    const myEpoch = state.epoch;
    const dir = state.directory;
    const request = rpc("explore", {
      directory: dir,
      depth: logic.MAX_SCAN_DEPTH,
      refresh: !!force,
    })
      .then((next) => {
        if (disposed || myEpoch !== state.epoch) return;
        if (!next || next.kind === "error") {
          const message = (next && next.error) || "无法读取 Git 状态";
          if (state.error !== message) {
            state.error = message;
            redraw();
          }
          return;
        }
        const hadError = state.error !== "";
        state.error = "";
        const json = JSON.stringify(next);
        let dirty = hadError;
        if (json !== state.lastJson) {
          state.lastJson = json;
          applyWorkspace(next);
          dirty = true;
        }
        if (dirty) redraw();
      })
      .catch((cause) => {
        if (disposed || myEpoch !== state.epoch) return;
        const message = logic.errorText(cause);
        if (state.error !== message) {
          state.error = message;
          redraw();
        }
      })
      .finally(() => {
        if (state.inFlight === request) state.inFlight = null;
      });
    state.inFlight = request;
    return request;
  }

  function poll() {
    if (disposed || !appVisible) return;
    if (!state.active || !state.sessionKey) return;
    if (state.busy) return;
    refresh(false);
  }

  function onAppVisible(visible) {
    appVisible = visible;
    if (!visible || disposed) return;
    if (state.active && !state.busy) refresh(true);
  }

  function dispose() {
    disposed = true;
    state.epoch++;
    state.inFlight = null;
    state.editorOwner = null;
  }

  function findRepo(root) {
    const ws = state.workspace;
    if (!ws) return null;
    for (const repo of logic.asArray(ws.repos)) {
      if (repo.root === root) return repo;
    }
    return null;
  }

  function selectRepo(root) {
    if (state.busy) return;
    if (state.selectedRoot === root) return;
    state.selectedRoot = root;
    redraw();
  }

  async function mutate(label, action) {
    if (state.busy) return false;
    const epoch = state.epoch;
    state.busy = label;
    redraw();
    try {
      const result = await action();
      if (disposed || epoch !== state.epoch) return false;
      if (!result || !result.ok) {
        Toast.Error("操作失败", (result && result.error) || "Git 操作失败");
        return false;
      }
      await refresh(true);
      return true;
    } catch (cause) {
      if (!disposed && epoch === state.epoch) {
        Toast.Error("操作失败", logic.errorText(cause));
      }
      return false;
    } finally {
      if (!disposed && epoch === state.epoch) {
        state.busy = "";
        redraw();
      }
    }
  }

  function stageFile(root, file) {
    mutate(`正在暂存 ${logic.basename(file.path)}…`, () =>
      rpc("stage", { directory: root, paths: [file.path] })
    );
  }

  function unstageFile(root, file) {
    mutate(`正在取消暂存 ${logic.basename(file.path)}…`, () =>
      rpc("unstage", { directory: root, paths: logic.unstagePaths([file]) })
    );
  }

  function stageSection(root, files) {
    if (!files || files.length === 0) return;
    mutate("正在暂存更改…", () =>
      rpc("stage", { directory: root, paths: files.map((file) => file.path) })
    );
  }

  function unstageSection(root, files) {
    if (!files || files.length === 0) return;
    mutate("正在取消暂存…", () =>
      rpc("unstage", { directory: root, paths: logic.unstagePaths(files) })
    );
  }

  async function commitChanges(root) {
    if (state.busy) return;
    const repo = findRepo(root || state.selectedRoot);
    if (!repo || !repo.status || repo.status.kind !== "repo") return;
    const actualRoot = repo.root;
    const epoch = state.epoch;
    const current = repo.status;
    let text = state.editorOwner === actualRoot ? editor.Text() : state.drafts.get(actualRoot) || "";
    text = String(text == null ? "" : text).trim();
    if (!text) {
      Toast.Error("无法提交", "请先输入提交信息");
      if (state.editorOwner === actualRoot) {
        try {
          editor.Focus();
        } catch (cause) {
          // Focusing is best effort; the message was already shown.
        }
      }
      return;
    }
    const count = logic.totalChanges(current);
    if (count === 0) {
      Toast.Show({ title: "没有可提交的更改", variant: "default" });
      return;
    }
    let stageAllFirst = false;
    if (logic.asArray(current.staged).length === 0) {
      let confirmed = false;
      try {
        confirmed = await Dialog.ConfirmAsync({
          title: "提交更改",
          body: `仓库“${logic.repoName(actualRoot)}”当前没有暂存的文件。是否先暂存全部 ${count} 项更改，再一起提交？`,
          confirmLabel: "全部暂存并提交",
          cancelLabel: "取消",
        });
      } catch (cause) {
        Toast.Error("提交失败", logic.errorText(cause));
        return;
      }
      if (!confirmed || disposed || epoch !== state.epoch) return;
      stageAllFirst = true;
    }
    state.busy = "commit";
    redraw();
    try {
      const result = await rpc("commit", {
        directory: actualRoot,
        message: text,
        stageAll: stageAllFirst,
      });
      if (disposed || epoch !== state.epoch) return;
      if (!result || !result.ok) {
        Toast.Error("提交失败", (result && result.error) || "git commit 失败");
        return;
      }
      clearDraft(actualRoot);
      const name = logic.repoName(actualRoot);
      Toast.Success(
        "提交成功",
        result.hash ? `${name} · ${result.hash} · ${result.subject}` : `${name} · ${result.subject}`
      );
      await refresh(true);
    } catch (cause) {
      if (!disposed && epoch === state.epoch) {
        Toast.Error("提交失败", logic.errorText(cause));
      }
    } finally {
      if (!disposed && epoch === state.epoch) {
        state.busy = "";
        redraw();
      }
    }
  }

  function sectionStateKey(root, key) {
    return `${root}\u0000${key}`;
  }

  function toggleSection(root, key) {
    const id = sectionStateKey(root, key);
    state.collapsed.set(id, !state.collapsed.get(id));
    redraw();
  }

  function isCollapsed(root, key) {
    return state.collapsed.get(sectionStateKey(root, key)) === true;
  }

  function statusColors(letter) {
    const tone = logic.statusTone(letter);
    if (tone === "success") return { fill: "status-success-bg", color: "status-success" };
    if (tone === "warning") return { fill: "status-warning-bg", color: "status-warning" };
    if (tone === "danger") return { fill: "status-danger-bg", color: "status-danger" };
    if (tone === "info") return { fill: "status-info-bg", color: "status-info" };
    return { fill: "surface-2", color: "text-weak" };
  }

  async function openContextMenu(event, request, anchorKey) {
    const snapshot = { root: request.root, section: request.section, file: request.file };
    const session = Sessions.Get(state.sessionId) || Sessions.Routed();
    const openable = actions.fileOpenable(snapshot.file);
    const reviewReady = actions.reviewAvailable(env, snapshot.root, session);
    const items = [
      { id: "diff", title: "查看差异", icon: "code-lines" },
      { id: "open", title: "用 OpenCode 打开文件", icon: "open-file", enabled: openable },
      { id: "launch", title: "用系统默认应用打开", icon: "arrow-up-right", enabled: openable },
      { id: "reveal", title: actions.platformRevealLabel(App.Platform), icon: "folder" },
      { id: "copy", title: "复制路径", icon: "copy" },
    ];
    if (reviewReady) {
      items.push({ kind: "separator" });
      items.push({ id: "review", title: "用原生 Review 打开", icon: "review", enabled: openable });
    }
    const spec = {
      items,
      label: `${logic.displayPath(snapshot.file)} 的操作`,
      minWidth: 210,
    };
    if (event && typeof event.x === "number" && typeof event.y === "number") {
      spec.x = event.x;
      spec.y = event.y;
    } else {
      spec.anchorKey = anchorKey;
    }
    let picked = null;
    try {
      picked = await Menu.OpenAsync(spec);
    } catch (cause) {
      Toast.Error("无法打开菜单", logic.errorText(cause));
      return;
    }
    if (!picked) return;
    if (picked === "diff") {
      diffController.openDiff(snapshot, state.sessionId);
      return;
    }
    try {
      await actions.runFileAction(env, snapshot, picked, state.sessionId);
    } catch (cause) {
      Toast.Error("操作失败", logic.errorText(cause));
    }
  }

  function renderCentered(key, children, fillRoot) {
    const props = {
      key,
      w: "full",
      align: "center",
      justify: "center",
      gap: 8,
      pad: 24,
    };
    if (fillRoot) {
      props.h = "full";
      props.fill = "bg-base";
    } else {
      props.grow = 1;
      props.minH = 0;
    }
    return ui.col(props, children);
  }

  function renderFileRow(root, section, file) {
    const encodedRoot = encodeURIComponent(root);
    const encodedPath = encodeURIComponent(file.path);
    const frameKey = `gp-file-main:${encodedRoot}:${section}:${encodedPath}`;
    const letter = logic.statusLetter(file);
    const colors = statusColors(letter);
    const full = logic.displayPath(file);
    const parent = logic.dirname(file.path);
    const dirText = file.origPath ? `← ${file.origPath}` : parent ? `${parent}/` : "";
    const isStaged = section === "staged";
    const isConflict = section === "conflicts";
    const actionLabel = isStaged ? "取消暂存" : isConflict ? "标记为已解决" : "暂存";
    const actionIcon = isStaged ? "minus" : isConflict ? "check" : "plus";
    const request = { root, section, file };

    const mainNode = ui.frame(
      {
        key: frameKey,
        direction: "row",
        grow: 1,
        shrink: true,
        minW: 0,
        minH: 32,
        px: 4,
        py: 3,
        gap: 6,
        align: "center",
        radius: 4,
        cursor: "pointer",
        hover: "surface-hover",
        focusable: true,
        role: "button",
        label: `查看 ${full} 的差异`,
        help: `${full}\n点击查看差异 · 右键更多操作`,
        keys: ["shift+F10"],
        onKey: () => {
          openContextMenu(null, request, frameKey);
        },
        onContextMenu: (event) => {
          openContextMenu(event, request, frameKey);
        },
        onPress: () => {
          diffController.openDiff(request, state.sessionId);
        },
      },
      [
        ui.frame(
          {
            key: `${frameKey}:status`,
            w: 20,
            h: 20,
            align: "center",
            justify: "center",
            radius: 4,
            fill: colors.fill,
            shrink: false,
            help: logic.statusLabel(file),
          },
          [ui.text(letter, { size: 11, weight: "semibold", color: colors.color, textAlign: "center" })]
        ),
        ui.text(logic.basename(file.path), {
          size: 13,
          color: "text-base",
          truncate: true,
          shrink: true,
          minW: 0,
        }),
        ui.text(dirText, {
          size: 11,
          color: "text-weak",
          truncate: true,
          shrink: true,
          grow: 1,
          minW: 0,
        }),
      ]
    );

    const actionButton = ui.iconButton({
      key: `${frameKey}:action`,
      icon: actionIcon,
      variant: "ghost-muted",
      size: "small",
      label: actionLabel,
      help: actionLabel,
      disabled: state.busy !== "",
      onPress: () => {
        if (isStaged) unstageFile(root, file);
        else stageFile(root, file);
      },
    });

    return ui.frame(
      {
        key: `gp-file-row:${encodedRoot}:${section}:${encodedPath}`,
        direction: "row",
        w: "full",
        px: 4,
        gap: 2,
        align: "center",
        radius: 4,
        hover: "surface-hover",
      },
      [mainNode, actionButton]
    );
  }

  function renderSection(root, section) {
    const collapsed = isCollapsed(root, section.key);
    const encodedRoot = encodeURIComponent(root);
    const toggleKey = `gp-section-toggle:${encodedRoot}:${section.key}`;
    const headChildren = [
      ui.frame(
        {
          key: toggleKey,
          direction: "row",
          grow: 1,
          minW: 0,
          gap: 6,
          align: "center",
          px: 4,
          py: 4,
          radius: 4,
          hover: "surface-hover",
          focusable: true,
          role: "button",
          cursor: "pointer",
          label: `${collapsed ? "展开" : "折叠"}${section.title}`,
          onPress: () => {
            toggleSection(root, section.key);
          },
        },
        [
          ui.icon(collapsed ? "chevron-right" : "chevron-down", { size: 12, color: "icon-weak" }),
          ui.text(section.title, {
            size: 12,
            weight: "medium",
            color: "text-base",
            truncate: true,
            shrink: true,
            minW: 0,
          }),
          ui.frame(
            {
              key: `${toggleKey}:count`,
              px: 5,
              py: 1,
              radius: 8,
              fill: "surface-2",
              shrink: false,
            },
            [ui.text(String(section.files.length), { size: 10, color: "text-weak", tabular: true })]
          ),
        ]
      ),
    ];

    if (section.key === "staged") {
      headChildren.push(
        ui.iconButton({
          key: `${toggleKey}:action`,
          icon: "minus",
          variant: "ghost-muted",
          size: "small",
          label: "全部取消暂存",
          help: "全部取消暂存",
          disabled: state.busy !== "",
          onPress: () => {
            unstageSection(root, section.files);
          },
        })
      );
    } else if (section.key === "changes" || section.key === "untracked") {
      headChildren.push(
        ui.iconButton({
          key: `${toggleKey}:action`,
          icon: "plus",
          variant: "ghost-muted",
          size: "small",
          label: "全部暂存",
          help: "全部暂存",
          disabled: state.busy !== "",
          onPress: () => {
            stageSection(root, section.files);
          },
        })
      );
    }

    const children = [
      ui.row(
        {
          key: `gp-section-head:${encodedRoot}:${section.key}`,
          w: "full",
          px: 4,
          gap: 4,
          align: "center",
        },
        headChildren
      ),
    ];
    if (!collapsed) {
      for (const file of section.files) {
        children.push(renderFileRow(root, section.key, file));
      }
    }
    return ui.col(
      {
        key: `gp-section:${encodedRoot}:${section.key}`,
        w: "full",
        gap: 1,
        shrink: false,
      },
      children
    );
  }

  function renderRepoRow(repo, selected) {
    const status = repo.status || {};
    const ok = status.kind === "repo";
    const count = logic.totalChanges(status);
    const name = logic.repoName(repo.root);

    const line1 = [
      ui.text(name, {
        size: 13,
        weight: "semibold",
        color: "text-strong",
        truncate: true,
        shrink: true,
        minW: 0,
      }),
    ];
    if (ok) {
      line1.push(
        ui.row({ key: "gp-repo-branch", gap: 3, align: "center", shrink: true, minW: 0 }, [
          ui.icon("branch", { size: 11, color: "icon-weak" }),
          ui.text(logic.branchLabel(status), {
            size: 11,
            color: "text-weak",
            truncate: true,
            shrink: true,
            minW: 0,
          }),
        ])
      );
      if (count === 0) {
        line1.push(ui.pill({ key: "gp-repo-clean", text: "干净", icon: "check", tone: "success", shrink: false }));
      } else {
        line1.push(ui.pill({ key: "gp-repo-dirty", text: `${count} 项更改`, tone: "warning", shrink: false }));
      }
    } else {
      line1.push(ui.pill({ key: "gp-repo-error", text: "读取失败", tone: "danger", shrink: false }));
    }

    const line2 = [
      ui.text(logic.repoLocation(repo), {
        size: 11,
        color: "text-weak",
        truncate: true,
        shrink: true,
        minW: 0,
      }),
    ];
    if (ok) {
      if (status.ahead > 0) {
        line2.push(
          ui.pill({
            key: "gp-repo-ahead",
            text: `↑${status.ahead}`,
            tone: "success",
            shrink: false,
            help: `领先上游 ${status.ahead} 个提交`,
          })
        );
      }
      if (status.behind > 0) {
        line2.push(
          ui.pill({
            key: "gp-repo-behind",
            text: `↓${status.behind}`,
            tone: "warning",
            shrink: false,
            help: `落后上游 ${status.behind} 个提交`,
          })
        );
      }
      if (status.operation) {
        line2.push(
          ui.pill({
            key: "gp-repo-op",
            text: logic.operationLabel(status.operation),
            tone: "warning",
            shrink: false,
          })
        );
      }
      if (status.unborn) {
        line2.push(ui.pill({ key: "gp-repo-unborn", text: "尚无提交", shrink: false }));
      }
    }

    return ui.frame(
      {
        key: `gp-repo:${encodeURIComponent(repo.root)}`,
        w: "full",
        direction: "col",
        gap: 2,
        px: 10,
        py: 7,
        radius: 6,
        focusable: true,
        role: "button",
        selected,
        fill: selected ? "surface-selected" : undefined,
        hover: "surface-hover",
        cursor: state.busy ? "not-allowed" : "pointer",
        label: `选择仓库 ${name}，${logic.repoSummary(status)}`,
        help: repo.root,
        onPress: () => {
          selectRepo(repo.root);
        },
      },
      [
        ui.row({ key: "gp-repo-line1", w: "full", gap: 6, align: "center", wrap: true }, line1),
        ui.row({ key: "gp-repo-line2", w: "full", gap: 6, align: "center", wrap: true }, line2),
      ]
    );
  }

  function renderRepoPicker(repos, active) {
    const open = state.pickerOpen;
    const headChildren = [
      ui.icon(open ? "chevron-down" : "chevron-right", { size: 12, color: "icon-weak" }),
      ui.text("仓库", { size: 12, weight: "medium", color: "text-base", shrink: false }),
      ui.frame(
        { key: "gp-picker-count", px: 5, py: 1, radius: 8, fill: "surface-2", shrink: false },
        [ui.text(String(repos.length), { size: 10, color: "text-weak", tabular: true })]
      ),
      ui.spacer(),
    ];
    if (active) {
      headChildren.push(
        ui.text(`当前 ${logic.repoName(active.root)}`, {
          size: 11,
          color: "text-weak",
          truncate: true,
          shrink: true,
          minW: 0,
        })
      );
    }
    const head = ui.frame(
      {
        key: "gp-picker-head",
        direction: "row",
        w: "full",
        px: 8,
        py: 6,
        gap: 6,
        align: "center",
        radius: 6,
        hover: "surface-hover",
        focusable: true,
        role: "button",
        cursor: "pointer",
        label: `仓库列表，共 ${repos.length} 个仓库，${open ? "点击折叠" : "点击展开"}`,
        onPress: () => {
          state.pickerOpen = !state.pickerOpen;
          redraw();
        },
      },
      headChildren
    );
    const children = [head];
    if (open) {
      const rows = [];
      for (const repo of repos) {
        rows.push(renderRepoRow(repo, !!active && active.root === repo.root));
      }
      children.push(
        ui.col({ key: "gp-picker-list", w: "full", gap: 2, role: "group", label: "发现的仓库" }, rows)
      );
    }
    return ui.col({ key: "gp-picker", w: "full", px: 8, pt: 6, pb: 2, gap: 4, shrink: false }, children);
  }

  function renderBranchHeader(status) {
    const branch = logic.branchLabel(status);
    const children = [
      ui.icon("branch", { size: 14, color: "icon-base" }),
      ui.text(branch, {
        size: 13,
        weight: "semibold",
        color: "text-strong",
        truncate: true,
        shrink: true,
        minW: 0,
        help: branch,
      }),
    ];
    if (status.ahead > 0) {
      children.push(
        ui.pill({
          key: "gp-branch-ahead",
          text: `↑${status.ahead}`,
          tone: "success",
          shrink: false,
          help: `领先上游 ${status.ahead} 个提交`,
        })
      );
    }
    if (status.behind > 0) {
      children.push(
        ui.pill({
          key: "gp-branch-behind",
          text: `↓${status.behind}`,
          tone: "warning",
          shrink: false,
          help: `落后上游 ${status.behind} 个提交`,
        })
      );
    }
    if (status.operation) {
      children.push(
        ui.pill({
          key: "gp-branch-op",
          text: logic.operationLabel(status.operation),
          tone: "warning",
          shrink: false,
        })
      );
    }
    if (status.unborn) {
      children.push(ui.pill({ key: "gp-branch-unborn", text: "尚无提交", shrink: false }));
    }
    return ui.row(
      { key: "gp-branch-header", w: "full", px: 12, py: 8, gap: 6, align: "center", wrap: true },
      children
    );
  }

  function renderCommitArea(view, root, status) {
    bindEditor(root);
    const hint = logic.commitHint(status);
    const hasStaged = logic.asArray(status.staged).length > 0;
    const encodedRoot = encodeURIComponent(root);
    const fieldKey = `gp-commit-field-${encodedRoot}`;
    const fieldNode = ui.field({
      key: fieldKey,
      editor,
      placeholder: "输入提交信息…",
      multiline: true,
      w: "full",
      h: 72,
      onSubmit: () => {
        commitChanges(root);
      },
    });
    const children = [fieldNode];
    children.push(
      ui.row(
        {
          key: `gp-commit-row-${encodedRoot}`,
          w: "full",
          gap: 8,
          align: "center",
        },
        [
          ui.text(hint, {
            size: 11,
            color: hasStaged ? "status-success" : "text-weak",
            truncate: true,
            shrink: true,
            grow: 1,
            minW: 0,
            help: hint,
          }),
          ui.button({
            key: `gp-commit-button-${encodedRoot}`,
            text: "提交",
            variant: "contrast",
            size: "small",
            loading: state.busy === "commit",
            disabled: state.busy !== "",
            onPress: () => {
              commitChanges(root);
            },
          }),
        ]
      )
    );
    return ui.col(
      { key: `gp-commit-${encodedRoot}`, w: "full", px: 12, pb: 8, gap: 6, shrink: false },
      children
    );
  }

  function renderFooter(ws, repos, active) {
    let left;
    let right;
    let help;
    if (active) {
      left = repos.length > 1 ? logic.repoFooterLabel(active) : active.root;
      right = `${logic.totalChanges(active.status)} 项更改`;
      help = active.root;
    } else {
      left = (ws && ws.directory) || state.directory;
      right = ws ? `已探查 ${ws.depth} 层` : "";
      help = left;
    }
    return ui.col({ key: "gp-footer-wrap", w: "full", shrink: false }, [
      ui.divider({ color: "border-weak" }),
      ui.row(
        {
          key: "gp-footer",
          w: "full",
          px: 12,
          py: 8,
          gap: 8,
          align: "center",
          justify: "between",
        },
        [
          ui.text(left, {
            size: 11,
            color: "text-weak",
            mono: true,
            truncate: true,
            shrink: true,
            minW: 0,
            help,
          }),
          ui.text(right, {
            size: 11,
            color: "text-weak",
            tabular: true,
            shrink: false,
          }),
        ]
      ),
    ]);
  }

  function renderNoRepos(ws) {
    return renderCentered(
      "gp-empty",
      [
        ui.icon("info", { size: 30, color: "icon-weak" }),
        ui.text("未发现 Git 仓库", { size: 15, weight: "semibold", color: "text-strong", textAlign: "center" }),
        ui.text((ws && ws.directory) || state.directory, {
          size: 11,
          mono: true,
          color: "text-weak",
          wrap: true,
          textAlign: "center",
          selectable: true,
          maxW: 360,
        }),
        ui.text(`已探查当前目录及下级 ${ws.depth} 层子目录，共检查 ${ws.scanned} 个子目录。`, {
          size: 12,
          color: "text-weak",
          wrap: true,
          textAlign: "center",
          maxW: 360,
        }),
        ui.text("子文件夹包含 .git 时会自动列在这里；可点击刷新重试。", {
          size: 12,
          color: "text-weak",
          wrap: true,
          textAlign: "center",
          maxW: 360,
        }),
      ],
      false
    );
  }

  function render(view, props) {
    const sessionId = props && props.sessionId ? String(props.sessionId) : "";
    const directory = props && props.directory ? String(props.directory) : "";
    const sessionKey = `${sessionId}\u0000${directory}`;
    if (state.sessionKey !== sessionKey) {
      resetForSession(sessionId, directory);
    }
    const wasActive = state.active;
    state.active = !!(props && props.active !== false);
    if (state.active && !wasActive && state.workspace) {
      setTimeout(() => {
        if (!disposed && state.active && !state.busy) refresh(false);
      }, 0);
    }

    const ws = state.workspace;
    if (!ws) {
      if (state.error) {
        return renderCentered(
          "gp-main-root",
          [
            ui.icon("circle-exclamation", { size: 30, color: "status-danger" }),
            ui.text("无法读取 Git 状态", { size: 15, weight: "semibold", color: "text-strong", textAlign: "center" }),
            ui.text(state.error, {
              size: 12,
              color: "text-weak",
              wrap: true,
              textAlign: "center",
              maxW: 360,
            }),
            ui.button({
              key: "gp-top-retry",
              text: "重试",
              variant: "neutral",
              size: "small",
              onPress: () => {
                refresh(true);
              },
            }),
          ],
          true
        );
      }
      return renderCentered(
        "gp-main-root",
        [ui.loader({ size: 24 }), ui.text("正在探查 Git 仓库…", { size: 12, color: "text-weak" })],
        true
      );
    }

    const repos = logic.asArray(ws.repos);
    let active = null;
    if (state.selectedRoot) {
      for (const repo of repos) {
        if (repo.root === state.selectedRoot) {
          active = repo;
          break;
        }
      }
    }

    const rootChildren = [];
    rootChildren.push(
      ui.row(
        {
          key: "gp-toolbar",
          w: "full",
          px: 8,
          py: 6,
          align: "center",
          justify: "end",
          shrink: false,
        },
        [
          ui.iconButton({
            key: "gp-refresh",
            icon: "refresh",
            variant: "ghost-muted",
            size: "small",
            label: "刷新",
            help: "刷新",
            disabled: state.busy !== "",
            onPress: () => {
              refresh(true);
            },
          }),
        ]
      )
    );

    if (state.error) {
      rootChildren.push(
        ui.frame(
          {
            key: "gp-banner",
            w: "full",
            mx: 10,
            mb: 6,
            px: 10,
            py: 6,
            radius: 6,
            fill: "status-danger-bg",
            role: "alert",
            shrink: false,
          },
          [ui.text(state.error, { size: 12, color: "status-danger", wrap: true })]
        )
      );
    }

    if (repos.length === 0) {
      rootChildren.push(renderNoRepos(ws));
    } else {
      if (repos.length > 1) {
        rootChildren.push(renderRepoPicker(repos, active));
      }
      if (!active) {
        rootChildren.push(
          renderCentered(
            "gp-no-selection",
            [ui.text("请选择一个仓库查看状态", { size: 12, color: "text-weak", textAlign: "center" })],
            false
          )
        );
      } else if (!active.status || active.status.kind !== "repo") {
        rootChildren.push(
          renderCentered(
            "gp-repo-error",
            [
              ui.icon("circle-exclamation", { size: 30, color: "status-danger" }),
              ui.text("无法读取 Git 状态", { size: 15, weight: "semibold", color: "text-strong", textAlign: "center" }),
              ui.text((active.status && active.status.error) || "未知错误", {
                size: 12,
                color: "text-weak",
                wrap: true,
                textAlign: "center",
                maxW: 360,
              }),
              ui.button({
                key: "gp-repo-retry",
                text: "重试",
                variant: "neutral",
                size: "small",
                onPress: () => {
                  refresh(true);
                },
              }),
            ],
            false
          )
        );
      } else {
        rootChildren.push(renderBranchHeader(active.status));
        rootChildren.push(renderCommitArea(view, active.root, active.status));
        const sections = logic.sectionsOf(active.status).filter((section) => section.files.length > 0);
        if (sections.length === 0) {
          const cleanChildren = [
            ui.icon("circle-check", { size: 30, color: "status-success" }),
            ui.text("工作区干净", { size: 15, weight: "semibold", color: "text-strong", textAlign: "center" }),
            ui.text("没有需要提交的更改", { size: 12, color: "text-weak", textAlign: "center" }),
          ];
          if (active.status.unborn) {
            cleanChildren.push(
              ui.text("当前分支还没有任何提交，暂存文件后即可创建首次提交。", {
                size: 12,
                color: "text-weak",
                wrap: true,
                textAlign: "center",
                maxW: 320,
              })
            );
          }
          rootChildren.push(renderCentered("gp-clean", cleanChildren, false));
        } else {
          const sectionNodes = [];
          for (const section of sections) {
            sectionNodes.push(renderSection(active.root, section));
          }
          rootChildren.push(
            ui.col(
              {
                key: "gp-list",
                w: "full",
                grow: 1,
                minH: 0,
                scrollY: true,
                px: 8,
                pb: 8,
                gap: 2,
              },
              sectionNodes
            )
          );
        }
      }
    }

    rootChildren.push(renderFooter(ws, repos, active));
    return ui.col(
      {
        key: "gp-main-root",
        w: "full",
        h: "full",
        minH: 0,
        gap: 0,
        fill: "bg-base",
      },
      rootChildren
    );
  }

  editor.Changed.Connect(onEditorChanged);

  const panelSpec = {
    id: "main",
    title: "Git",
    description: "探查当前目录及子文件夹中的 Git 仓库，查看分支、更改并提交",
    icon: "branch",
    width: 340,
    launcher: false,
    mobile: { title: "Git", order: 50, kind: "menu", icon: "branch", cached: true },
    render(view, props) {
      return render(view, props);
    },
  };

  return {
    panelSpec,
    poll,
    onAppVisible,
    dispose,
  };
}

module.exports = { createMain };
