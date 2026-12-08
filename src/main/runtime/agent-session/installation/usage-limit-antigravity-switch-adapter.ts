import { automaticAccountSwitchAfter } from '../../../../shared/settings/host-owned-settings'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import type { AntigravityAccountSelectResult } from '../../../../shared/agent-accounts/antigravity/antigravity-account-types'
import { antigravityChatSignIn } from '../../../antigravity/antigravity-chat-account'
import type {
  AccountSwitchSettings,
  AccountSwitchStatePatch
} from '../../../providers/accounts/automatic-account-switch'
import type { AutomaticSwitchAdapter } from '../../../providers/accounts/automatic-switch-adapter'
import type { RuntimeStore } from '../../construction/runtime-store-contract'
import type { AntigravityHostSwitch } from '../../session-lifecycle/projection/antigravity-running-pane-account-move'
import type { RuntimeAccountController } from '../environment/runtime-account-controller'
import { resolveHostStructuredAgentLaunchEnvironment } from '../launch/structured-agent-launch-support'

export function createAntigravityAutomaticSwitchAdapter(deps: {
  isAgyHost: () => boolean
  settings: () => AccountSwitchSettings
  stateKey: (now: number, extra: string) => string
  requireStore: () => RuntimeStore
  accounts: RuntimeAccountController
  onAntigravityAccountSwitched: (
    change: AntigravityHostSwitch
  ) => Promise<Pick<AntigravityAccountSelectResult, 'runningTerminals' | 'runningSessions'>>
  isSessionAccountPinned: (record: AgentSessionRecord) => boolean
}): AutomaticSwitchAdapter {
  return {
    provider: 'antigravity',
    label: 'Antigravity',
    after: () =>
      deps.isAgyHost() ? automaticAccountSwitchAfter(deps.settings(), 'antigravity') : Infinity,
    idle: () => true,
    stateKey: (now) => deps.stateKey(now, `:${antigravityChatSignIn.get().revision}`),
    holdsAcquire: true,
    switch: async (input) => {
      const store = deps.requireStore()
      if (!deps.isAgyHost() || !store.flushPendingOrThrowAsync || !store.updateSettings) {
        return
      }
      const rateLimits = deps.accounts.usageRateLimits()
      const { switchAntigravityAfterLimit } =
        await import('../../../providers/accounts/automatic-antigravity-account-switch')
      return switchAntigravityAfterLimit(input, {
        runtime: {
          requireStore: () => store,
          getUsageRateLimits: () => rateLimits,
          onAntigravityAccountSwitched: (change) => deps.onAntigravityAccountSwitched(change)
        },
        settings: deps.settings,
        saveState: (patch: AccountSwitchStatePatch) => {
          store.updateSettings?.(patch)
        },
        flushState: () =>
          store.flushPendingOrThrowAsync!({
            drainToStableGeneration: false,
            trackedOnly: true
          }),
        launchEnvironment: (value) =>
          resolveHostStructuredAgentLaunchEnvironment('antigravity', value, true),
        now: Date.now,
        isSessionAccountPinned: deps.isSessionAccountPinned
      })
    }
  }
}
