import { describe, expect, it } from 'vitest'
import {
  botStartOptions,
  lightGenerationParamsFor,
  lightModelOptionsFor
} from './bot-start-options'

describe('bot-start-options light model routing (B-03)', () => {
  const emptySettings = () => ({})

  it('returns light model and low effort per agent', () => {
    expect(lightModelOptionsFor('antigravity')).toEqual({
      model: 'gemini-4-hydrogen',
      effort: 'low'
    })
    expect(lightModelOptionsFor('claude')).toEqual({ model: 'haiku', effort: 'low' })
    expect(lightModelOptionsFor('codex')).toEqual({ effort: 'low' })
  })

  it('forces light model override when lightModel is true even if bot has expensive launch model', () => {
    const bot = {
      agent: 'antigravity' as const,
      launch: { model: 'gemini-4-neon', options: { effort: 'high' } }
    }
    expect(botStartOptions(emptySettings, bot, false)).toEqual({
      model: 'gemini-4-neon',
      effort: 'high'
    })
    expect(botStartOptions(emptySettings, bot, true)).toEqual({
      model: 'gemini-4-neon',
      effort: 'high'
    })
    expect(botStartOptions(emptySettings, bot, true, true)).toEqual({
      model: 'gemini-4-hydrogen',
      effort: 'low'
    })
  })

  it('overrides source control generation params for branch-rename and conversation-name', () => {
    expect(
      lightGenerationParamsFor({
        agentId: 'antigravity',
        model: 'gemini-4-neon',
        thinkingLevel: 'high'
      })
    ).toMatchObject({
      agentId: 'antigravity',
      model: 'gemini-4-hydrogen',
      thinkingLevel: 'low'
    })
    expect(
      lightGenerationParamsFor({
        agentId: 'codex',
        model: 'gpt-5',
        thinkingLevel: 'high'
      })
    ).toMatchObject({
      agentId: 'codex',
      model: 'gpt-5',
      thinkingLevel: 'low'
    })
    expect(
      lightGenerationParamsFor({
        agentId: 'claude',
        model: 'opus',
        thinkingLevel: 'high'
      })
    ).toMatchObject({
      agentId: 'claude',
      model: 'haiku',
      thinkingLevel: 'off'
    })
  })
})
