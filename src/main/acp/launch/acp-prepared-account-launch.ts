import type { AgentSessionAccountHome } from '../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import type { AcpPreparedAccount } from './acp-launch-contract'

/** Applies account-scoped env/args/home overrides from `preparedAccount` immutably onto `launch`. */
export function applyPreparedAccountToLaunch<
  Launch extends {
    env: Record<string, string>
    envToDelete?: readonly string[]
    args?: string[]
    accountHome?: AgentSessionAccountHome
    preparedAccount?: AcpPreparedAccount
  }
>(launch: Launch, prepared: AcpPreparedAccount | undefined): Launch {
  if (!prepared) {
    return launch
  }
  if ('foreign' in prepared) {
    return { ...launch, preparedAccount: prepared }
  }
  const hasPatch =
    prepared.envPatch !== undefined ||
    prepared.envToDeletePatch !== undefined ||
    prepared.argsOverride !== undefined ||
    prepared.accountHomeOverride !== undefined
  if (!hasPatch) {
    return { ...launch, preparedAccount: prepared }
  }
  const nextEnv: Record<string, string> = { ...launch.env }
  const nextDelete = new Set<string>(launch.envToDelete ?? [])
  const isWin = process.platform === 'win32'
  if (prepared.envToDeletePatch?.length) {
    const dropUpper = isWin ? new Set(prepared.envToDeletePatch.map((k) => k.toUpperCase())) : null
    for (const key of Object.keys(nextEnv)) {
      if (dropUpper ? dropUpper.has(key.toUpperCase()) : prepared.envToDeletePatch.includes(key)) {
        delete nextEnv[key]
      }
    }
    for (const key of prepared.envToDeletePatch) {
      nextDelete.add(key)
    }
  }
  if (prepared.envPatch) {
    const patchKeys = Object.keys(prepared.envPatch)
    if (isWin) {
      const patchUpper = new Set(patchKeys.map((k) => k.toUpperCase()))
      for (const existing of Object.keys(nextEnv)) {
        if (patchUpper.has(existing.toUpperCase()) && !(existing in prepared.envPatch)) {
          delete nextEnv[existing]
          nextDelete.add(existing)
        }
      }
    }
    for (const key of patchKeys) {
      nextDelete.delete(key)
      nextEnv[key] = prepared.envPatch[key]!
    }
  }
  return {
    ...launch,
    env: nextEnv,
    envToDelete: [...nextDelete],
    ...(prepared.argsOverride ? { args: [...prepared.argsOverride] } : {}),
    ...(prepared.accountHomeOverride ? { accountHome: prepared.accountHomeOverride } : {}),
    preparedAccount: prepared
  }
}
