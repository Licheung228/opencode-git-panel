/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { Show } from "solid-js"
import { GitPanel } from "./tui-panel"

const PANEL_NAME = "git-panel.status"

export default Plugin.define({
  id: "git-panel-tui",
  setup(context) {
    const unregister = context.ui.slot({
      append: "session.panel",
      render: (panel) => (
        <Show when={panel.name === PANEL_NAME}>
          <GitPanel context={context} panel={panel} />
        </Show>
      ),
    })

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "git-panel.open",
          title: "Git: 打开源代码管理面板",
          description: "查看当前仓库的分支、更改并提交",
          group: "Git",
          palette: true,
          slash: { name: "git" },
          suggested: true,
          run: () => {
            const opened = context.ui.panel.open(PANEL_NAME)
            if (!opened) context.ui.toast.show({ message: "请先打开一个会话，再查看 Git 状态", variant: "warning" })
          },
        },
      ],
    }))

    return unregister
  },
})
