import { runKeyedSerializedOperation } from '../../../shared/concurrency/keyed-serialized-operations'
import type {
  BotProjectChatEnsureParams,
  ProjectBotChatBinding
} from '../../../shared/project-bot/project-bot-context-contract'
import { resolveProjectDefaultBot } from '../../../shared/project-bot/resolve-project-default-bot'
import {
  getDefaultProjectBotBindingsStore,
  type ProjectBotBindingsStore
} from '../../persistence/project-bot-bindings-store'
import { readAgentSessionRecordStore } from '../../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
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
  isSessionAlive?: (sessionId: string) => boolean
  startSession?: (
    runtime: OrcaRuntimeService,
    bot: ReturnType<OrcaRuntimeService['bots']['list']>[number],
    projectDisplayName: string
  ) => Promise<string>
}

const ensureProjectChatQueues = new Map<string, Promise<void>>()

function defaultIsSessionAlive(sessionId: string): boolean {
  const recordStore = readAgentSessionRecordStore()
  return recordStore ? recordStore.getRecord(sessionId) != null : true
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
  await bindingsStore.ready
  const tailSlotRegistry = deps.tailSlotRegistry ?? getDefaultProjectTailSlotRegistry()
  const isSessionAlive = deps.isSessionAlive ?? defaultIsSessionAlive
  const store = runtime.requireStore()
  const projects = store.getProjects?.() ?? []
  const project = projects.find((entry) => entry.id === params.projectId) ?? null
  const bots = runtime.bots.list()

  const resolvedBotId =
    params.botId ??
    resolveProjectDefaultBot({
      projectId: params.projectId,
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
  if (bot.projectId && bot.projectId !== params.projectId) {
    throw new Error(
      `Bot ${bot.id} is bound to project ${bot.projectId} and cannot be opened for project ${params.projectId}`
    )
  }

  const projectDisplayName = project?.displayName?.trim() || params.projectId
  const syncTailSlot = (sessionId: string): void => {
    tailSlotRegistry.set(sessionId, {
      projectId: params.projectId,
      projectName: projectDisplayName,
      worktree: params.activeWorktreeId ? { worktreeId: params.activeWorktreeId } : null
    })
  }

  return runKeyedSerializedOperation(
    ensureProjectChatQueues,
    `${params.projectId}\u0000${bot.id}`,
    async () => {
      const existing = bindingsStore.get(params.projectId, bot.id)
      if (existing) {
        if (isSessionAlive(existing.sessionId)) {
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
        bindingsStore.deleteBySessionId(existing.sessionId)
        tailSlotRegistry.delete(existing.sessionId)
      }

      const sessionId = deps.startSession
        ? await deps.startSession(runtime, bot, projectDisplayName)
        : await startBotSession(runtime, bot, {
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
  )
}

export async function listProjectChats(
  projectId: string,
  bindingsStore: ProjectBotBindingsStore = getDefaultProjectBotBindingsStore()
): Promise<ProjectBotChatBinding[]> {
  await bindingsStore.ready
  return bindingsStore.listByProject(projectId)
}
