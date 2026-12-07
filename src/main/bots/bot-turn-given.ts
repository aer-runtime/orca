// What a bot chat's agent was given, as far as Orca knows: per session, in memory.
import type { BotMemoryTopics } from './bot-turn-memory-update'
import { botMemoryKnown, botTurnFingerprint as fingerprint } from './bot-turn-memory-update'
import type { BotTurnSkills } from './bot-turn-linked-skills'
import type { BotTurnMemorySnapshot } from './bot-turn-memory-receipt'
import type { BotHomeFiles } from './bot-preamble'
import {
  botLaunchedTurnRules,
  type BotLaunchedRules,
  type BotTurnRules
} from './bot-turn-rules-update'

export type BotTurnHashes = {
  soulHash: string | null
  memoryHash: string | null
}

export type BotTurnHashStore = {
  get: (sessionId: string) => BotTurnHashes | undefined
  set: (sessionId: string, hashes: BotTurnHashes) => void
}

export function mergeBotTurnGiven(
  entry: BotTurnGiven,
  fields: Partial<Omit<BotTurnGiven, 'botId' | 'folder'>>
): BotTurnGiven {
  return {
    ...entry,
    ...fields,
    ...(fields.soul !== undefined ? { soulHash: fields.soul } : {}),
    ...(fields.memory !== undefined ? { memoryHash: fields.memory } : {})
  }
}

export function updateBotTurnGiven(
  given: Map<string, BotTurnGiven>,
  sessionHashes: BotTurnHashStore,
  sessionId: string,
  fields: Partial<Omit<BotTurnGiven, 'botId' | 'folder'>>
): void {
  const entry = given.get(sessionId)
  if (!entry) {
    return
  }
  const next = mergeBotTurnGiven(entry, fields)
  given.set(sessionId, next)
  if (fields.soul !== undefined || fields.memory !== undefined) {
    sessionHashes.set(sessionId, { soulHash: next.soulHash, memoryHash: next.memoryHash })
  }
}

/** Null: the agent's copy is unknown, so the next turn sends the file. */
export type BotTurnGiven = BotTurnSkills &
  BotTurnHashes & {
    folder: string
    soul: string | null
    memory: string | null
    /** What the agent knows of MEMORY.md (`botMemoryKnown`), so a change sends only its lines; null:
     *  unknown. */
    memoryText: string | null
    /** The files as the chat last had them. A resume leaves `soul` and `memory` unknown when hashes
     *  differ or are absent, so it sends them; this only tells which of them changed. */
    lastHad: { soul: string | null; memory: string | null }
    /** memory/ as the agent has seen it; null: unknown, so the next turn takes it as seen. */
    topics: BotMemoryTopics | null
    /** memory/ when the running turn started (its key); null: unchecked. */
    topicsAtStart: string | null
    /** The other chats' section the agent was given (its key); null: none yet. */
    recentChats: string | null
    /** Volatile project & worktree tail slot hash key; null: none yet. */
    projectTailSlot?: string | null
    /** The record's version when `memory` was set: a change since by another writer is outside. */
    memoryRecord: number
    /** MEMORY.md when the running turn started; null: unchecked, so nothing it holds is the turn's. */
    memoryAtStart: string | null
    receiptAtStart: BotTurnMemorySnapshot | null
    /** The journal read through at the last turn end; null before the first. */
    scannedThrough: number | null
    /** Orca's Tools and Rules: the host's now, and what the agent holds. */
    orcaRules: BotTurnRules
  }

/** What a launch gave its agent: the files when `delivered`, and nothing yet of memory/ or turns. */
export function launchedBotTurnGiven(launch: {
  botId: string
  folder: string
  files: BotHomeFiles
  delivered: boolean
  memoryRecord: number
  skillProjects: string | null
  orcaRules: BotLaunchedRules
  /** What the session's launch before this one left. */
  prior: BotTurnGiven | undefined
  /** Persisted hashes from a previous host run, preventing full SOUL/MEMORY resend on resume. */
  persistedHashes?: BotTurnHashes
}): BotTurnGiven {
  const { files, delivered, prior, persistedHashes } = launch
  const currentSoulHash = fingerprint(files.soul)
  const currentMemoryHash = fingerprint(files.memory)
  const priorSoulHash =
    prior?.soulHash ?? prior?.soul ?? prior?.lastHad.soul ?? persistedHashes?.soulHash ?? null
  const priorMemoryHash =
    prior?.memoryHash ??
    prior?.memory ??
    prior?.lastHad.memory ??
    persistedHashes?.memoryHash ??
    null
  const soulUnchanged = !delivered && priorSoulHash !== null && priorSoulHash === currentSoulHash
  const memoryUnchanged =
    !delivered && priorMemoryHash !== null && priorMemoryHash === currentMemoryHash
  return {
    botId: launch.botId,
    folder: launch.folder,
    soul: delivered ? currentSoulHash : soulUnchanged ? priorSoulHash : null,
    memory: delivered ? currentMemoryHash : memoryUnchanged ? priorMemoryHash : null,
    soulHash: delivered ? currentSoulHash : priorSoulHash,
    memoryHash: delivered ? currentMemoryHash : priorMemoryHash,
    memoryText: delivered
      ? botMemoryKnown(null, files.memory)
      : memoryUnchanged
        ? (prior?.memoryText ?? botMemoryKnown(null, files.memory))
        : null,
    lastHad: {
      soul: priorSoulHash,
      memory: priorMemoryHash
    },
    topics: null,
    topicsAtStart: null,
    recentChats: null,
    projectTailSlot: null,
    memoryRecord: launch.memoryRecord,
    memoryAtStart: null,
    receiptAtStart: null,
    scannedThrough: null,
    skillsNow: null,
    skills: fingerprint(null),
    skillProjects: launch.skillProjects,
    orcaRules: botLaunchedTurnRules(launch.orcaRules)
  }
}
