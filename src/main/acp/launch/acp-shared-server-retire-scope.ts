export type AcpSharedServerRetireScope =
  | 'direct'
  | 'all'
  | 'host-shared'
  | { accountKey: string }
  | { exceptAccountKey: string }

/** Whether a process login identity falls under a login-invalidation retirement scope. */
export function matchesSharedServerRetireIdentity(
  accountKey: string | undefined,
  hasLoginRevision: boolean,
  scope: AcpSharedServerRetireScope,
  isolatedProfile = false
): boolean {
  if (scope === 'direct') {
    return hasLoginRevision
  }
  if (scope === 'all') {
    return accountKey !== undefined || hasLoginRevision
  }
  if (scope === 'host-shared') {
    return !isolatedProfile && (accountKey !== undefined || hasLoginRevision)
  }
  if ('accountKey' in scope) {
    return accountKey === scope.accountKey
  }
  return (accountKey !== undefined || hasLoginRevision) && accountKey !== scope.exceptAccountKey
}

export type AcpSharedServerArgsResolver = (input: {
  command: string
  prefixArgs: readonly string[]
  args: readonly string[]
  env: Readonly<Record<string, string>>
  cwd?: string
  signal?: AbortSignal
}) => Promise<readonly string[]> | readonly string[]
