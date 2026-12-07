import { describe, expect, it, vi } from 'vitest'
import { createProjectBotBindingsStore } from '../../persistence/project-bot-bindings-store'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { ensureProjectChat } from './bot-project-chat-service'
import { ProjectTailSlotRegistry } from './bot-project-tail-slot'

function createMockRuntime(
  bots: { id: string; name: string; folder?: string; projectId?: string | null }[],
  projects: { id: string; displayName?: string; config?: { defaultBotId?: string } }[] = [
    { id: 'proj-a', displayName: 'Project A' },
    { id: 'proj-b', displayName: 'Project B' }
  ]
): OrcaRuntimeService {
  return {
    requireStore: () => ({
      getProjects: () => projects
    }),
    bots: {
      list: () => bots
    }
  } as unknown as OrcaRuntimeService
}

describe('ensureProjectChat', () => {
  it('rejects opening a bot bound to a different project', async () => {
    const runtime = createMockRuntime([
      { id: 'bot-b', name: 'Project B Bot', folder: 'bot', projectId: 'proj-b' }
    ])
    const bindingsStore = createProjectBotBindingsStore(null)
    const tailSlotRegistry = new ProjectTailSlotRegistry()

    await expect(
      ensureProjectChat(
        runtime,
        { projectId: 'proj-a', botId: 'bot-b' },
        { bindingsStore, tailSlotRegistry, isSessionAlive: () => true }
      )
    ).rejects.toThrow(/bound to project proj-b/i)
  })

  it('serializes concurrent ensure calls for the same (projectId, botId) via single-flight', async () => {
    const runtime = createMockRuntime([
      { id: 'bot-a', name: 'Project A Bot', folder: 'bot', projectId: 'proj-a' }
    ])
    const bindingsStore = createProjectBotBindingsStore(null)
    const tailSlotRegistry = new ProjectTailSlotRegistry()
    let resolveStart: ((sessionId: string) => void) | null = null
    const startSession = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveStart = resolve
        })
    )

    const p1 = ensureProjectChat(
      runtime,
      { projectId: 'proj-a', botId: 'bot-a', activeWorktreeId: 'wt-1' },
      { bindingsStore, tailSlotRegistry, isSessionAlive: () => true, startSession }
    )
    const p2 = ensureProjectChat(
      runtime,
      { projectId: 'proj-a', botId: 'bot-a', activeWorktreeId: 'wt-1' },
      { bindingsStore, tailSlotRegistry, isSessionAlive: () => true, startSession }
    )

    await vi.waitFor(() => {
      expect(startSession).toHaveBeenCalledTimes(1)
      expect(resolveStart).not.toBeNull()
    })
    resolveStart!('sess-single-flight')

    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toEqual({
      projectId: 'proj-a',
      botId: 'bot-a',
      sessionId: 'sess-single-flight',
      created: true
    })
    expect(r2).toEqual({
      projectId: 'proj-a',
      botId: 'bot-a',
      sessionId: 'sess-single-flight',
      created: false
    })
    expect(startSession).toHaveBeenCalledTimes(1)
  })

  it('cleans up zombie binding and recreates session when isSessionAlive returns false', async () => {
    const runtime = createMockRuntime([
      { id: 'bot-global', name: 'Global Chief', folder: 'bot', projectId: null }
    ])
    const bindingsStore = createProjectBotBindingsStore(null)
    const tailSlotRegistry = new ProjectTailSlotRegistry()

    bindingsStore.set({
      projectId: 'proj-a',
      botId: 'bot-global',
      sessionId: 'sess-dead',
      updatedAt: 1000
    })
    tailSlotRegistry.set('sess-dead', {
      projectId: 'proj-a',
      projectName: 'Project A',
      worktree: null
    })

    const startSession = vi.fn(async () => 'sess-fresh')
    const result = await ensureProjectChat(
      runtime,
      { projectId: 'proj-a', botId: 'bot-global' },
      {
        bindingsStore,
        tailSlotRegistry,
        isSessionAlive: (id) => id !== 'sess-dead',
        startSession
      }
    )

    expect(result).toEqual({
      projectId: 'proj-a',
      botId: 'bot-global',
      sessionId: 'sess-fresh',
      created: true
    })
    expect(startSession).toHaveBeenCalledTimes(1)
    expect(tailSlotRegistry.readFormatted('sess-dead')).toBeNull()
    expect(tailSlotRegistry.readFormatted('sess-fresh')?.text).toContain(
      '[Project Scope: Project A (id: proj-a)]'
    )
    expect(bindingsStore.get('proj-a', 'bot-global')?.sessionId).toBe('sess-fresh')
  })
})
