import { describe, expect, it } from 'vitest'
import { arrangeBotSidebarEntries, DEFAULT_BOT_SIDEBAR_VIEW } from '../bots/bot-sidebar-view'
import { isEditionConciergeBot, resolveEditionPolicy } from './edition-profile'

describe('EditionPolicy', () => {
  it('defaults to personal-fleet with full fleet visible', () => {
    const policy = resolveEditionPolicy()
    expect(policy.mode).toBe('personal-fleet')
    expect(policy.singleConciergeUi).toBe(false)
    expect(policy.defaultProjection).toBe('by-expert')
    expect(policy.humanizedCopyPack).toBe(false)
  })

  it('configures commercial-studio with singleConciergeUi and by-project projection', () => {
    const policy = resolveEditionPolicy({ mode: 'commercial-studio' })
    expect(policy.mode).toBe('commercial-studio')
    expect(policy.singleConciergeUi).toBe(true)
    expect(policy.defaultProjection).toBe('by-project')
    expect(policy.humanizedCopyPack).toBe(true)
  })

  it('gates sidebar bots to single concierge in commercial-studio mode', () => {
    const entries = [
      {
        kind: 'bot' as const,
        bot: { id: 'bot-chief', name: 'MausBot首席幕僚长', folder: 'bot', paused: false }
      },
      {
        kind: 'bot' as const,
        bot: { id: 'bot-dev', name: '全栈开发', folder: 'dev', paused: false }
      },
      { kind: 'group' as const, group: { name: 'Core Team' } }
    ]
    const activity = () => ({ needsYou: false, activityAt: 0, asleep: false })

    const personal = arrangeBotSidebarEntries(entries, DEFAULT_BOT_SIDEBAR_VIEW, activity, {
      singleConciergeUi: false,
      conciergeBotId: null
    })
    expect(personal).toHaveLength(3)

    const commercial = arrangeBotSidebarEntries(entries, DEFAULT_BOT_SIDEBAR_VIEW, activity, {
      singleConciergeUi: true,
      conciergeBotId: null
    })
    expect(commercial.map((e) => (e.kind === 'bot' ? e.bot.id : e.group.name))).toEqual([
      'bot-chief',
      'Core Team'
    ])
    expect(
      isEditionConciergeBot(
        { id: 'bot-dev', name: '全栈开发', folder: 'dev' },
        { conciergeBotId: null }
      )
    ).toBe(false)
  })
})
