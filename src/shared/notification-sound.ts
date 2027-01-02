import { RARITIES, RARITY_LABEL } from './rarity'

export const CHIME_THEMES = ['classic', 'arcade', 'bell', 'deep'] as const
export type ChimeTheme = (typeof CHIME_THEMES)[number]

export const CHIME_THEME_LABEL: Readonly<Record<ChimeTheme, string>> = {
  classic: 'Classic',
  arcade: 'Arcade',
  bell: 'Soft bell',
  deep: 'Deep',
}

export const UNLOCK_TYPES = [...RARITIES, 'platinum'] as const
export type UnlockType = (typeof UNLOCK_TYPES)[number]

export const UNLOCK_TYPE_LABEL: Readonly<Record<UnlockType, string>> = {
  ...RARITY_LABEL,
  platinum: 'Platinum',
}

export const CUSTOM_SOUND_TARGETS = [...UNLOCK_TYPES, 'all'] as const
export type CustomSoundTarget = (typeof CUSTOM_SOUND_TARGETS)[number]

export const CUSTOM_SOUND_EXTENSIONS = ['mp3', 'wav', 'ogg'] as const
export const MAX_CUSTOM_SOUND_BYTES = 2 * 1024 * 1024
export const MAX_CUSTOM_SOUND_SECONDS = 10

export type CustomSoundNames = Readonly<Partial<Record<UnlockType, string>>>

export interface NotificationSound {
  readonly enabled: boolean
  readonly volume: number
  readonly theme: ChimeTheme
  readonly customNames: CustomSoundNames
}
