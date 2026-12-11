// A running bot chat hears of outside memory changes and receipts its own committed writes.
import { join } from 'node:path'
import { BoundedMap } from '../../shared/collections/bounded-map'
import type { AgentJournalMessageItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import {
  botMemoryTopicsKey,
  botMemoryTopicsUpdateText,
  botMemoryUpdateText,
  botMemoryKnown,
  botSoulUpdateText,
  botTurnFingerprint as fingerprint,
  readBotMemoryTopics
} from './bot-turn-memory-update'
import type { BotRecentChatsSection } from './bot-recent-chats'
import { type BotTurnNoteRead, withNoteGiven } from './bot-active-work'
import {
  type BotTurnLinkedSkills,
  linkedProjectsKey,
  linkedSkillsUpdate as skillsUpdate,
  NO_BOT_TURN_LINKED_SKILLS,
  relinkedSkills
} from './bot-turn-linked-skills'
import type { BotTurnContext, BotFirstRun, Held } from './bot-turn-context-types'
import type { StructuredAgentSessionTurnContextPlan as TurnPlan } from '../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { botLaunchedInstructions, withBotRulesUpdate } from './bot-turn-rules-update'
import {
  type BotTurnGiven as Given,
  type BotTurnHashStore,
  type BotTurnHashes,
  launchedBotTurnGiven,
  updateBotTurnGiven
} from './bot-turn-given'
import { NO_BOT_CHAT_JOURNAL } from './bot-turn-rows'
import { botContextNoteBody, type BotContextChange } from '../../shared/bots/bot-context-note'
import { readBotHomeFiles } from './bot-preamble'
import type { BotHomeFilesystem } from './bot-home'
import { type BotMemoryRecord, createBotMemoryRecord } from './bot-memory-record'
import { reconcileBotTurnEnded } from './bot-turn-context-end'

export { BOT_MEMORY_UPDATED_NOTE } from '../../shared/bots/bot-memory-updated-note'

export type { BotTurnContext, BotFirstRun } from './bot-turn-context-types'

const NO_FIRST_RUN: BotFirstRun = { rules: () => null, ownerTurnEnded: () => {} }

export function createBotTurnContext(
  fs: Pick<BotHomeFilesystem, 'readText' | 'replaceText' | 'writeText'> &
    Partial<Pick<BotHomeFilesystem, 'listNames' | 'statFile' | 'makeDirectory'>>,
  /** A new bot's first run in a session: its rules ride each turn there, until the owner's turn ends. */
  firstRun: BotFirstRun = NO_FIRST_RUN,
  /** Any conversation's rows, so a turn end hears of outside turns still running beside it. */
  chats = NO_BOT_CHAT_JOURNAL,
  /** Which worker a turn's conversation handed its code work to. */
  workNote: (
    sessionId: string,
    message: AgentJournalMessageItem
  ) => Promise<string | null> = async () => null,
  /** Each bot's MEMORY.md as Orca last recorded it, which Forget also updates. */
  record: Pick<
    BotMemoryRecord,
    'started' | 'version' | 'changedBesides' | 'after' | 'noted' | 'history'
  > = createBotMemoryRecord(fs),
  linkedSkills: BotTurnLinkedSkills = NO_BOT_TURN_LINKED_SKILLS,
  /** What the bot's other chats did lately, as this turn's message may hear of it. */
  recentChats: (
    botId: string,
    sessionId: string
  ) => Promise<BotRecentChatsSection | null> = async () => null,
  /** Idle work for this chat and, outside automation runs, its owner-question reminders. */
  unansweredQuestionNote: BotTurnNoteRead = async () => null,
  /** Current metadata, so a rename also reaches an already-running chat. */
  currentBotName: (botId: string) => string | null = () => null,
  /** Optional persisted hash store for session resume deduplication across restarts. */
  sessionHashes: BotTurnHashStore = new BoundedMap<string, BotTurnHashes>({ maxEntries: 2_000 }),
  /** Optional volatile project & worktree tail slot reader (injected per turn only when changed). */
  projectTailSlot: (sessionId: string) => { key: string; text: string } | null = () => null
): BotTurnContext {
  // Per session, in memory: after a host restart, `launched` says what the relaunched agent read.
  const given = new Map<string, Given>()
  const update = (sessionId: string, fields: Partial<Omit<Given, 'botId' | 'folder'>>): void =>
    updateBotTurnGiven(given, sessionHashes, sessionId, fields)
  /** A project linked or unlinked since launch makes the list the agent should have now. */
  const relinked = async (sessionId: string, entry: Given): Promise<Given> => {
    const next = await relinkedSkills(linkedSkills, sessionId, entry)
    if (next) {
      update(sessionId, next)
    }
    return given.get(sessionId) ?? entry
  }
  /** Orca's Tools and Rules, under the bot's current name, go first, where they outrank memory. */
  const withOrcaRules = (sessionId: string, entry: Given, held: Held, plan: TurnPlan | null) => {
    const known = { ...entry.orcaRules, name: currentBotName(entry.botId) ?? entry.orcaRules.name }
    return withBotRulesUpdate(known, held, plan, (orcaRules) => update(sessionId, { orcaRules }))
  }
  return {
    launched: (sessionId, botId, folder, files, delivered, orcaRules) => {
      record.started(botId, files.memory)
      const next = launchedBotTurnGiven({
        botId,
        folder,
        files,
        delivered,
        memoryRecord: record.version(botId),
        skillProjects: linkedProjectsKey(linkedSkills.launchScanned(sessionId)),
        orcaRules,
        prior: given.get(sessionId),
        persistedHashes: sessionHashes.get(sessionId)
      })
      given.set(sessionId, next)
      sessionHashes.set(sessionId, { soulHash: next.soulHash, memoryHash: next.memoryHash })
      // What memory/ held at launch is what the agent can have read; a turn before this lands takes it.
      void readBotMemoryTopics(fs, folder).then((topics) => {
        if (given.get(sessionId)?.topics === null) {
          update(sessionId, { topics })
        }
      })
    },
    linkedSkillsLaunched: (sessionId, section, delivered) =>
      update(sessionId, { skillsNow: section, skills: delivered ? fingerprint(section) : null }),
    // A worker's report or an attachment starts turns too; the skills replacement must not wait for
    // a person's words.
    launchedInstructions: (sessionId) => {
      const entry = given.get(sessionId)
      return entry ? botLaunchedInstructions(entry.orcaRules) : null
    },
    launchUpdate: async (sessionId, message, held) => {
      const stored = given.get(sessionId)
      if (!stored) {
        return null
      }
      const receiptVersion = record.version(stored.botId)
      const [entry, memory, topics, unanswered] = await Promise.all([
        relinked(sessionId, stored),
        fs.readText(join(stored.folder, 'MEMORY.md')),
        readBotMemoryTopics(fs, stored.folder),
        unansweredQuestionNote(sessionId, stored.botId, message).catch(() => null)
      ])
      update(sessionId, {
        memoryAtStart: fingerprint(memory),
        receiptAtStart: { memory, topics, version: receiptVersion },
        topicsAtStart: botMemoryTopicsKey(topics),
        ...(entry.topics ? {} : { topics })
      })
      const rules = firstRun.rules(stored.botId, sessionId)
      const skillsNow = skillsUpdate(entry)
      const text = [rules, skillsNow?.text, unanswered?.text].filter(Boolean)
      const taken = withNoteGiven(unanswered, () =>
        skillsNow ? update(sessionId, { skills: skillsNow.skills }) : undefined
      )
      const plan = text.length === 0 ? null : { text: text.join('\n\n'), given: taken }
      return withOrcaRules(sessionId, entry, held, plan)
    },
    plan: async (sessionId, message, held, clientMessageId) => {
      const stored = given.get(sessionId)
      if (!stored) {
        return null
      }
      const receiptVersion = record.version(stored.botId)
      const [entry, files, work, topics, recent, unanswered] = await Promise.all([
        relinked(sessionId, stored),
        readBotHomeFiles(fs, stored.folder),
        workNote(sessionId, message).catch(() => null),
        readBotMemoryTopics(fs, stored.folder),
        recentChats(stored.botId, sessionId).catch(() => null),
        unansweredQuestionNote(sessionId, stored.botId, message, clientMessageId).catch(() => null)
      ])
      const soul = fingerprint(files.soul)
      const memory = fingerprint(files.memory)
      const memoryRecord = record.version(entry.botId)
      update(sessionId, {
        memoryAtStart: memory,
        receiptAtStart: { memory: files.memory, topics, version: receiptVersion },
        topicsAtStart: botMemoryTopicsKey(topics),
        ...(entry.topics ? {} : { topics })
      })
      const skillsNow = skillsUpdate(entry)
      const rules = firstRun.rules(entry.botId, sessionId)
      const memoryNow =
        memory !== entry.memory ? botMemoryUpdateText(entry.memoryText, files.memory) : null
      const topicsNow = entry.topics ? botMemoryTopicsUpdateText(entry.topics, topics) : null
      const tailSlot = projectTailSlot(sessionId)
      const soulNow = soul !== entry.soul ? botSoulUpdateText(files.soul) : null
      // The row names only a file that differs from what the chat last had, not a resume's resend.
      const changed: BotContextChange[] = [
        ...(soul !== (entry.soul ?? entry.lastHad.soul) ? ['soul' as const] : []),
        ...((memoryNow && memory !== (entry.memory ?? entry.lastHad.memory)) || topicsNow
          ? ['memory' as const]
          : [])
      ]
      const updates = [
        soulNow,
        memoryNow,
        topicsNow,
        skillsNow?.text,
        recent && recent.key !== entry.recentChats ? recent.text : null,
        tailSlot && tailSlot.key !== entry.projectTailSlot ? tailSlot.text : null
      ].filter(Boolean)
      const workNotes = [work, unanswered?.text].filter(Boolean)
      if (updates.length === 0 && !rules && workNotes.length === 0) {
        return withOrcaRules(sessionId, entry, held, null)
      }
      return withOrcaRules(sessionId, entry, held, {
        text: [...(rules ? [rules] : []), ...updates, ...workNotes].join('\n\n'),
        ...(changed.length > 0
          ? { note: botContextNoteBody({ botId: entry.botId, changed }) }
          : {}),
        given: withNoteGiven(unanswered, () =>
          update(sessionId, {
            soul,
            memory,
            memoryText: botMemoryKnown(entry.memoryText, files.memory),
            memoryRecord,
            topics,
            ...(recent ? { recentChats: recent.key } : {}),
            ...(tailSlot ? { projectTailSlot: tailSlot.key } : {}),
            ...(skillsNow ? { skills: skillsNow.skills } : {})
          })
        )
      })
    },
    handedOver: (sessionId) =>
      update(sessionId, { memoryAtStart: null, topicsAtStart: null, receiptAtStart: null }),
    // The bot's own SOUL.md or MEMORY.md edit is what its next turn already knows; any other change
    // stays unrecorded so the next turn sends it. A MEMORY.md change made during the turn is the
    // bot's own, however it wrote it, unless Orca saw another writer: a record change (another
    // chat's turn end, Settings, Forget, Undo, tidy-up) or a turn of another chat running beside it.
    // One made before the turn started is never its own. SOUL.md, which has no record, counts only
    // the turn's edit rows.
    turnEnded: (sessionId, turnId, readItems, writeNote) => {
      const entry = given.get(sessionId)
      if (!entry) {
        return
      }
      const { memoryAtStart, topicsAtStart, receiptAtStart } = entry
      update(sessionId, { memoryAtStart: null, topicsAtStart: null, receiptAtStart: null })
      void record
        .after(
          entry.botId,
          (recorded) =>
            reconcileBotTurnEnded({
              fs,
              firstRun,
              chats,
              record,
              given,
              update,
              entry,
              sessionId,
              turnId,
              memoryAtStart,
              topicsAtStart,
              receiptAtStart,
              recorded,
              readItems,
              writeNote
            }),
          sessionId
        )
        .catch(() => {})
    }
  }
}
