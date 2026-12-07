import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { ProjectBotChatBinding } from '../../shared/project-bot/project-bot-context-contract'
import { getCanonicalUserDataPath } from './loading-store/user-data-path'

export type ProjectBotBindingsStore = {
  get: (projectId: string, botId: string) => ProjectBotChatBinding | undefined
  set: (binding: ProjectBotChatBinding) => ProjectBotChatBinding
  listByProject: (projectId: string) => ProjectBotChatBinding[]
  findProjectIdBySessionId: (sessionId: string) => string | null
  deleteBySessionId: (sessionId: string) => void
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
 * Zero-DDL atomic file-backed store for `(projectId, botId) -> sessionId` bindings.
 * Keeps `profile-state.db` and `agent-session-domain.db` schemas completely untouched.
 */
export function createProjectBotBindingsStore(filePath: string | null): ProjectBotBindingsStore {
  const bindings = new Map<string, ProjectBotChatBinding>()
  const sessionToKey = new Map<string, string>()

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

  if (filePath) {
    try {
      const raw = readFileSync(filePath, 'utf8')
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (isValidBinding(entry)) {
            indexBinding(entry)
          }
        }
      }
    } catch {
      // Missing or corrupt store starts empty and recovers on next write.
    }
  }

  const persist = (): void => {
    if (!filePath) {
      return
    }
    try {
      mkdirSync(dirname(filePath), { recursive: true })
      const tempPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
      writeFileSync(tempPath, JSON.stringify([...bindings.values()]), 'utf8')
      renameSync(tempPath, filePath)
    } catch {
      // Best-effort persistence: in-memory state stays authoritative for this process.
    }
  }

  return {
    get: (projectId, botId) => bindings.get(bindingKey(projectId, botId)),
    set: (binding) => {
      indexBinding(binding)
      persist()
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
      const key = sessionToKey.get(sessionId)
      if (!key) {
        return
      }
      sessionToKey.delete(sessionId)
      bindings.delete(key)
      persist()
    }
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
