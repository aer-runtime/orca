import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_ACTIVE_COMPACT_TOKENS,
  activeCompactionThreshold,
  shouldCompactActiveTurn
} from '../../../acp/turns/acp-compaction-turn'
import {
  activeCompactionDue,
  idleCompactionDue,
  startStructuredAgentSessionIdleCompaction
} from './structured-agent-session-idle-compaction'

describe('active context compaction budget (B-01)', () => {
  it('computes threshold capped by 65% of model window or 140k default', () => {
    expect(activeCompactionThreshold()).toBe(DEFAULT_ACTIVE_COMPACT_TOKENS)
    expect(activeCompactionThreshold(1_000_000)).toBe(140_000)
    expect(activeCompactionThreshold(128_000)).toBe(83_200)
    expect(activeCompactionThreshold(128_000, { thresholdTokens: 50_000 })).toBe(50_000)
  })

  it('evaluates report, estimate, percentage and unknown usage kinds', () => {
    expect(
      shouldCompactActiveTurn({
        used: {
          kind: 'report',
          model: 'gemini-4-hydrogen',
          usedTokens: 140_000,
          windowTokens: 1_000_000,
          percentage: 14,
          categories: [],
          capturedAt: 1
        }
      })
    ).toBe(true)

    expect(
      shouldCompactActiveTurn({
        used: {
          kind: 'estimate',
          usage: {
            inputTokens: 100_000,
            cacheCreationInputTokens: 20_000,
            cacheReadInputTokens: 25_000,
            outputTokens: 500
          },
          capturedAt: 1
        },
        window: { tokens: 1_000_000, capturedAt: 1 }
      })
    ).toBe(true)

    expect(
      shouldCompactActiveTurn({
        used: {
          kind: 'estimate',
          usage: {
            inputTokens: 50_000,
            cacheCreationInputTokens: 0,
            cacheReadInputTokens: 10_000,
            outputTokens: 500
          },
          capturedAt: 1
        },
        window: { tokens: 1_000_000, capturedAt: 1 }
      })
    ).toBe(false)

    expect(shouldCompactActiveTurn({ used: { kind: 'unknown', capturedAt: 1 } })).toBe(false)
  })

  it('gates activeCompactionDue to antigravity and codex non-compact turns', () => {
    const highUsage = {
      used: {
        kind: 'report' as const,
        model: 'gpt-5',
        usedTokens: 150_000,
        windowTokens: 400_000,
        percentage: 38,
        categories: [],
        capturedAt: 1
      }
    }
    expect(activeCompactionDue('antigravity', 'turn-1', highUsage)).toBe(true)
    expect(activeCompactionDue('codex', 'turn-1', highUsage)).toBe(true)
    expect(activeCompactionDue('codex', 'compact:turn-1', highUsage)).toBe(false)
    expect(activeCompactionDue('claude', 'turn-1', highUsage)).toBe(false)
  })

  it('preserves existing Claude 1h idleCompactionDue contract', () => {
    expect(
      idleCompactionDue({ requestedAt: 1000, ttlMs: 3_600_000, contextTokens: 199_999 })
    ).toBeNull()
    expect(
      idleCompactionDue({ requestedAt: 1000, ttlMs: 3_600_000, contextTokens: 200_000 })
    ).toEqual({
      dueAt: 1000 + 3_240_000,
      expiresAt: 1000 + 3_600_000
    })
  })
})

describe('startStructuredAgentSessionIdleCompaction active compaction', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function createHarness(provider: 'antigravity' | 'codex' | 'claude', usedTokens: number) {
    let listener: ((event: unknown) => void) | undefined
    const conversationCommand = vi.fn(async () => ({
      ok: true as const,
      value: { state: 'completed' as const }
    }))
    const record = {
      sessionId: 'sess-1',
      provider,
      options: {},
      location: { workspaceId: 'ws-1' },
      providerHandleChain: []
    }
    const host = {
      subscribeTurnCompletions: vi.fn((opts: { emit: (e: unknown) => void }) => {
        listener = opts.emit
        return () => {}
      }),
      conversationCommand,
      releaseIdleSession: vi.fn(async () => {})
    }
    const logger = { warn: vi.fn() }
    const journal = {
      readWork: async () => null,
      reads: {
        newestTurn: async () => ({
          turnId: 'turn-1',
          state: 'completed',
          contextUsage: {
            used: {
              kind: 'report',
              model: 'test',
              usedTokens,
              windowTokens: 1_000_000,
              percentage: Math.round((usedTokens / 1_000_000) * 100),
              categories: [],
              capturedAt: 10_000
            }
          }
        }),
        pendingSubmissions: async () => []
      },
      queuedMessages: { list: async () => [] },
      turns: { list: async () => [] }
    }
    const context = {
      now: () => 1_791_468_227_121,
      sessions: new Map([['sess-1', { journal }]]),
      readChildWork: () => undefined,
      childWorkOpen: () => false,
      deps: {
        logger,
        idleCompaction: { enabled: () => true },
        adapter: { promptCacheClock: () => null },
        store: {
          getRecord: () => record,
          getConversation: () => record,
          listRecords: () => [record],
          isSessionExplicitlyClosed: () => false
        },
        usageLimitAutoContinue: { isWorkspaceAsleep: () => false }
      },
      conversation: async () => ({
        journal,
        work: { currentWork: async () => [] }
      })
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sub = startStructuredAgentSessionIdleCompaction(() => context as any, host as any)
    return {
      sub,
      logger,
      conversationCommand,
      emitSuccess: (turnId = 'turn-1') =>
        listener?.({
          type: 'completion',
          completion: { sessionId: 'sess-1', turnId, outcome: 'success', awaitingUser: false }
        })
    }
  }

  it('dispatches /compact after turn completion for antigravity >= 140k tokens', async () => {
    const h = createHarness('antigravity', 145_000)
    h.emitSuccess()
    await vi.runAllTimersAsync()
    expect(h.logger.warn).not.toHaveBeenCalled()
    expect(h.conversationCommand).toHaveBeenCalledTimes(1)
    expect(h.conversationCommand).toHaveBeenCalledWith(
      { callerKey: 'trusted-local:idle-compaction' },
      expect.objectContaining({ command: 'compact', idle: true })
    )
    h.sub.dispose()
  })

  it('dispatches /compact after turn completion for codex >= 140k tokens without autoCompactAtTokens', async () => {
    const h = createHarness('codex', 160_000)
    h.emitSuccess()
    await vi.runAllTimersAsync()
    expect(h.conversationCommand).toHaveBeenCalledTimes(1)
    h.sub.dispose()
  })

  it('does not dispatch /compact when below 140k tokens', async () => {
    const h = createHarness('antigravity', 120_000)
    h.emitSuccess()
    await vi.runAllTimersAsync()
    expect(h.conversationCommand).not.toHaveBeenCalled()
    h.sub.dispose()
  })
})
