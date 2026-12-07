import type { ProjectConfig } from '../project/project-config-types'

export type ProjectDefaultBotCandidate = {
  id: string
  name: string
  folder?: string
  paused?: boolean
  projectId?: string | null
}

export type ResolveProjectDefaultBotInput = {
  projectId?: string | null
  projectConfig?: Pick<ProjectConfig, 'defaultBotId'> | null
  globalDefaultBotId?: string | null
  bots: readonly ProjectDefaultBotCandidate[]
}

export type ProjectDefaultBotResolution = {
  botId: string | null
  source: 'project' | 'global' | 'concierge-fallback' | 'none'
}

function isAllowedForProject(
  bot: ProjectDefaultBotCandidate,
  targetProjectId?: string | null
): boolean {
  return !bot.projectId || (targetProjectId != null && bot.projectId === targetProjectId)
}

function findActiveBot(
  bots: readonly ProjectDefaultBotCandidate[],
  botId: string | null | undefined,
  targetProjectId?: string | null
): ProjectDefaultBotCandidate | undefined {
  if (!botId) {
    return undefined
  }
  return bots.find((bot) => bot.id === botId && isAllowedForProject(bot, targetProjectId))
}

function findConciergeFallback(
  bots: readonly ProjectDefaultBotCandidate[],
  targetProjectId?: string | null
): ProjectDefaultBotCandidate | undefined {
  const allowed = bots.filter((bot) => isAllowedForProject(bot, targetProjectId))
  const byName = allowed.find(
    (bot) =>
      bot.name.includes('幕僚长') ||
      bot.name.toLowerCase().includes('concierge') ||
      bot.id.toLowerCase().includes('concierge')
  )
  if (byName) {
    return byName
  }
  return allowed.find((bot) => bot.folder === 'bot')
}

/**
 * 4-tier deterministic resolution chain for a project's default manager bot:
 * 1. ProjectConfig.defaultBotId
 * 2. globalDefaultBotId
 * 3. Concierge fallback (`幕僚长` / `concierge` / `folder='bot'`)
 * 4. null
 */
export function resolveProjectDefaultBot(
  input: ResolveProjectDefaultBotInput
): ProjectDefaultBotResolution {
  const fromProject = findActiveBot(input.bots, input.projectConfig?.defaultBotId, input.projectId)
  if (fromProject) {
    return { botId: fromProject.id, source: 'project' }
  }

  const fromGlobal = findActiveBot(input.bots, input.globalDefaultBotId, input.projectId)
  if (fromGlobal) {
    return { botId: fromGlobal.id, source: 'global' }
  }

  const concierge = findConciergeFallback(input.bots, input.projectId)
  if (concierge) {
    return { botId: concierge.id, source: 'concierge-fallback' }
  }

  return { botId: null, source: 'none' }
}

export type ScopedRecentChatItem = {
  id: string
  projectId?: string | null
}

/**
 * Isolates `recentChats` by `projectScope.projectId`:
 * - When the active session has a `projectId`, only chats belonging to that same `projectId`
 *   (or untagged global chats if `includeGlobal` is explicitly true, default false) are visible.
 * - When the active session has no `projectId` (global Home Chat), project-scoped chats are
 *   excluded by default unless `currentProjectId` is null and `excludeScopedFromGlobal` is false.
 */
export function filterRecentChatsByProjectScope<T extends ScopedRecentChatItem>(
  chats: readonly T[],
  currentProjectId: string | null | undefined
): T[] {
  if (!currentProjectId) {
    return chats.filter((chat) => !chat.projectId)
  }
  return chats.filter((chat) => chat.projectId === currentProjectId)
}
