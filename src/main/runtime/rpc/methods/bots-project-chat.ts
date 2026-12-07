import { SHARE_BY_BOT, SHARE_SCOPED } from '../../../../shared/bots/bot-share-rpc-methods'
import {
  BotProjectChatEnsureParamsSchema,
  BotProjectChatListParamsSchema
} from '../../../../shared/project-bot/project-bot-context-contract'
import {
  ensureProjectChat,
  listProjectChats
} from '../../../bots/project-scope/bot-project-chat-service'
import { defineMethod } from '../core'

const BOT_PROJECT_CHAT_ENSURE_METHOD = defineMethod({
  name: 'bots.projectChat.ensure',
  permission: 'workspace',
  share: SHARE_BY_BOT,
  params: BotProjectChatEnsureParamsSchema,
  handler: async (params, context) => ensureProjectChat(context.runtime, params)
})

const BOT_PROJECT_CHAT_LIST_BY_PROJECT_METHOD = defineMethod({
  name: 'bots.projectChat.listByProject',
  permission: 'workspace',
  share: SHARE_SCOPED,
  params: BotProjectChatListParamsSchema,
  handler: async (params) => ({
    bindings: listProjectChats(params.projectId)
  })
})

export const BOT_PROJECT_CHAT_METHODS = [
  BOT_PROJECT_CHAT_ENSURE_METHOD,
  BOT_PROJECT_CHAT_LIST_BY_PROJECT_METHOD
]
