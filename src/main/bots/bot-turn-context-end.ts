import { join } from 'node:path'
import type { AgentJournalPlainStatusItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import type { TurnEndedRows } from '../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { botMemoryChange, isEmptyBotMemoryChange } from '../../shared/bot-memory-lines'
import type { BotHomeFilesystem } from './bot-home'
import { readdGuard } from './bot-memory-readd-guard'
import { type BotMemoryRecord, tagBotMemoryFile } from './bot-memory-record'
import type { BotFirstRun } from './bot-turn-context-types'
import type { BotTurnGiven as Given } from './bot-turn-given'
import { writeBotTurnMemoryReceipt } from './bot-turn-memory-receipt'
import {
  botMemoryKnown,
  botMemoryTopicsKey,
  botTurnFingerprint as fingerprint,
  readBotMemoryTopics
} from './bot-turn-memory-update'
import {
  besideTurn,
  type BotChatJournal,
  ownerOpened,
  turnOpenedAt,
  turnRows
} from './bot-turn-rows'
import { writesHomeFile } from './bot-turn-source'

export async function reconcileBotTurnEnded(input: {
  fs: Pick<BotHomeFilesystem, 'readText' | 'replaceText' | 'writeText'> &
    Partial<Pick<BotHomeFilesystem, 'listNames' | 'statFile' | 'makeDirectory'>>
  firstRun: BotFirstRun
  chats: BotChatJournal
  record: Pick<
    BotMemoryRecord,
    'started' | 'version' | 'changedBesides' | 'after' | 'noted' | 'history'
  >
  given: Map<string, Given>
  update: (sessionId: string, fields: Partial<Omit<Given, 'botId' | 'folder'>>) => void
  entry: Given
  sessionId: string
  turnId: string
  memoryAtStart: string | null
  topicsAtStart: string | null
  receiptAtStart: Given['receiptAtStart']
  recorded: string | null
  readItems: (since: number | null) => Promise<TurnEndedRows>
  writeNote?: (clientMessageId: string, body: AgentJournalPlainStatusItem) => Promise<void>
}): Promise<string | undefined> {
  const {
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
  } = input
  const soul = await fs.readText(join(entry.folder, 'SOUL.md'))
  const since = given.get(sessionId)?.scannedThrough ?? entry.scannedThrough
  const journal = await readItems(since)
  const { items } = journal
  const turn = since === null ? items : items.filter((item) => item.sequence > since)
  if (ownerOpened(journal, turnId)) {
    firstRun.ownerTurnEnded(entry.botId, sessionId)
  }
  const own = { sessionId, scannedThrough: since, turn }
  const { label, alone } = besideTurn(own, turnOpenedAt(items, turnId), chats, () =>
    [...given]
      .filter(([id, other]) => id !== sessionId && other.botId === entry.botId)
      .map(([id, other]) => ({ sessionId: id, scannedThrough: other.scannedThrough }))
  )
  const edited = turnRows(journal, turnId, turn).some(
    ({ body }) => body.kind === 'tool-call' || body.kind === 'diff'
  )
  const topics = edited ? await readBotMemoryTopics(fs, entry.folder) : new Map()
  const hadTopics = given.get(sessionId)?.topics
  if (edited && hadTopics && botMemoryTopicsKey(hadTopics) === topicsAtStart) {
    if (botMemoryTopicsKey(topics) !== topicsAtStart && (await alone())) {
      update(sessionId, { topics })
    }
  }
  const before = recorded ?? ''
  const keepOut = await readdGuard(fs, entry, record, turn)
  const tagged = await tagBotMemoryFile(fs, entry.folder, before, label, keepOut)
  await writeBotTurnMemoryReceipt(
    {
      botId: entry.botId,
      sessionId,
      turnId,
      items,
      before: receiptAtStart,
      memory: tagged?.text,
      topics,
      edited
    },
    record,
    alone,
    writeNote
  )
  if (!tagged) {
    return undefined
  }
  const change = recorded === null ? null : botMemoryChange(recorded, tagged.text)
  const by = !change || isEmptyBotMemoryChange(change) ? null : await label()
  const scanned = journal.head ?? items.reduce((max, item) => Math.max(max, item.sequence), 0)
  const botWrote = (name: 'SOUL.md' | 'MEMORY.md'): boolean =>
    since !== null && turn.some((item) => writesHomeFile(item.body, name))
  const memory = fingerprint(tagged.text)
  const changed =
    memoryAtStart !== null &&
    memory !== memoryAtStart &&
    isEmptyBotMemoryChange(tagged.kept) &&
    edited
  const ranAlone = changed && (await alone())
  const now = given.get(sessionId) ?? entry
  const ownMemory =
    ranAlone &&
    now.memory !== null &&
    memoryAtStart === now.memory &&
    !record.changedBesides(entry.botId, sessionId, now.memoryRecord)
  update(sessionId, {
    scannedThrough: scanned,
    ...(botWrote('SOUL.md') ? { soul: fingerprint(soul) } : {}),
    ...(ownMemory
      ? {
          memory,
          memoryText: botMemoryKnown(now.memoryText, tagged.text),
          memoryRecord: record.version(entry.botId)
        }
      : {})
  })
  if (change) {
    record.noted(entry.botId, { kind: 'chat', sessionId, source: by }, change)
  }
  record.noted(entry.botId, { kind: 'kept', sessionId }, tagged.kept)
  return tagged.text
}
