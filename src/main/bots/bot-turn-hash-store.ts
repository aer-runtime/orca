import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { BoundedMap } from '../../shared/collections/bounded-map'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import type { BotTurnHashStore, BotTurnHashes } from './bot-turn-given'

const DEFAULT_MAX_HASH_ENTRIES = 2_000

export type PersistentBotTurnHashStore = BotTurnHashStore & {
  ready: Promise<void>
  flush: () => Promise<void>
}

function isValidHashes(value: unknown): value is BotTurnHashes {
  if (!value || typeof value !== 'object') {
    return false
  }
  const record = value as Record<string, unknown>
  const validField = (v: unknown) => v === null || typeof v === 'string'
  return validField(record.soulHash) && validField(record.memoryHash)
}

/**
 * Bounded, atomic async file-backed store for per-session SOUL.md and MEMORY.md hashes.
 * Survives Orca restarts so resumed sessions do not resend unchanged files without blocking the event loop.
 */
export function createPersistentBotTurnHashStore(
  filePath: string | null,
  maxEntries = DEFAULT_MAX_HASH_ENTRIES
): PersistentBotTurnHashStore {
  const map = new BoundedMap<string, BotTurnHashes>({ maxEntries })
  const writtenInMemory = new Set<string>()
  let writeQueue: Promise<void> = Promise.resolve()

  const loadPromise: Promise<void> = filePath
    ? (async () => {
        try {
          const raw = await readFile(filePath, 'utf8')
          const parsed: unknown = JSON.parse(raw)
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            for (const [sessionId, entry] of Object.entries(parsed)) {
              if (!writtenInMemory.has(sessionId) && isValidHashes(entry)) {
                map.set(sessionId, { soulHash: entry.soulHash, memoryHash: entry.memoryHash })
              }
            }
          }
        } catch {
          // Missing or corrupt cache starts empty and heals on next write.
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
      const snapshot: Record<string, BotTurnHashes> = {}
      for (const [key, value] of map.entries()) {
        snapshot[key] = value
      }
      await writeFile(tempPath, JSON.stringify(snapshot), 'utf8')
      await rename(tempPath, filePath)
    } catch {
      await unlink(tempPath).catch(() => undefined)
      // Best-effort persistence: in-memory cache remains valid for this run.
    }
  }

  return {
    get: (sessionId) => map.get(sessionId),
    set: (sessionId, hashes) => {
      writtenInMemory.add(sessionId)
      map.set(sessionId, hashes)
      if (!filePath) {
        return
      }
      writeQueue = writeQueue.then(async () => {
        await loadPromise
        await persistSnapshot()
      })
    },
    ready: loadPromise,
    flush: () => writeQueue
  }
}

export function createDefaultBotTurnHashStore(): PersistentBotTurnHashStore {
  try {
    return createPersistentBotTurnHashStore(
      join(getCanonicalUserDataPath(), 'bot-turn-hashes.json')
    )
  } catch {
    return createPersistentBotTurnHashStore(null)
  }
}
