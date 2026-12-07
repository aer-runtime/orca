import { createHash } from 'node:crypto'
import type { TurnWorktreeTailSlot } from '../../../shared/project-bot/project-bot-context-contract'
import { getDefaultProjectBotBindingsStore } from '../../persistence/project-bot-bindings-store'

export type ProjectTailSlotState = {
  projectId: string
  projectName: string
  worktree?: TurnWorktreeTailSlot | null
}

export type FormattedProjectTailSlot = {
  key: string
  text: string
}

function sanitizeTailText(value: string): string {
  let out = ''
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    out += code < 32 || code === 127 ? ' ' : value[i]
  }
  return out.replace(/\s+/g, ' ').trim()
}

export function projectMemoryShardRelativePath(projectId: string): string {
  const cleaned = sanitizeTailText(projectId)
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/^[._-]+/, '')
  const safeId = cleaned.length > 0 ? cleaned : 'default'
  return `memory/projects/${safeId}.md`
}

/**
 * Formats the volatile project & worktree tail slot injected per-turn via `bot-turn-context.ts`
 * without ever mutating `bot-preamble.ts` (preserving KV-Cache prefix).
 */
export function formatProjectTailSlot(state: ProjectTailSlotState): FormattedProjectTailSlot {
  const safeProjectId = sanitizeTailText(state.projectId) || 'default'
  const safeProjectName = sanitizeTailText(state.projectName) || safeProjectId
  const shardPath = projectMemoryShardRelativePath(state.projectId)
  const lines = [`[Project Scope: ${safeProjectName} (id: ${safeProjectId})]`]
  if (state.worktree?.worktreeId) {
    const safeWorktreeId = sanitizeTailText(state.worktree.worktreeId)
    const safeBranch = state.worktree.branch ? sanitizeTailText(state.worktree.branch) : ''
    const safeRepoPath = state.worktree.repoPath ? sanitizeTailText(state.worktree.repoPath) : ''
    const details = [
      `id: ${safeWorktreeId}`,
      ...(safeBranch ? [`branch: ${safeBranch}`] : []),
      ...(safeRepoPath ? [`path: ${safeRepoPath}`] : [])
    ].join(', ')
    lines.push(`[Active Worktree: ${details}]`)
  }
  lines.push(`[Project Memory Shard: ${shardPath}]`)
  const text = lines.join('\n')
  const key = createHash('sha256').update(text).digest('hex').slice(0, 16)
  return { key, text }
}

export class ProjectTailSlotRegistry {
  private readonly slots = new Map<string, ProjectTailSlotState>()

  set(sessionId: string, state: ProjectTailSlotState): void {
    this.slots.set(sessionId, state)
  }

  get(sessionId: string): ProjectTailSlotState | undefined {
    return this.slots.get(sessionId)
  }

  delete(sessionId: string): void {
    this.slots.delete(sessionId)
  }

  ensureFallback(
    sessionId: string,
    projectId: string,
    projectName?: string | null
  ): FormattedProjectTailSlot {
    const existing = this.slots.get(sessionId)
    if (existing) {
      return formatProjectTailSlot(existing)
    }
    const state: ProjectTailSlotState = {
      projectId,
      projectName: projectName?.trim() || projectId,
      worktree: null
    }
    this.slots.set(sessionId, state)
    return formatProjectTailSlot(state)
  }

  setWorktree(sessionId: string, worktree: TurnWorktreeTailSlot | null): void {
    const current = this.slots.get(sessionId)
    if (!current) {
      return
    }
    this.slots.set(sessionId, { ...current, worktree })
  }

  /**
   * Called when a worktree is deleted: clears only the volatile worktree reference from any
   * project side chat's tail slot without closing or killing the project side chat.
   */
  invalidateWorktree(worktreeId: string): number {
    let cleared = 0
    for (const [sessionId, state] of this.slots.entries()) {
      if (state.worktree?.worktreeId === worktreeId) {
        this.slots.set(sessionId, { ...state, worktree: null })
        cleared += 1
      }
    }
    return cleared
  }

  readFormatted(sessionId: string): FormattedProjectTailSlot | null {
    const state = this.slots.get(sessionId)
    return state ? formatProjectTailSlot(state) : null
  }
}

let defaultRegistry: ProjectTailSlotRegistry | null = null

export function getDefaultProjectTailSlotRegistry(): ProjectTailSlotRegistry {
  if (!defaultRegistry) {
    defaultRegistry = new ProjectTailSlotRegistry()
  }
  return defaultRegistry
}

export function readOrRestoreProjectTailSlot(
  sessionId: string,
  getProjects: () => readonly { id: string; displayName?: string | null }[],
  findPersistedProjectId: (sessionId: string) => string | null = (id) =>
    getDefaultProjectBotBindingsStore().findProjectIdBySessionId(id)
): FormattedProjectTailSlot | null {
  const registry = getDefaultProjectTailSlotRegistry()
  const existing = registry.readFormatted(sessionId)
  if (existing) {
    return existing
  }
  const persistedProjectId = findPersistedProjectId(sessionId)
  if (!persistedProjectId) {
    return null
  }
  const projectName =
    getProjects().find((entry) => entry.id === persistedProjectId)?.displayName ?? null
  return registry.ensureFallback(sessionId, persistedProjectId, projectName)
}

export function createProjectTailSlotReader(
  getStore: () => { getProjects?: () => readonly { id: string; displayName?: string | null }[] }
): (sessionId: string) => FormattedProjectTailSlot | null {
  return (sessionId) =>
    readOrRestoreProjectTailSlot(sessionId, () => getStore().getProjects?.() ?? [])
}
