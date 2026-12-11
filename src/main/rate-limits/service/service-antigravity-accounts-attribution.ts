import { localAccountRuntimeTargetKey } from '../../../shared/agent-accounts/local-account-runtime'
import type { AntigravityDisplayNameTracker } from '../../../shared/agent-usage/rate-limits/antigravity-account-usage-name'
import type {
  AntigravityAccountUsage,
  ProviderRateLimits,
  RateLimitRuntimeTarget
} from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import type {
  AntigravityIsolatedProbeAccount,
  AntigravityUsageLoginToken
} from '../../antigravity/native-account-usage-reading'
import type { AntigravityAccountUsageRecorder } from '../providers/antigravity/antigravity-account-usage'
import * as readingFetch from './antigravity-reading-fetch'

export type AntigravityAccountRead = {
  target: RateLimitRuntimeTarget
  login: AntigravityUsageLoginToken | null
  isolatedProbeAccount?: AntigravityIsolatedProbeAccount | null
}

export async function beginAntigravityAccountReadOp(deps: {
  recorder: AntigravityAccountUsageRecorder | null
  target: RateLimitRuntimeTarget
  generation: number
  displayNames: AntigravityDisplayNameTracker
  isCurrentFetch: (generation: number, targetKey: string) => boolean
  publishReconciledAccounts: (
    accounts: AntigravityAccountUsage[],
    targetKey: string,
    nameGeneration: number,
    push?: boolean
  ) => void
}): Promise<AntigravityAccountRead | null> {
  if (!deps.recorder) {
    return null
  }
  const targetKey = localAccountRuntimeTargetKey(deps.target)
  const nameGeneration = deps.displayNames.capture()
  try {
    const snapshot = await deps.recorder.readSnapshot(deps.target)
    if (!deps.isCurrentFetch(deps.generation, targetKey)) {
      return null
    }
    deps.publishReconciledAccounts(snapshot.accounts, targetKey, nameGeneration, false)
    return {
      target: deps.target,
      login: snapshot.login,
      isolatedProbeAccount: snapshot.isolatedProbeAccount ?? null
    }
  } catch {
    return null
  }
}

export async function attributeAntigravityReadingOp(deps: {
  recorder: AntigravityAccountUsageRecorder | null
  read: AntigravityAccountRead | null
  generation: number
  limits: ProviderRateLimits
  displayNames: AntigravityDisplayNameTracker
  isCurrentFetch: (generation: number, targetKey: string) => boolean
  publishReconciledAccounts: (
    accounts: AntigravityAccountUsage[],
    targetKey: string,
    nameGeneration: number,
    push?: boolean
  ) => void
  onAccountSwitched: () => void
}): Promise<ProviderRateLimits | null> {
  if (!deps.read?.login || !deps.recorder) {
    return deps.limits
  }
  const login = deps.read.login
  const nameGeneration = deps.displayNames.capture()
  const finish = await readingFetch.finishAntigravityAccountAttribution(() =>
    deps.recorder!.finish(
      deps.read!.target,
      login,
      deps.limits,
      undefined,
      deps.read!.isolatedProbeAccount ?? null
    )
  )
  const targetKey = localAccountRuntimeTargetKey(deps.read.target)
  if (!deps.isCurrentFetch(deps.generation, targetKey)) {
    return null
  }
  if (finish) {
    deps.publishReconciledAccounts(finish.accounts, targetKey, nameGeneration, false)
  }
  const resolved = readingFetch.resolveAttributedAntigravityReading(
    deps.limits,
    deps.read.target,
    finish
  )
  if (resolved.kind === 'switched') {
    deps.onAccountSwitched()
    return null
  }
  return resolved.limits
}
