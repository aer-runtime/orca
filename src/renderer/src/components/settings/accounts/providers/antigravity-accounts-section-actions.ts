import type { MutableRefObject } from 'react'
import {
  callAntigravityAccounts,
  reorderAntigravityAccounts,
  selectAntigravityAccount
} from '@/runtime/provider-accounts/sign-in/runtime-antigravity-accounts-client'
import {
  handleRunningAntigravityTerminalsAfterSelect,
  readAntigravityRunningSessionsPolicy
} from '@/lib/provider-accounts/antigravity-account-switch-sessions'
import {
  announceAntigravityAccountSwitch,
  announceAntigravityAccountSwitchFailure
} from '@/lib/provider-accounts/antigravity-account-switch-toasts'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type {
  AntigravityAccountState,
  AntigravityAccountTarget
} from '../../../../../../shared/agent-accounts/antigravity/antigravity-account-types'
import {
  reconcileAntigravityStateRenames,
  type CommittedAntigravityRename
} from './antigravity-account-rename-runner'
import type { AntigravityAccountAction, AntigravityAccountError } from './AntigravityAgyAccountRows'

export async function performAntigravitySectionAction(deps: {
  owner: RuntimeClientTarget
  target: AntigravityAccountTarget
  state: AntigravityAccountState | null
  action: AntigravityAccountAction | 'Reorder'
  argument: string | readonly string[] | undefined
  keepShown: boolean
  mounted: MutableRefObject<boolean>
  reads: MutableRefObject<{ issued: number; applied: number }>
  committedRenames: MutableRefObject<Map<string, CommittedAntigravityRename>>
  loadError: MutableRefObject<AntigravityAccountError | null>
  setState: React.Dispatch<React.SetStateAction<AntigravityAccountState | null>>
  setError: React.Dispatch<React.SetStateAction<AntigravityAccountError | null>>
}): Promise<void> {
  const {
    owner,
    target,
    state,
    action,
    argument,
    keepShown,
    mounted,
    reads,
    committedRenames,
    loadError,
    setState,
    setError
  } = deps
  const accountId = typeof argument === 'string' ? argument : undefined
  if (!keepShown) {
    setError(null)
  }
  const apply = (read: number, next: AntigravityAccountState | null) => {
    if (mounted.current && read > reads.current.applied) {
      reads.current.applied = read
      setState(reconcileAntigravityStateRenames(next, read, committedRenames.current))
    }
  }
  const read = ++reads.current.issued
  try {
    if (action === 'Select' && accountId) {
      const previous = state
      const next = await selectAntigravityAccount(
        owner,
        target,
        accountId,
        readAntigravityRunningSessionsPolicy()
      )
      apply(read, next)
      if (
        handleRunningAntigravityTerminalsAfterSelect({
          owner,
          target,
          previous,
          next,
          accountId
        }) !== 'handled'
      ) {
        announceAntigravityAccountSwitch(next, accountId, target.runtime === 'host')
      }
      return
    }
    const next =
      action === 'Reorder'
        ? await reorderAntigravityAccounts(
            owner,
            target,
            typeof argument === 'object' ? argument : []
          )
        : await callAntigravityAccounts(owner, target, action, accountId)
    apply(read, next)
    if (action === 'List' && next && loadError.current && mounted.current) {
      const answered = loadError.current
      loadError.current = null
      setError((shown) => (shown === answered ? null : shown))
    }
  } catch (cause) {
    if (action === 'Select') {
      announceAntigravityAccountSwitchFailure(cause)
    }
    if (
      action === 'Select' ||
      action === 'Remove' ||
      action === 'AddCurrent' ||
      action === 'Reorder'
    ) {
      const reread = ++reads.current.issued
      try {
        apply(reread, await callAntigravityAccounts(owner, target, 'List'))
      } catch {
        apply(reread, null)
      }
    }
    if (mounted.current && !keepShown && action !== 'Select') {
      const shown = {
        message: cause instanceof Error ? cause.message : 'Antigravity account action failed.',
        accountId: accountId ?? null
      }
      if (action === 'List') {
        loadError.current = shown
      }
      setError(shown)
    }
  }
}
