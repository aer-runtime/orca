import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

declare const ORCA_EDITION_MODE: 'personal-fleet' | 'commercial-studio' | undefined
declare const ORCA_CLOUD_CONTROL_PLANE_URL: string | null | undefined

export const EditionModeSchema = lazyZodSchema(() =>
  z.enum(['personal-fleet', 'commercial-studio'])
)
export type EditionMode = z.infer<typeof EditionModeSchema>

export const ProjectionModeSchema = lazyZodSchema(() => z.enum(['by-project', 'by-expert']))
export type ProjectionMode = z.infer<typeof ProjectionModeSchema>

export const EditionPolicySchema = lazyZodSchema(() =>
  z.object({
    mode: EditionModeSchema,
    /** Commercial: true exposes only 1 concierge in sidebar; Personal: false exposes all experts. */
    singleConciergeUi: z.boolean(),
    /** Default concierge bot ID (when null, resolves to first concierge-role or folder='bot' bot). */
    conciergeBotId: z.string().min(1).nullable(),
    /** Cockpit default projection mode. */
    defaultProjection: ProjectionModeSchema,
    /** Whether to enable commercial humanized copy pack (Worktree->任务空间, PTY->运行环境). */
    humanizedCopyPack: z.boolean(),
    /** Closed-source cloud control plane URL; null for local personal-fleet builds. */
    cloudControlPlaneUrl: z.string().url().nullable()
  })
)
export type EditionPolicy = z.infer<typeof EditionPolicySchema>

export const DEFAULT_PERSONAL_EDITION_POLICY: EditionPolicy = {
  mode: 'personal-fleet',
  singleConciergeUi: false,
  conciergeBotId: null,
  defaultProjection: 'by-expert',
  humanizedCopyPack: false,
  cloudControlPlaneUrl: null
}

export const DEFAULT_COMMERCIAL_EDITION_POLICY: EditionPolicy = {
  mode: 'commercial-studio',
  singleConciergeUi: true,
  conciergeBotId: null,
  defaultProjection: 'by-project',
  humanizedCopyPack: true,
  cloudControlPlaneUrl: null
}

export function resolveEditionPolicy(overrides?: Partial<EditionPolicy>): EditionPolicy {
  const compiledMode: EditionMode =
    // oxlint-disable-next-line unicorn/no-typeof-undefined -- compile-time Vite define may be undeclared in Vitest
    typeof ORCA_EDITION_MODE !== 'undefined' && ORCA_EDITION_MODE === 'commercial-studio'
      ? 'commercial-studio'
      : 'personal-fleet'
  const compiledCloudUrl: string | null =
    // oxlint-disable-next-line unicorn/no-typeof-undefined -- compile-time Vite define may be undeclared in Vitest
    typeof ORCA_CLOUD_CONTROL_PLANE_URL !== 'undefined' &&
    typeof ORCA_CLOUD_CONTROL_PLANE_URL === 'string' &&
    ORCA_CLOUD_CONTROL_PLANE_URL.length > 0
      ? ORCA_CLOUD_CONTROL_PLANE_URL
      : null

  const mode = overrides?.mode ?? compiledMode
  const base =
    mode === 'commercial-studio'
      ? DEFAULT_COMMERCIAL_EDITION_POLICY
      : DEFAULT_PERSONAL_EDITION_POLICY

  return {
    ...base,
    cloudControlPlaneUrl: compiledCloudUrl,
    ...overrides,
    mode
  }
}

export type EditionConciergeCandidate = {
  id: string
  name?: string | null
  folder?: string | null
}

export function isEditionConciergeBot(
  bot: EditionConciergeCandidate,
  policy: Pick<EditionPolicy, 'conciergeBotId'>
): boolean {
  if (policy.conciergeBotId) {
    return bot.id === policy.conciergeBotId
  }
  const normalizedName = (bot.name ?? '').toLowerCase()
  const normalizedId = bot.id.toLowerCase()
  return (
    normalizedName.includes('幕僚长') ||
    normalizedName.includes('concierge') ||
    normalizedId.includes('concierge') ||
    normalizedId.includes('mausbot') ||
    bot.folder === 'bot'
  )
}
