import { describe, expect, it } from 'vitest'
import { botPreambleConnectors, botRulesBlock, buildBotPreamble } from './bot-preamble'

describe('bot-preamble KV-Cache 3-tier topology & conditional pruning (B-02)', () => {
  it('places Global Stable (Tools + Rules) before Role Stable (Name + SOUL) and Volatile Tail (MEMORY) last', () => {
    const rendered = buildBotPreamble({
      name: '全栈开发',
      agent: 'antigravity',
      soul: 'I am a coder.',
      memory: '- 2026-12-07 · fact 1'
    })
    const toolsIdx = rendered.indexOf('## Tools')
    const rulesIdx = rendered.indexOf('## Rules')
    const introIdx = rendered.indexOf('You are 全栈开发, a bot that runs in Orca.')
    const soulIdx = rendered.indexOf('## SOUL.md')
    const memoryIdx = rendered.indexOf('## MEMORY.md')

    expect(toolsIdx).toBe(0)
    expect(rulesIdx).toBeGreaterThan(toolsIdx)
    expect(introIdx).toBeGreaterThan(rulesIdx)
    expect(soulIdx).toBeGreaterThan(introIdx)
    expect(memoryIdx).toBeGreaterThan(soulIdx)
  })

  it('keeps the entire Tools + Rules + SOUL prefix byte-identical when MEMORY.md changes', () => {
    const base = {
      name: '全栈开发',
      agent: 'antigravity' as const,
      soul: 'Keep diffs minimal.',
      connectors: { slack: false, linear: false, google: false, composio: false }
    }
    const p1 = buildBotPreamble({ ...base, memory: '- line 1' })
    const p2 = buildBotPreamble({ ...base, memory: '- line 1\n- line 2\n- line 3' })

    const split1 = p1.indexOf('## MEMORY.md')
    const split2 = p2.indexOf('## MEMORY.md')
    expect(split1).toBe(split2)
    expect(p1.slice(0, split1)).toBe(p2.slice(0, split2))
  })

  it('prunes Slack and Linear tool blocks when disconnected while retaining Google/Composio setup guidance', () => {
    const full = botRulesBlock('antigravity')
    const pruned = botRulesBlock('antigravity', {
      slack: false,
      linear: false,
      google: false,
      composio: true
    })

    expect(full).toContain('Slack, as yourself:')
    expect(full).toContain('Linear, as your owner:')
    expect(full).toContain('Google: when they ask to connect it')
    expect(full).toContain('Composio account')

    expect(pruned).not.toContain('Slack, as yourself:')
    expect(pruned).not.toContain('Linear, as your owner:')
    expect(pruned).toContain('google-setup')
    expect(pruned).toContain('Composio account')

    const fullBytes = Buffer.byteLength(full, 'utf8')
    const prunedBytes = Buffer.byteLength(pruned, 'utf8')
    expect(prunedBytes).toBeLessThan(fullBytes - 1_800)
  })

  it('derives connector flags from bot record fields without dropping composio', () => {
    expect(botPreambleConnectors({ slack: null, linear: null, google: false })).toEqual({
      slack: false,
      linear: false,
      google: false,
      composio: true
    })
    expect(
      botPreambleConnectors({
        slack: { teamId: 'T1', teamName: 'Acme' } as never,
        linear: null,
        google: true
      })
    ).toEqual({
      slack: true,
      linear: false,
      google: true,
      composio: true
    })
  })
})
