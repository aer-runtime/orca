import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createProjectBotBindingsStore } from '../../persistence/project-bot-bindings-store'
import {
  createProjectTailSlotReader,
  formatProjectTailSlot,
  projectMemoryShardRelativePath,
  ProjectTailSlotRegistry,
  readOrRestoreProjectTailSlot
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

  it('persists (projectId, botId) -> sessionId bindings across store reloads with zero DDL', async () => {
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
      await store1.flush?.()

      const store2 = createProjectBotBindingsStore(file)
      await store2.ready
      expect(store2.get('proj-1', 'bot-chief')?.sessionId).toBe('sess-uuid-1234')
      expect(store2.findProjectIdBySessionId('sess-uuid-1234')).toBe('proj-1')
      expect(store2.listByProject('proj-1')).toHaveLength(1)

      store2.deleteBySessionId('sess-uuid-1234')
      await store2.flush?.()
      expect(store2.get('proj-1', 'bot-chief')).toBeUndefined()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('sanitizes path traversal in projectId and restores fallback tail slot on restart', () => {
    expect(projectMemoryShardRelativePath('../../../etc/passwd')).toBe(
      'memory/projects/etc_passwd.md'
    )
    const registry = new ProjectTailSlotRegistry()
    expect(registry.readFormatted('sess-restart')).toBeNull()
    const restored = registry.ensureFallback('sess-restart', 'proj-1', 'Project One')
    expect(restored.text).toContain('[Project Scope: Project One (id: proj-1)]')
    expect(restored.text).toContain('[Project Memory Shard: memory/projects/proj-1.md]')

    const viaHelper = readOrRestoreProjectTailSlot(
      'sess-helper-restart',
      () => [{ id: 'proj-2', displayName: 'Project Two' }],
      (id) => (id === 'sess-helper-restart' ? 'proj-2' : null)
    )
    expect(viaHelper?.text).toContain('[Project Scope: Project Two (id: proj-2)]')
    expect(
      readOrRestoreProjectTailSlot(
        'sess-unknown',
        () => [],
        () => null
      )
    ).toBeNull()
    expect(typeof createProjectTailSlotReader(() => ({ getProjects: () => [] }))).toBe('function')
  })

  it('recovers gracefully when bindings JSON file is corrupt', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-proj-bot-corrupt-'))
    const file = join(dir, 'project-bot-bindings.json')
    try {
      writeFileSync(file, '{not-valid-json', 'utf8')
      const store = createProjectBotBindingsStore(file)
      await store.ready
      expect(store.listByProject('proj-1')).toEqual([])
      store.set({
        projectId: 'proj-1',
        botId: 'bot-1',
        sessionId: 'sess-1',
        updatedAt: 1700000000000
      })
      await store.flush?.()
      expect(store.get('proj-1', 'bot-1')?.sessionId).toBe('sess-1')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
