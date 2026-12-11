import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** Cut A: Optional default manager bot attached to ProjectConfig (zero DDL, syncs with Project.config). */
export const ProjectDefaultBotConfigSchema = lazyZodSchema(() =>
  z.object({
    /** When null or omitted, falls back via 4-tier chain: ProjectConfig.defaultBotId -> global -> concierge -> null. */
    defaultBotId: z.string().min(1).max(128).nullable().optional()
  })
)

/** Cut B: Backward-compatible optional project scope on AgentSessionRecord.record_json (keeps session_id UUID PK intact). */
export const SessionProjectScopeSchema = lazyZodSchema(() =>
  z.object({
    projectId: z.string().min(1).max(256),
    /** Optional most-recently-associated repoId for single-repo projects. */
    repoId: z.string().min(1).max(256).optional()
  })
)
export type SessionProjectScope = z.infer<typeof SessionProjectScopeSchema>

/** (projectId, botId) -> persistent side chat sessionId stored in profile-state.db extension domain (zero DDL). */
export const ProjectBotChatBindingSchema = lazyZodSchema(() =>
  z.object({
    projectId: z.string().min(1).max(256),
    botId: z.string().min(1).max(128),
    /** Side chat sessionId (UUID) under the bot's home folder:<bot.folderWorkspaceId>. */
    sessionId: z.string().min(1).max(128),
    updatedAt: z.number().int().nonnegative()
  })
)
export type ProjectBotChatBinding = z.infer<typeof ProjectBotChatBindingSchema>

/** Volatile tail-slot parameter: worktreeId never enters session PK, only injected per-turn in volatile tail. */
export const TurnWorktreeTailSlotSchema = lazyZodSchema(() =>
  z.object({
    worktreeId: z.string().min(1).max(512).nullable(),
    branch: z.string().max(256).nullable().optional(),
    repoPath: z.string().max(1024).nullable().optional()
  })
)
export type TurnWorktreeTailSlot = z.infer<typeof TurnWorktreeTailSlotSchema>

/** RPC params: bots.projectChat.ensure — idempotently get or create a project-scoped manager side chat. */
export const BotProjectChatEnsureParamsSchema = lazyZodSchema(() =>
  z.object({
    projectId: z.string().min(1).max(256),
    /** When omitted, resolved via 4-tier resolveProjectDefaultBot(). */
    botId: z.string().min(1).max(128).optional(),
    /** Optional active worktreeId recorded in volatile tail-slot buffer, never bound as session PK. */
    activeWorktreeId: z.string().min(1).max(512).optional(),
    focus: z.boolean().optional()
  })
)
export type BotProjectChatEnsureParams = z.infer<typeof BotProjectChatEnsureParamsSchema>

/** RPC params: bots.projectChat.listByProject — list project-scoped chat bindings for a project. */
export const BotProjectChatListParamsSchema = lazyZodSchema(() =>
  z.object({
    projectId: z.string().min(1).max(256)
  })
)
export type BotProjectChatListParams = z.infer<typeof BotProjectChatListParamsSchema>

export function isSessionProjectScope(value: unknown): value is SessionProjectScope {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const candidate = value as Record<string, unknown>
  if (
    typeof candidate.projectId !== 'string' ||
    candidate.projectId.length === 0 ||
    candidate.projectId.length > 256
  ) {
    return false
  }
  if (
    candidate.repoId !== undefined &&
    (typeof candidate.repoId !== 'string' ||
      candidate.repoId.length === 0 ||
      candidate.repoId.length > 256)
  ) {
    return false
  }
  return true
}
