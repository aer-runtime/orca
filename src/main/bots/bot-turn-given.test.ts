import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createBotTurnContext } from './bot-turn-context'
import { createPersistentBotTurnHashStore } from './bot-turn-hash-store'
import { launchedBotTurnGiven } from './bot-turn-given'
import { MAX_CATCH_UP_BYTES } from '../native-chat/agent-session-wire/structured-agent-session-replacement-catch-up'

const baseRules = {
  block: '## Tools\n\n## Rules',
  name: '全栈开发',
  delivered: true,
  recorded: null,
  rebuilt: false
}

describe('bot-turn-given soulHash/memoryHash & 24KB catch-up cap (B-04)', () => {
  it('avoids resetting soul/memory to null on resume when hashes match prior or persistedHashes', () => {
    const initial = launchedBotTurnGiven({
      botId: 'bot-2',
      folder: '/bots/bot-2',
      files: { soul: 'SOUL v1', memory: '- fact 1' },
      delivered: true,
      memoryRecord: 1,
      skillProjects: null,
      orcaRules: baseRules,
      prior: undefined
    })
    expect(initial.soul).toBeTruthy()
    expect(initial.memory).toBeTruthy()
    expect(initial.soulHash).toBe(initial.soul)
    expect(initial.memoryHash).toBe(initial.memory)

    // Resume in-memory with prior
    const resumedInMemory = launchedBotTurnGiven({
      botId: 'bot-2',
      folder: '/bots/bot-2',
      files: { soul: 'SOUL v1', memory: '- fact 1' },
      delivered: false,
      memoryRecord: 1,
      skillProjects: null,
      orcaRules: { ...baseRules, delivered: false },
      prior: initial
    })
    expect(resumedInMemory.soul).toBe(initial.soulHash)
    expect(resumedInMemory.memory).toBe(initial.memoryHash)
    expect(resumedInMemory.memoryText).toBe(initial.memoryText)

    // Resume after restart with persistedHashes only
    const resumedAcrossRestart = launchedBotTurnGiven({
      botId: 'bot-2',
      folder: '/bots/bot-2',
      files: { soul: 'SOUL v1', memory: '- fact 1' },
      delivered: false,
      memoryRecord: 1,
      skillProjects: null,
      orcaRules: { ...baseRules, delivered: false },
      prior: undefined,
      persistedHashes: { soulHash: initial.soulHash, memoryHash: initial.memoryHash }
    })
    expect(resumedAcrossRestart.soul).toBe(initial.soulHash)
    expect(resumedAcrossRestart.memory).toBe(initial.memoryHash)
  })

  it('marks only the changed file null on resume when SOUL.md or MEMORY.md changes', () => {
    const initial = launchedBotTurnGiven({
      botId: 'bot-2',
      folder: '/bots/bot-2',
      files: { soul: 'SOUL v1', memory: '- fact 1' },
      delivered: true,
      memoryRecord: 1,
      skillProjects: null,
      orcaRules: baseRules,
      prior: undefined
    })

    const resumedChangedMemory = launchedBotTurnGiven({
      botId: 'bot-2',
      folder: '/bots/bot-2',
      files: { soul: 'SOUL v1', memory: '- fact 1\n- fact 2' },
      delivered: false,
      memoryRecord: 2,
      skillProjects: null,
      orcaRules: { ...baseRules, delivered: false },
      prior: initial
    })
    expect(resumedChangedMemory.soul).toBe(initial.soulHash)
    expect(resumedChangedMemory.memory).toBeNull()
  })

  it('caps MAX_CATCH_UP_BYTES at 24 KiB', () => {
    expect(MAX_CATCH_UP_BYTES).toBe(24 * 1024)
  })

  it('persists soulHash and memoryHash across separate BotTurnContext instances (restart)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-hash-store-'))
    try {
      const storePath = join(dir, 'bot-turn-hashes.json')
      const folder = join(dir, 'bot-2')
      const files = new Map<string, string>([
        [join(folder, 'SOUL.md'), 'SOUL v1'],
        [join(folder, 'MEMORY.md'), '- fact 1']
      ])
      const fs = {
        readText: async (p: string) => files.get(p) ?? null,
        replaceText: async () => false,
        writeText: async () => false
      }

      const store1 = createPersistentBotTurnHashStore(storePath)
      const ctx1 = createBotTurnContext(
        fs,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        store1
      )
      ctx1.launched(
        'sess-restart',
        'bot-2',
        folder,
        { soul: 'SOUL v1', memory: '- fact 1' },
        true,
        baseRules
      )

      const recordedKey = ctx1.launchedInstructions?.('sess-restart')?.key ?? null
      await store1.flush()
      // Simulate process restart with a fresh store & context pointing to the same file
      const store2 = createPersistentBotTurnHashStore(storePath)
      await store2.ready
      const ctx2 = createBotTurnContext(
        fs,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        store2
      )
      ctx2.launched(
        'sess-restart',
        'bot-2',
        folder,
        { soul: 'SOUL v1', memory: '- fact 1' },
        false,
        { ...baseRules, delivered: false, recorded: recordedKey }
      )
      const plan = await ctx2.plan('sess-restart', {
        kind: 'message',
        role: 'user',
        blocks: [{ type: 'text', text: 'hi' }]
      })
      expect(plan?.note).toBeUndefined()
      expect(plan?.text ?? '').not.toContain('SOUL v1')
      expect(plan?.text ?? '').not.toContain('- fact 1')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
