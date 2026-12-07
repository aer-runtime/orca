import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { BoundedMap } from '../../shared/collections/bounded-map'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import type { BotTurnHashStore, BotTurnHashes } from './bot-turn-given'

const DEFAULT_MAX_HASH_ENTRIES = 2_000

function isValidHashes(value: unknown): value is BotTurnHashes {
  if (!value || typeof value !== 'object') {
    return false
  }
  const record = value as Record<string, unknown>
  const validField = (v: unknown) => v === null || typeof v === 'string'
  return validField(record.soulHash) && validField(record.memoryHash)
}

/**
 * Bounded, atomic file-backed store for per-session SOUL.md and MEMORY.md hashes.
 * Survives Orca restarts so resumed sessions do not resend unchanged files.
 */
export function createPersistentBotTurnHashStore(
  filePath: string | null,
  maxEntries = DEFAULT_MAX_HASH_ENTRIES
): BotTurnHashStore {
  const map = new BoundedMap<string, BotTurnHashes>({ maxEntries })

  if (filePath) {
    try {
      const raw = readFileSync(filePath, 'utf8')
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [sessionId, entry] of Object.entries(parsed)) {
          if (isValidHashes(entry)) {
            map.set(sessionId, { soulHash: entry.soulHash, memoryHash: entry.memoryHash })
          }
        }
      }
    } catch {
      // Missing or corrupt cache starts empty and heals on next write.
    }
  }

  return {
    get: (sessionId) => map.get(sessionId),
    set: (sessionId, hashes) => {
      map.set(sessionId, hashes)
      if (!filePath) {
        return
      }
      try {
        mkdirSync(dirname(filePath), { recursive: true })
        const snapshot: Record<string, BotTurnHashes> = {}
        for (const [key, value] of map.entries()) {
          snapshot[key] = value
        }
        const tempPath = `${filePath}.${process.pid}.tmp`
        writeFileSync(tempPath, JSON.stringify(snapshot), 'utf8')
        renameSync(tempPath, filePath)
      } catch {
        // Best-effort persistence: in-memory cache remains valid for this run.
      }
    }
  }
}

export function createDefaultBotTurnHashStore(): BotTurnHashStore {
  try {
    return createPersistentBotTurnHashStore(
      join(getCanonicalUserDataPath(), 'bot-turn-hashes.json')
    )
  } catch {
    return createPersistentBotTurnHashStore(null)
  }
}
