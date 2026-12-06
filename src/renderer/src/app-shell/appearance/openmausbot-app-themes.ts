import {
  completePluginAppThemeTokens,
  type PluginThemeRegistration
} from '../../../../shared/plugins/artifacts/plugin-theme-artifact'

const PLUGIN_KEY = 'orca.openmausbot'
const PLUGIN_NAME = 'OpenMausBot'
const REVISION = 'openmausbot-v5-1'

function createCuratedTheme({
  slug,
  label,
  base,
  tokens
}: {
  slug: string
  label: string
  base: 'light' | 'dark'
  tokens: Record<string, string>
}): PluginThemeRegistration {
  return {
    id: `plugin:${PLUGIN_KEY}/${slug}`,
    revision: REVISION,
    pluginKey: PLUGIN_KEY,
    pluginName: PLUGIN_NAME,
    label,
    base,
    tokens: completePluginAppThemeTokens(tokens)
  }
}

export const OPENMAUSBOT_APP_THEMES: readonly PluginThemeRegistration[] = [
  createCuratedTheme({
    slug: 't3-stardust',
    label: 'T3 Stardust',
    base: 'light',
    tokens: {
      '--background': '#ffffff',
      '--foreground': '#181e29',
      '--card': '#ffffff',
      '--card-foreground': '#181e29',
      '--sidebar': '#f1f3f5',
      '--sidebar-foreground': '#24292f',
      '--worktree-sidebar': '#f1f3f5',
      '--worktree-sidebar-foreground': '#24292f',
      '--muted': '#eef0f3',
      '--muted-foreground': '#57606a',
      '--border': '#e5e7eb',
      '--primary': '#ff5630',
      '--primary-foreground': '#ffffff',
      '--text-link': '#e0431d',
      '--theme-accent-foreground': '#ffffff',
      '--chat-user-message': '#eef1f5',
      '--chat-inline-code': '#eef0f3',
      '--chat-inline-code-foreground': '#1e293b',
      '--chat-inline-code-border': 'transparent',
      '--chat-code-block': '#f4f6f8'
    }
  }),
  createCuratedTheme({
    slug: 'washi-celadon',
    label: 'Washi Celadon',
    base: 'light',
    tokens: {
      '--background': '#fafbf8',
      '--foreground': '#19221d',
      '--card': '#fafbf8',
      '--card-foreground': '#19221d',
      '--sidebar': '#eaece6',
      '--sidebar-foreground': '#25302a',
      '--worktree-sidebar': '#eaece6',
      '--worktree-sidebar-foreground': '#25302a',
      '--muted': '#e7ece4',
      '--muted-foreground': '#45524b',
      '--border': '#d6ded4',
      '--primary': '#2d634e',
      '--primary-foreground': '#fafbf8',
      '--text-link': '#2d634e',
      '--theme-accent-foreground': '#fafbf8',
      '--chat-user-message': '#e4eae2',
      '--chat-inline-code': '#ebf0eb',
      '--chat-inline-code-foreground': '#1f3b30',
      '--chat-inline-code-border': 'transparent',
      '--chat-code-block': '#f2f5f0'
    }
  }),
  createCuratedTheme({
    slug: 'stripe-parchment',
    label: 'Stripe Parchment',
    base: 'light',
    tokens: {
      '--background': '#fdfbf6',
      '--foreground': '#1b1713',
      '--card': '#fdfbf6',
      '--card-foreground': '#1b1713',
      '--sidebar': '#efe8da',
      '--sidebar-foreground': '#2c251e',
      '--worktree-sidebar': '#efe8da',
      '--worktree-sidebar-foreground': '#2c251e',
      '--muted': '#eae2d4',
      '--muted-foreground': '#5c5044',
      '--border': '#dfd4c3',
      '--primary': '#8b3e26',
      '--primary-foreground': '#fdfbf6',
      '--text-link': '#8b3e26',
      '--theme-accent-foreground': '#fdfbf6',
      '--chat-user-message': '#ebe3d5',
      '--chat-inline-code': '#efe8db',
      '--chat-inline-code-foreground': '#4e2a1b',
      '--chat-inline-code-border': 'transparent',
      '--chat-code-block': '#f4eee2'
    }
  }),
  createCuratedTheme({
    slug: 'moonlight-slate',
    label: 'Moonlight Slate',
    base: 'dark',
    tokens: {
      '--background': '#0b0c0e',
      '--foreground': '#f4f4f6',
      '--card': '#131418',
      '--card-foreground': '#f4f4f6',
      '--sidebar': '#111215',
      '--sidebar-foreground': '#d4d7df',
      '--worktree-sidebar': '#111215',
      '--worktree-sidebar-foreground': '#d4d7df',
      '--muted': '#1b1d24',
      '--muted-foreground': '#a4a9b6',
      '--border': '#232630',
      '--primary': '#cfa06b',
      '--primary-foreground': '#0b0c0e',
      '--text-link': '#cfa06b',
      '--theme-accent-foreground': '#0b0c0e',
      '--chat-user-message': '#1e212a',
      '--chat-inline-code': '#181a22',
      '--chat-inline-code-foreground': '#e0b684',
      '--chat-inline-code-border': 'transparent',
      '--chat-code-block': '#101217'
    }
  }),
  createCuratedTheme({
    slug: 'twilight-velvet',
    label: 'Twilight Velvet',
    base: 'dark',
    tokens: {
      '--background': '#141318',
      '--foreground': '#ece6dd',
      '--card': '#1a1820',
      '--card-foreground': '#ece6dd',
      '--sidebar': '#17151c',
      '--sidebar-foreground': '#ddd6cc',
      '--worktree-sidebar': '#17151c',
      '--worktree-sidebar-foreground': '#ddd6cc',
      '--muted': '#24212c',
      '--muted-foreground': '#afa79f',
      '--border': '#2e2a37',
      '--primary': '#d6a46d',
      '--primary-foreground': '#141318',
      '--text-link': '#d6a46d',
      '--theme-accent-foreground': '#141318',
      '--chat-user-message': '#272330',
      '--chat-inline-code': '#221e2b',
      '--chat-inline-code-foreground': '#e5be91',
      '--chat-inline-code-border': 'transparent',
      '--chat-code-block': '#18161e'
    }
  })
]

const CURATED_THEME_IDS = new Set<string>(OPENMAUSBOT_APP_THEMES.map((theme) => theme.id))

export function isOpenMausBotAppThemeId(id: string | null | undefined): boolean {
  return typeof id === 'string' && CURATED_THEME_IDS.has(id)
}

export function withOpenMausBotAppThemes(
  pluginThemes: readonly PluginThemeRegistration[]
): PluginThemeRegistration[] {
  const existing = new Set(pluginThemes.map((theme) => theme.id))
  return [...OPENMAUSBOT_APP_THEMES.filter((theme) => !existing.has(theme.id)), ...pluginThemes]
}
