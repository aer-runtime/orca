import type {
  BotProjectChatEnsureParams,
  ProjectBotChatBinding
} from '../../../shared/project-bot/project-bot-context-contract'
import { resolveProjectDefaultBot } from '../../../shared/project-bot/resolve-project-default-bot'
import {
  getDefaultProjectBotBindingsStore,
  type ProjectBotBindingsStore
} from '../../persistence/project-bot-bindings-store'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { startBotSession } from '../bot-chat-session'
import { showBotSessionTab } from '../bot-session-tab-show'
import {
  getDefaultProjectTailSlotRegistry,
  type ProjectTailSlotRegistry
} from './bot-project-tail-slot'

export type EnsureProjectChatResult = {
  projectId: string
  botId: string
  sessionId: string
  created: boolean
}

export type EnsureProjectChatDeps = {
  bindingsStore?: ProjectBotBindingsStore
  tailSlotRegistry?: ProjectTailSlotRegistry
}

/**
 * Idempotently ensures a persistent `(projectId, botId)` side chat in the bot's home
 * (`folder:<bot.folderWorkspaceId>`), never binding `worktreeId` into the session primary key.
 */
export async function ensureProjectChat(
  runtime: OrcaRuntimeService,
  params: BotProjectChatEnsureParams,
  deps: EnsureProjectChatDeps = {}
): Promise<EnsureProjectChatResult> {
  const bindingsStore = deps.bindingsStore ?? getDefaultProjectBotBindingsStore()
  const tailSlotRegistry = deps.tailSlotRegistry ?? getDefaultProjectTailSlotRegistry()
  const store = runtime.requireStore()
  const projects = store.getProjects?.() ?? []
  const project = projects.find((entry) => entry.id === params.projectId) ?? null
  const bots = runtime.bots.list()

  const resolvedBotId =
    params.botId ??
    resolveProjectDefaultBot({
      projectConfig: project?.config ?? null,
      globalDefaultBotId: null,
      bots
    }).botId

  if (!resolvedBotId) {
    throw new Error(`No manager bot available for project ${params.projectId}`)
  }
  const bot = bots.find((entry) => entry.id === resolvedBotId)
  if (!bot) {
    throw new Error(`Bot not found: ${resolvedBotId}`)
  }

  const projectDisplayName = project?.displayName?.trim() || params.projectId
  const syncTailSlot = (sessionId: string): void => {
    tailSlotRegistry.set(sessionId, {
      projectId: params.projectId,
      projectName: projectDisplayName,
      worktree: params.activeWorktreeId ? { worktreeId: params.activeWorktreeId } : null
    })
  }

  const existing = bindingsStore.get(params.projectId, bot.id)
  if (existing) {
    syncTailSlot(existing.sessionId)
    if (params.focus) {
      await showBotSessionTab(runtime, bot, existing.sessionId).catch(() => undefined)
    }
    return {
      projectId: params.projectId,
      botId: bot.id,
      sessionId: existing.sessionId,
      created: false
    }
  }

  const sessionId = await startBotSession(runtime, bot, {
    userConversationName: `[${projectDisplayName}] 总控`,
    actsFor: { actsFor: [] }
  })

  bindingsStore.set({
    projectId: params.projectId,
    botId: bot.id,
    sessionId,
    updatedAt: Date.now()
  })
  syncTailSlot(sessionId)

  if (params.focus) {
    await showBotSessionTab(runtime, bot, sessionId).catch(() => undefined)
  }

  return {
    projectId: params.projectId,
    botId: bot.id,
    sessionId,
    created: true
  }
}

export function listProjectChats(
  projectId: string,
  bindingsStore: ProjectBotBindingsStore = getDefaultProjectBotBindingsStore()
): ProjectBotChatBinding[] {
  return bindingsStore.listByProject(projectId)
}
