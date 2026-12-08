// The model and options a bot's new conversation starts on.
import type { Bot } from '../../shared/bot-types'
import { botLaunchSeedOptions } from '../../shared/bots/bot-launch'
import { explicitStructuredLaunchSeedOptions } from '../../shared/native-chat/input/session-options/native-chat-session-option-defaults'
import type { ResolvedSourceControlAiGenerationParams } from '../../shared/source-control/ai/source-control-ai-operation-resolution'

type LaunchSettings = Parameters<typeof explicitStructuredLaunchSeedOptions>[0]

/**
 * Light model and low-reasoning overrides for background chores (tidy-up, look-around,
 * branch-rename, conversation-name) so they never fall back to flagship high-thinking models.
 */
export function lightModelOptionsFor(agent: string): Record<string, string> {
  switch (agent) {
    case 'antigravity':
      return { model: 'gemini-4-hydrogen', effort: 'low' }
    case 'claude':
      return { model: 'haiku', effort: 'low' }
    case 'codex':
      return { effort: 'low' }
    default:
      return {}
  }
}

const LIGHT_GENERATION_OVERRIDES: Partial<
  Record<
    ResolvedSourceControlAiGenerationParams['agentId'],
    Partial<Pick<ResolvedSourceControlAiGenerationParams, 'model' | 'thinkingLevel'>>
  >
> = {
  antigravity: { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
  claude: { model: 'haiku', thinkingLevel: 'off' },
  codex: { thinkingLevel: 'low' }
}

export function lightGenerationParamsFor(
  params: ResolvedSourceControlAiGenerationParams
): ResolvedSourceControlAiGenerationParams {
  const override = LIGHT_GENERATION_OVERRIDES[params.agentId]
  return override ? { ...params, ...override } : params
}

/**
 * The bot's own launch comes first. A conversation the owner opens keeps the chat defaults otherwise.
 * Background chores (`lightModel: true`) force a light model / low effort override.
 * Other background work (an automation's new conversation) never reads the model remembered from
 * the owner's last chat pick: without the bot's own model it takes the owner's explicit default
 * for the agent (Settings > Agents), else the agent's own default.
 */
export function botStartOptions(
  settings: () => LaunchSettings,
  bot: Pick<Bot, 'agent' | 'launch'>,
  background: boolean,
  lightModel = false
): Record<string, string> {
  if (lightModel) {
    return {
      ...explicitStructuredLaunchSeedOptions(settings(), bot.agent),
      ...lightModelOptionsFor(bot.agent)
    }
  }
  const own = botLaunchSeedOptions(bot.launch)
  if (!background || own?.model) {
    return own ?? {}
  }
  return {
    ...explicitStructuredLaunchSeedOptions(settings(), bot.agent),
    ...own
  }
}
