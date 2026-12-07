import { botLinearWorkspaces, botSlackApps, type Bot } from '../../shared/bot-types'

export type BotPreambleConnectors = {
  slack?: boolean
  linear?: boolean
  google?: boolean
  composio?: boolean
}

export type ResolvedPreambleConnectors = Required<BotPreambleConnectors>

export function resolvePreambleConnectors(
  connectors?: BotPreambleConnectors
): ResolvedPreambleConnectors {
  return {
    slack: connectors?.slack ?? true,
    linear: connectors?.linear ?? true,
    google: connectors?.google ?? true,
    composio: connectors?.composio ?? true
  }
}

export function botPreambleConnectors(
  bot: Partial<Pick<Bot, 'slack' | 'slackApps' | 'linear' | 'linearWorkspaces' | 'google'>> & {
    composio?: boolean
  }
): BotPreambleConnectors | undefined {
  if (
    !('slack' in bot) &&
    !('slackApps' in bot) &&
    !('linear' in bot) &&
    !('linearWorkspaces' in bot) &&
    !('google' in bot) &&
    !('composio' in bot)
  ) {
    return undefined
  }
  return {
    slack: botSlackApps({ slack: bot.slack ?? null, slackApps: bot.slackApps }).length > 0,
    linear:
      botLinearWorkspaces({ linear: bot.linear ?? null, linearWorkspaces: bot.linearWorkspaces })
        .length > 0,
    google: Boolean(bot.google),
    composio: Boolean(bot.composio)
  }
}
