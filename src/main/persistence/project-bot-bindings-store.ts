import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ProjectBotChatBinding } from '../../shared/project-bot/project-bot-context-contract'
import { getCanonicalUserDataPath } from './loading-store/user-data-path'

export type ProjectBotBindingsStore = {
  get: (projectId: string, botId: string) => ProjectBotChatBinding | undefined
  set: (binding: ProjectBotChatBinding) => ProjectBotChatBinding
  listByProject: (projectId: string) => ProjectBotChatBinding[]
  findProjectIdBySessionId: (sessionId: string) => string | null
  deleteBySessionId: (sessionId: string) => void
  ready?: Promise<void>
  flush?: () => Promise<void>
}

function bindingKey(projectId: string, botId: string): string {
  return `${projectId}\u0000${botId}`
}

function isValidBinding(value: unknown): value is ProjectBotChatBinding {
  if (!value || typeof value !== 'object') {
    return false
  }
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.projectId === 'string' &&
    candidate.projectId.length > 0 &&
    typeof candidate.botId === 'string' &&
    candidate.botId.length > 0 &&
    typeof candidate.sessionId === 'string' &&
    candidate.sessionId.length > 0 &&
    typeof candidate.updatedAt === 'number' &&
    Number.isSafeInteger(candidate.updatedAt) &&
    candidate.updatedAt >= 0
  )
}

/**
 * Zero-DDL atomic async file-backed store for `(projectId, botId) -> sessionId` bindings.
 * Keeps `profile-state.db` and `agent-session-domain.db` schemas completely untouched without blocking the event loop.
 */
export function createProjectBotBindingsStore(filePath: string | null): ProjectBotBindingsStore {
  const bindings = new Map<string, ProjectBotChatBinding>()
  const sessionToKey = new Map<string, string>()
  const dirtyKeys = new Set<string>()
  const deletedSessionIds = new Set<string>()
  let loaded = filePath === null
  let writeQueue: Promise<void> = Promise.resolve()

  const indexBinding = (binding: ProjectBotChatBinding): void => {
    const key = bindingKey(binding.projectId, binding.botId)
    const previous = bindings.get(key)
    if (previous && previous.sessionId !== binding.sessionId) {
      sessionToKey.delete(previous.sessionId)
    }
    const previousSessionKey = sessionToKey.get(binding.sessionId)
    if (previousSessionKey && previousSessionKey !== key) {
      bindings.delete(previousSessionKey)
    }
    bindings.set(key, binding)
    sessionToKey.set(binding.sessionId, key)
  }

  const loadPromise: Promise<void> = filePath
    ? (async () => {
        try {
          const raw = await readFile(filePath, 'utf8')
          const parsed: unknown = JSON.parse(raw)
          if (Array.isArray(parsed)) {
            for (const entry of parsed) {
              if (!isValidBinding(entry)) {
                continue
              }
              const key = bindingKey(entry.projectId, entry.botId)
              if (
                dirtyKeys.has(key) ||
                deletedSessionIds.has(entry.sessionId) ||
                sessionToKey.has(entry.sessionId)
              ) {
                continue
              }
              indexBinding(entry)
            }
          }
        } catch {
          // Missing or corrupt store starts empty and recovers on next write.
        } finally {
          loaded = true
        }
      })()
    : Promise.resolve()

  const persistSnapshot = async (): Promise<void> => {
    if (!filePath) {
      return
    }
    const tempPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
    try {
      await mkdir(dirname(filePath), { recursive: true })
      await writeFile(tempPath, JSON.stringify([...bindings.values()]), 'utf8')
      await rename(tempPath, filePath)
    } catch {
      await unlink(tempPath).catch(() => undefined)
      // Best-effort persistence: in-memory state stays authoritative for this process.
    }
  }

  const schedulePersist = (): void => {
    if (!filePath) {
      return
    }
    writeQueue = writeQueue.then(async () => {
      await loadPromise
      await persistSnapshot()
    })
  }

  return {
    get: (projectId, botId) => bindings.get(bindingKey(projectId, botId)),
    set: (binding) => {
      dirtyKeys.add(bindingKey(binding.projectId, binding.botId))
      deletedSessionIds.delete(binding.sessionId)
      indexBinding(binding)
      schedulePersist()
      return binding
    },
    listByProject: (projectId) =>
      [...bindings.values()]
        .filter((entry) => entry.projectId === projectId)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    findProjectIdBySessionId: (sessionId) => {
      const key = sessionToKey.get(sessionId)
      return key ? (bindings.get(key)?.projectId ?? null) : null
    },
    deleteBySessionId: (sessionId) => {
      deletedSessionIds.add(sessionId)
      const key = sessionToKey.get(sessionId)
      if (!key) {
        if (!loaded) {
          schedulePersist()
        }
        return
      }
      dirtyKeys.add(key)
      sessionToKey.delete(sessionId)
      bindings.delete(key)
      schedulePersist()
    },
    ready: loadPromise,
    flush: () => writeQueue
  }
}

let defaultStore: ProjectBotBindingsStore | null = null

export function getDefaultProjectBotBindingsStore(): ProjectBotBindingsStore {
  if (defaultStore) {
    return defaultStore
  }
  try {
    defaultStore = createProjectBotBindingsStore(
      join(getCanonicalUserDataPath(), 'project-bot-bindings.json')
    )
  } catch {
    defaultStore = createProjectBotBindingsStore(null)
  }
  return defaultStore
}
