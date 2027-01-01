import { useState } from 'react'
import { FolderOpen, Music, Volume2 } from 'lucide-react'
import { Button } from '@/components/Button'
import { Select, type SelectOption } from '@/components/Select'
import { playNotificationSound, stopCustomSound } from '@/overlay/notification-sound'
import type { NotificationSettings, NotificationSettingsPatch } from '@shared/ipc'
import {
  CHIME_THEMES,
  CHIME_THEME_LABEL,
  UNLOCK_TYPES,
  UNLOCK_TYPE_LABEL,
  type ChimeTheme,
  type CustomSoundTarget,
  type NotificationSound,
  type UnlockType,
} from '@shared/notification-sound'
import { SettingCard, SettingRow, Switch } from './SettingParts'
import { UnlockSoundRow } from './UnlockSoundRow'

interface SoundSectionProps {
  sound: NotificationSound
  patch: (next: NotificationSettingsPatch) => Promise<void>
  onSettings: (settings: NotificationSettings) => void
}

const THEME_OPTIONS: readonly SelectOption<ChimeTheme>[] = CHIME_THEMES.map((theme) => ({
  id: theme,
  label: CHIME_THEME_LABEL[theme],
}))

function cannotPlay(type: UnlockType): string {
  return `Trophy Locker can’t play the file for ${UNLOCK_TYPE_LABEL[type]}, so you will hear the built-in sound instead. Try another file.`
}

export function SoundSection({ sound, patch, onSettings }: SoundSectionProps) {
  const [problem, setProblem] = useState<string | null>(null)

  async function play(type: UnlockType, next: NotificationSound) {
    stopCustomSound()
    const outcome = await playNotificationSound(type, next)
    setProblem(outcome === 'fell_back' ? cannotPlay(type) : null)
  }

  async function chooseFile(target: CustomSoundTarget) {
    const result = await window.api.chooseCustomSound(target)
    if (result.ok) {
      onSettings(result.settings)
      await play(target === 'all' ? 'common' : target, result.settings.sound)
    } else if (result.reason !== 'cancelled') {
      setProblem(result.message)
    }
  }

  async function removeFile(type: UnlockType) {
    stopCustomSound()
    setProblem(null)
    onSettings(await window.api.removeCustomSound(type))
  }

  return (
    <SettingCard icon={Volume2} title="Sound" description="What you hear when a toast appears">
      <SettingRow label="Play a sound">
        <Switch
          label="Play a sound"
          on={sound.enabled}
          onToggle={() => void patch({ sound: { enabled: !sound.enabled } })}
        />
      </SettingRow>

      <SettingRow label="Volume">
        <span className="w-10.5 text-right text-sm font-semibold">
          {Math.round(sound.volume * 100)}%
        </span>
        <input
          type="range"
          aria-label="Volume"
          min={0}
          max={1}
          step={0.05}
          value={sound.volume}
          onChange={(event) => void patch({ sound: { volume: Number(event.target.value) } })}
          className="w-50 accent-primary"
        />
      </SettingRow>

      <SettingRow label="Built-in sound" description="Gets bigger for rarer unlocks.">
        <Select
          label="Built-in sound"
          icon={Music}
          options={THEME_OPTIONS}
          value={sound.theme}
          onChange={(theme) => void patch({ sound: { theme } })}
        />
      </SettingRow>

      <SettingRow
        label="Your own sounds"
        description="MP3, WAV or OGG, up to 2 MB each. The first 10 seconds play."
      >
        <Button variant="secondary" onClick={() => void chooseFile('all')}>
          <span className="flex items-center gap-2">
            <FolderOpen size={16} aria-hidden="true" />
            Use one for all…
          </span>
        </Button>
      </SettingRow>

      {problem && (
        <p role="alert" className="pb-4 text-[13px] leading-5 text-danger">
          {problem}
        </p>
      )}

      <ul aria-label="Sound for each unlock type" className="flex flex-col gap-2">
        {UNLOCK_TYPES.map((type) => (
          <UnlockSoundRow
            key={type}
            label={UNLOCK_TYPE_LABEL[type]}
            fileName={sound.customNames[type]}
            builtInName={CHIME_THEME_LABEL[sound.theme]}
            canPlay={sound.volume > 0}
            onPlay={() => void play(type, sound)}
            onChoose={() => void chooseFile(type)}
            onRemove={() => void removeFile(type)}
          />
        ))}
      </ul>
    </SettingCard>
  )
}
