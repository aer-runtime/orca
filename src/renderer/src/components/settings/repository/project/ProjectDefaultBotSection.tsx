import type { Project, ProjectUpdateArgs } from '../../../../../../shared/project/project-types'
import { useBots } from '@/lib/bot-catalog'
import { useTranslate } from '@/i18n/use-translate'
import { Label } from '../../../ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../ui/select'

const DEFAULT_FALLBACK_VALUE = '__default__'

type ProjectDefaultBotSectionProps = {
  project: Project | null
  updateProject?: (
    projectId: string,
    updates: ProjectUpdateArgs['updates']
  ) => void | Promise<unknown>
}

export function ProjectDefaultBotSection({
  project,
  updateProject
}: ProjectDefaultBotSectionProps): React.JSX.Element | null {
  const t = useTranslate()
  const bots = useBots()

  if (!project || !updateProject) {
    return null
  }

  const currentBotId = project.config?.defaultBotId ?? DEFAULT_FALLBACK_VALUE

  const handleChange = (value: string): void => {
    const nextBotId = value === DEFAULT_FALLBACK_VALUE ? null : value
    void updateProject(project.id, {
      config: {
        ...project.config,
        defaultBotId: nextBotId
      }
    })
  }

  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="space-y-0.5">
        <Label>{t('settings.project.defaultManagerBot.label', 'Default Manager Bot')}</Label>
        <p className="text-xs text-muted-foreground">
          {t(
            'settings.project.defaultManagerBot.description',
            'Manager bot opened for this project when switching into project context.'
          )}
        </p>
      </div>
      <Select value={currentBotId} onValueChange={handleChange}>
        <SelectTrigger className="w-[220px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_FALLBACK_VALUE}>
            {t('settings.project.defaultManagerBot.auto', 'Auto (Concierge fallback)')}
          </SelectItem>
          {bots.map((bot) => (
            <SelectItem key={bot.id} value={bot.id}>
              {bot.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
