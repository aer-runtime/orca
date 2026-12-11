import type { AgentSessionAccountHome } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import { isAntigravityIsolatedProfileHome } from '../../../antigravity/antigravity-isolated-profile'
import type { StructuredAgentSessionAcquireInput } from '../../../native-chat/agent-session-wire/providers/structured-agent-session-adapter'
import { acpSpawnWindowKey } from '../../launch/acp-launch-gate'
import { currentAcpLaunchAccount } from '../../launch/acp-structured-launch-preparation'
import type { AcpStructuredLaunch } from '../../launch/acp-structured-launch-resolution'
import type { AcpStructuredConnection } from '../../process/acp-structured-connection'
import { runTrackedLaunchRefresh } from '../../shared-server/acp-shared-server-open-coordination'
import type { AcpSharedServerPool } from '../../shared-server/acp-shared-server-pool'
import type { AcpStructuredSessionAdapterDeps } from '../acp-structured-session-adapter-deps'

export function sharedLaunchAccountKey(
  launch: AcpStructuredLaunch,
  sessionId?: string
): string | undefined {
  const { launchAccount: account } = launch.spec
  const prepared = launch.preparedAccount
  const foreign = prepared !== undefined && 'foreign' in prepared
  const login = prepared && !('foreign' in prepared) ? prepared : undefined
  return account?.usedBy?.(launch) === false || foreign
    ? undefined
    : (login?.key ?? account?.current(sessionId) ?? undefined)
}

export async function openSharedServerForSpawn(input: {
  sharedServers: AcpSharedServerPool
  deps: AcpStructuredSessionAdapterDeps
  acquire: StructuredAgentSessionAcquireInput
  sessionId: string
  cwd: string
  accountHome: AgentSessionAccountHome | undefined
  spawning: AcpStructuredLaunch
  onSpawningUpdated: (next: AcpStructuredLaunch) => void
  buildProcessLaunch: (
    current: AcpStructuredLaunch,
    cwd: string
  ) => Parameters<AcpSharedServerPool['open']>[0]['launch']
  connectionOptions: Parameters<AcpSharedServerPool['open']>[0]['options']
  closedBeforeSpawn: () => void
}): Promise<AcpStructuredConnection> {
  let currentSpawning = input.spawning
  const { spec } = currentSpawning
  let accountKey = sharedLaunchAccountKey(currentSpawning, input.sessionId)
  const directLoginRevision = currentSpawning.spec.launchAccount?.directLoginRevision
  const authSignature = currentSpawning.antigravityChatAuth
    ? JSON.stringify(currentSpawning.antigravityChatAuth)
    : undefined
  const sharedServerConfig = typeof spec.sharedServer === 'object' ? spec.sharedServer : undefined
  let pendingRefresh: Promise<unknown> | null = null
  const refreshTracker = {
    set: (run: Promise<unknown> | null) => {
      pendingRefresh = run
    },
    get: () => pendingRefresh
  }
  const effectiveHome = currentSpawning.accountHome ?? input.accountHome
  let opened: AcpStructuredConnection
  try {
    opened = await input.sharedServers.open({
      launch: input.buildProcessLaunch(currentSpawning, input.cwd),
      sessionId: input.sessionId,
      credentialStoreKey: acpSpawnWindowKey(effectiveHome),
      isolatedProfile: Boolean(effectiveHome && isAntigravityIsolatedProfileHome(effectiveHome)),
      prefixArgs: currentSpawning.prefixArgs,
      stripArgs: sharedServerConfig?.stripArgs,
      resolveArgs: sharedServerConfig?.resolveArgs,
      isolatedCwd: sharedServerConfig?.isolatedCwd,
      options: input.connectionOptions,
      version: currentSpawning.version,
      accountKey,
      refreshLaunch: () =>
        runTrackedLaunchRefresh(refreshTracker, async () => {
          const next = await currentAcpLaunchAccount(currentSpawning, input.closedBeforeSpawn, {
            force: true,
            sessionId: input.sessionId,
            pinnedAccountId: input.deps.resolveSessionAccountTarget?.(input.sessionId) ?? null
          })
          currentSpawning = next
          input.onSpawningUpdated(next)
          accountKey = sharedLaunchAccountKey(next, input.sessionId)
          const nextHome = next.accountHome ?? input.accountHome
          return {
            accountKey,
            launch: input.buildProcessLaunch(next, input.cwd),
            credentialStoreKey: acpSpawnWindowKey(nextHome),
            isolatedProfile: Boolean(nextHome && isAntigravityIsolatedProfileHome(nextHome))
          }
        }),
      authSignature,
      ...(directLoginRevision
        ? {
            loginRevision: () => (accountKey === '' ? directLoginRevision() : undefined)
          }
        : {}),
      sharedToolProvider: spec.sharedToolProcess ? spec.agent : undefined,
      privateTempDirectory: spec.privateTempDirectory,
      agent: spec.agent,
      dataDirectory: input.deps.dataDirectory,
      launchGate: spec.launchGate,
      clientInfo: input.connectionOptions.clientInfo ?? undefined,
      clientCapabilities: input.connectionOptions.clientCapabilities,
      signal: input.acquire.signal,
      closedBeforeSpawn: input.closedBeforeSpawn,
      resolveCwd: spec.processCwd,
      logger: input.deps.logger,
      onServerSpawned: (server) =>
        spec.launchAccount?.spawned?.(server, {
          sessionId: input.sessionId,
          ...(server.spec.accountKey !== undefined && { key: server.spec.accountKey })
        })
    })
  } catch (error) {
    await refreshTracker.get()?.catch(() => undefined)
    await currentSpawning.release?.().catch(() => undefined)
    throw error
  }
  if (currentSpawning.release) {
    const release = currentSpawning.release
    opened.onExit(() => void release().catch(() => undefined))
  }
  return opened
}
