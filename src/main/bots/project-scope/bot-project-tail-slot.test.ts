import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createProjectBotBindingsStore } from '../../persistence/project-bot-bindings-store'
import {
  formatProjectTailSlot,
  projectMemoryShardRelativePath,
  ProjectTailSlotRegistry
} from './bot-project-tail-slot'

describe('ProjectTailSlotRegistry & ProjectBotBindingsStore', () => {
  it('formats project tail slot with worktree and sharded memory path', () => {
    const formatted = formatProjectTailSlot({
      projectId: 'proj/orca-studio',
      projectName: 'Orca Studio',
      worktree: {
        worktreeId: 'wt-1',
        branch: 'feat/project-bot-context',
        repoPath: 'C:/repo/wt-1'
      }
    })
    expect(formatted.text).toContain('[Project Scope: Orca Studio (id: proj/orca-studio)]')
    expect(formatted.text).toContain(
      '[Active Worktree: id: wt-1, branch: feat/project-bot-context, path: C:/repo/wt-1]'
    )
    expect(formatted.text).toContain('[Project Memory Shard: memory/projects/proj_orca-studio.md]')
    expect(projectMemoryShardRelativePath('proj/orca-studio')).toBe(
      'memory/projects/proj_orca-studio.md'
    )
  })

  it('clears volatile worktree reference on worktree deletion without removing project scope', () => {
    const registry = new ProjectTailSlotRegistry()
    registry.set('sess-1', {
      projectId: 'proj-1',
      projectName: 'Project 1',
      worktree: { worktreeId: 'wt-del', branch: 'feat/x' }
    })

    const cleared = registry.invalidateWorktree('wt-del')
    expect(cleared).toBe(1)
    const after = registry.readFormatted('sess-1')
    expect(after).not.toBeNull()
    expect(after?.text).toContain('[Project Scope: Project 1 (id: proj-1)]')
    expect(after?.text).not.toContain('[Active Worktree:')
  })

  it('persists (projectId, botId) -> sessionId bindings across store reloads with zero DDL', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-proj-bot-bindings-'))
    const file = join(dir, 'project-bot-bindings.json')
    try {
      const store1 = createProjectBotBindingsStore(file)
      store1.set({
        projectId: 'proj-1',
        botId: 'bot-chief',
        sessionId: 'sess-uuid-1234',
        updatedAt: 1700000000000
      })

      const store2 = createProjectBotBindingsStore(file)
      expect(store2.get('proj-1', 'bot-chief')?.sessionId).toBe('sess-uuid-1234')
      expect(store2.findProjectIdBySessionId('sess-uuid-1234')).toBe('proj-1')
      expect(store2.listByProject('proj-1')).toHaveLength(1)

      store2.deleteBySessionId('sess-uuid-1234')
      expect(store2.get('proj-1', 'bot-chief')).toBeUndefined()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
