import { describe, expect, it } from 'vitest'
import {
  filterRecentChatsByProjectScope,
  resolveProjectDefaultBot
} from './resolve-project-default-bot'

describe('resolveProjectDefaultBot', () => {
  const bots = [
    { id: 'bot-dev', name: '全栈开发', folder: 'dev' },
    { id: 'bot-chief', name: 'MausBot首席幕僚长', folder: 'bot' },
    { id: 'bot-qa', name: '测试质保员', folder: 'qa' }
  ]

  it('prefers ProjectConfig.defaultBotId when present and valid', () => {
    expect(
      resolveProjectDefaultBot({
        projectConfig: { defaultBotId: 'bot-dev' },
        globalDefaultBotId: 'bot-qa',
        bots
      })
    ).toEqual({ botId: 'bot-dev', source: 'project' })
  })

  it('falls back to globalDefaultBotId when project defaultBotId is unset or missing', () => {
    expect(
      resolveProjectDefaultBot({
        projectConfig: { defaultBotId: 'non-existent' },
        globalDefaultBotId: 'bot-qa',
        bots
      })
    ).toEqual({ botId: 'bot-qa', source: 'global' })
  })

  it('falls back to concierge (幕僚长) when neither project nor global default is set', () => {
    expect(
      resolveProjectDefaultBot({
        projectConfig: null,
        globalDefaultBotId: null,
        bots
      })
    ).toEqual({ botId: 'bot-chief', source: 'concierge-fallback' })
  })

  it('returns null when no bots exist', () => {
    expect(
      resolveProjectDefaultBot({
        projectConfig: { defaultBotId: 'bot-dev' },
        globalDefaultBotId: 'bot-qa',
        bots: []
      })
    ).toEqual({ botId: null, source: 'none' })
  })
})

describe('filterRecentChatsByProjectScope', () => {
  const chats = [
    { id: 'chat-a1', projectId: 'proj-a' },
    { id: 'chat-a2', projectId: 'proj-a' },
    { id: 'chat-b1', projectId: 'proj-b' },
    { id: 'chat-global', projectId: null }
  ]

  it('returns only matching project chats when currentProjectId is set', () => {
    expect(filterRecentChatsByProjectScope(chats, 'proj-a').map((c) => c.id)).toEqual([
      'chat-a1',
      'chat-a2'
    ])
  })

  it('returns only untagged global chats when currentProjectId is null', () => {
    expect(filterRecentChatsByProjectScope(chats, null).map((c) => c.id)).toEqual(['chat-global'])
  })
})
