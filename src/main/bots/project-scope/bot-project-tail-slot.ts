import { createHash } from 'node:crypto'
import type { TurnWorktreeTailSlot } from '../../../shared/project-bot/project-bot-context-contract'

export type ProjectTailSlotState = {
  projectId: string
  projectName: string
  worktree?: TurnWorktreeTailSlot | null
}

export type FormattedProjectTailSlot = {
  key: string
  text: string
}

export function projectMemoryShardRelativePath(projectId: string): string {
  const safeId = projectId.replace(/[^A-Za-z0-9._-]/g, '_')
  return `memory/projects/${safeId}.md`
}

/**
 * Formats the volatile project & worktree tail slot injected per-turn via `bot-turn-context.ts`
 * without ever mutating `bot-preamble.ts` (preserving KV-Cache prefix).
 */
export function formatProjectTailSlot(state: ProjectTailSlotState): FormattedProjectTailSlot {
  const shardPath = projectMemoryShardRelativePath(state.projectId)
  const lines = [`[Project Scope: ${state.projectName} (id: ${state.projectId})]`]
  if (state.worktree?.worktreeId) {
    const details = [
      `id: ${state.worktree.worktreeId}`,
      ...(state.worktree.branch ? [`branch: ${state.worktree.branch}`] : []),
      ...(state.worktree.repoPath ? [`path: ${state.worktree.repoPath}`] : [])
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
