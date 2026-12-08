import {
  prepareAntigravityLoginForLaunch,
  type AntigravityLaunchRestore
} from './native-account-launch-restore'
import type * as loginView from './native-account-login-view'
import * as saved from './native-account-rewritten-login'
import * as commit from './native-account-selection-commit'
import type { AntigravityCredentialBackend } from './native-account-selection-commit'
import type {
  AntigravityAccountStore,
  AntigravityAccountVault,
  StoredAntigravityAccount
} from './native-account-store'
import type { AntigravityNativeCredential } from './native-credential-codec'
import type { AntigravityUsageReadDeps } from './native-account-usage-reading'

export function runAntigravityPromptFreeUsageOp<T>(
  deps: {
    isPrompting: () => boolean
    usageReadDeps: () => AntigravityUsageReadDeps
    serialize: <R>(operation: () => Promise<R>, mayPrompt?: boolean) => Promise<R>
  },
  operation: (usageDeps: AntigravityUsageReadDeps, persistVerified: boolean) => Promise<T>,
  duringPrompt: 'parallel' | 'skip' = 'skip',
  signal?: AbortSignal
): Promise<T | undefined> {
  if (signal?.aborted || (deps.isPrompting() && duringPrompt === 'skip')) {
    return Promise.resolve(undefined)
  }
  if (deps.isPrompting()) {
    return operation(deps.usageReadDeps(), false)
  }
  return deps.serialize(
    async () => (signal?.aborted ? undefined : operation(deps.usageReadDeps(), true)),
    false
  )
}

export function runAntigravityPrepareForLaunch(
  deps: {
    store: AntigravityAccountStore
    backend: AntigravityCredentialBackend
    logins: loginView.AntigravityLoginReader
    rewrittenLogins: saved.AntigravityRewrittenLoginIdentity
    launchRestore?: AntigravityLaunchRestore
    withVaultWrite: <T>(operation: () => Promise<T>) => Promise<T>
    isPrompting: () => boolean
    matches: (account: StoredAntigravityAccount, current: AntigravityNativeCredential) => boolean
    reconcile: (
      selectedId?: string,
      quiet?: loginView.AntigravityQuietRead
    ) => Promise<{
      vault: AntigravityAccountVault
      current: AntigravityNativeCredential | null
      fingerprint: string | null
      identifiedByLookup: boolean
    }>
    serialize: <T>(operation: () => Promise<T>, mayPrompt?: boolean) => Promise<T>
    stillIdle: () => boolean
    now: () => number
    updateSnapshot: (
      vault: AntigravityAccountVault,
      current: AntigravityNativeCredential
    ) => boolean
  },
  options: { mayPrompt?: boolean; quiet?: boolean } = {}
): Promise<string | null> {
  return prepareAntigravityLoginForLaunch(
    {
      store: deps.store,
      logins: deps.logins,
      readWithoutPrompt: deps.backend.readWithoutPrompt?.bind(deps.backend),
      launchRestore: deps.launchRestore,
      isPrompting: deps.isPrompting,
      matches: deps.matches,
      reconcile: async (id, quiet) => {
        const result = await deps.reconcile(id, quiet)
        commit.requireVerifiedLogin(result)
        return result
      },
      identifyForLaunch: (current) => deps.rewrittenLogins.identifyForLaunch(current),
      readNative: () => deps.backend.read(),
      persistVerifiedLogin: (fingerprint) =>
        deps.withVaultWrite(async () => {
          await deps.logins.known(await deps.store.read(), fingerprint, true)
        }),
      saveCurrentLogin: (vault, current, replacing) =>
        saved.saveAntigravityLogin(
          vault,
          current,
          { replacing },
          {
            store: deps.store,
            withVaultWrite: deps.withVaultWrite,
            readNative: () => deps.backend.read(),
            now: deps.now,
            matches: deps.matches,
            identifyToSave: (login, saveOptions) =>
              deps.rewrittenLogins.identifyToSave(login, saveOptions),
            updateSnapshot: deps.updateSnapshot,
            savedAs: (target, accountId, replaceId) =>
              deps.logins.savedAs(target, accountId, replaceId)
          }
        ),
      switchNative: (selected, current) =>
        commit.writeAndVerifyAntigravitySelection(
          deps.backend,
          selected,
          current,
          deps.matches,
          deps.logins
        ),
      serialize: deps.serialize
    },
    options
  )
}
