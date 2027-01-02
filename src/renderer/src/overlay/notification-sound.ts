import {
  MAX_CUSTOM_SOUND_SECONDS,
  UNLOCK_TYPES,
  type ChimeTheme,
  type CustomSoundNames,
  type UnlockType,
} from '@shared/notification-sound'
import { playChime } from './chime'

export const CUSTOM_LEVEL = 0.5
const FADE_SECONDS = 0.25

export interface SoundSettings {
  readonly volume: number
  readonly theme?: ChimeTheme
  readonly customNames?: CustomSoundNames
}

export type SoundOutcome = 'played' | 'fell_back'

interface Playback {
  readonly type: UnlockType
  stop: () => void
}

let current: Playback | null = null

function outranks(type: UnlockType, other: UnlockType): boolean {
  return UNLOCK_TYPES.indexOf(type) > UNLOCK_TYPES.indexOf(other)
}

export function stopCustomSound(): void {
  current?.stop()
  current = null
}

async function startCustomSound(playback: Playback, volume: number): Promise<boolean> {
  const bytes = await window.api.getCustomSound(playback.type)
  if (!bytes) return false

  const context = new AudioContext()
  const close = () => void context.close()
  try {
    const buffer = await context.decodeAudioData(new Uint8Array(bytes).buffer)
    if (current !== playback) {
      close()
      return true
    }

    const source = context.createBufferSource()
    source.buffer = buffer
    const output = context.createGain()
    const level = volume * CUSTOM_LEVEL
    const start = context.currentTime
    output.gain.setValueAtTime(level, start)
    if (buffer.duration > MAX_CUSTOM_SOUND_SECONDS) {
      const end = start + MAX_CUSTOM_SOUND_SECONDS
      output.gain.setValueAtTime(level, end - FADE_SECONDS)
      output.gain.linearRampToValueAtTime(0, end)
    }
    source.connect(output).connect(context.destination)
    source.onended = () => {
      if (current === playback) current = null
      close()
    }
    source.start(start, 0, MAX_CUSTOM_SOUND_SECONDS)
    playback.stop = () => source.stop()
    return true
  } catch {
    close()
    return false
  }
}

async function playCustomSound(type: UnlockType, volume: number): Promise<boolean> {
  if (volume <= 0 || typeof AudioContext === 'undefined') return true
  if (current && outranks(current.type, type)) return true

  stopCustomSound()
  const playback: Playback = { type, stop: () => {} }
  current = playback
  const started = await startCustomSound(playback, volume).catch(() => false)
  if (!started && current === playback) current = null
  return started
}

export async function playNotificationSound(
  type: UnlockType,
  { volume, theme = 'classic', customNames = {} }: SoundSettings,
): Promise<SoundOutcome> {
  const hasCustomSound = customNames[type] !== undefined
  if (hasCustomSound && (await playCustomSound(type, volume))) return 'played'
  playChime(type, volume, theme)
  return hasCustomSound ? 'fell_back' : 'played'
}
