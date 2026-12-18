import { Plugin } from "@opencode/plugin"
import { readFileDiff } from "./diff"
import { commitChanges, exploreWorkspace, readStatus, stageChanges, unstageChanges } from "./git"
import { GitRpc } from "./rpc"
import type { GitCommitInput, GitDiffInput, GitExploreInput, GitFileActionInput, GitStatusInput } from "./rpc"

export default Plugin.define({
  id: "git-panel",
  async setup(ctx) {
    const registration = await ctx.rpc.register(GitRpc, {
      status: async (input) => readStatus((input as GitStatusInput).directory),
      explore: async (input) => {
        const { directory, depth, refresh } = input as GitExploreInput
        return exploreWorkspace(directory, depth, { refresh: refresh === true })
      },
      stage: async (input) => {
        const { directory, paths } = input as GitFileActionInput
        return stageChanges(directory, Array.isArray(paths) ? paths : [])
      },
      unstage: async (input) => {
        const { directory, paths } = input as GitFileActionInput
        return unstageChanges(directory, Array.isArray(paths) ? paths : [])
      },
      commit: async (input) => {
        const { directory, message, stageAll } = input as GitCommitInput
        return commitChanges(directory, message, stageAll === true)
      },
      diff: async (input) => {
        const { directory, path: filePath, origPath, section } = input as GitDiffInput
        return readFileDiff({ directory, path: filePath, origPath, section })
      },
    })
    return () => {
      void registration.dispose()
    }
  },
})
