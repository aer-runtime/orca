import { describe, expect, it } from 'vitest'
import { arrangeBotSidebarEntries, DEFAULT_BOT_SIDEBAR_VIEW } from '../bots/bot-sidebar-view'
import { isEditionConciergeBot } from './edition-profile'

describe('EditionPolicy', () => {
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
