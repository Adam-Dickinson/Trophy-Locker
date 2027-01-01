import { basename, join } from 'node:path'
import { ProviderError } from '@shared/errors'
import type { CustomSoundResult, NotificationSettings } from '@shared/ipc'
import {
  MAX_CUSTOM_SOUND_BYTES,
  UNLOCK_TYPES,
  type CustomSoundTarget,
  type UnlockType,
} from '@shared/notification-sound'

const MAX_NAME_LENGTH = 120

export interface CustomSoundDeps {
  readonly folder: string
  readonly chooseFile: () => Promise<string | null>
  readonly readFile: (path: string, maxBytes: number) => Promise<Uint8Array | null>
  readonly replaceFile: (path: string, bytes: Uint8Array) => Promise<void>
  readonly deleteFile: (path: string) => Promise<void>
  readonly saveName: (types: readonly UnlockType[], name: string | null) => NotificationSettings
}

export interface CustomSoundService {
  readonly choose: (target: CustomSoundTarget) => Promise<CustomSoundResult>
  readonly remove: (type: UnlockType) => Promise<NotificationSettings>
  readonly read: (type: UnlockType) => Promise<Uint8Array | null>
}

type Failure = Extract<CustomSoundResult, { ok: false }>['reason']

const FAILURE_MESSAGE: Readonly<Record<Failure, string>> = {
  cancelled: 'No file was chosen.',
  too_large: 'That file is larger than 2 MB. Choose a shorter or smaller one.',
  unsupported: 'That is not an MP3, WAV or OGG file.',
  failed: 'Trophy Locker could not copy that file. Try again, or choose another one.',
}

function fail(reason: Failure): CustomSoundResult {
  return { ok: false, reason, message: FAILURE_MESSAGE[reason] }
}

function hasText(bytes: Uint8Array, offset: number, text: string): boolean {
  return [...text].every((char, index) => bytes[offset + index] === char.charCodeAt(0))
}

function isMp3Frame(bytes: Uint8Array): boolean {
  const [first = 0, second = 0] = bytes
  const version = (second >> 3) & 0b11
  const layer = (second >> 1) & 0b11
  return first === 0xff && (second & 0xe0) === 0xe0 && version !== 0b01 && layer === 0b01
}

export function isSupportedSound(bytes: Uint8Array): boolean {
  return (
    hasText(bytes, 0, 'ID3') ||
    hasText(bytes, 0, 'OggS') ||
    (hasText(bytes, 0, 'RIFF') && hasText(bytes, 8, 'WAVE')) ||
    isMp3Frame(bytes)
  )
}

export function createCustomSoundService(deps: CustomSoundDeps): CustomSoundService {
  const storedPath = (type: UnlockType) => join(deps.folder, type)

  return {
    async choose(target) {
      const path = await deps.chooseFile()
      if (path === null) return fail('cancelled')
      try {
        const bytes = await deps.readFile(path, MAX_CUSTOM_SOUND_BYTES)
        if (bytes === null) return fail('failed')
        if (!isSupportedSound(bytes)) return fail('unsupported')
        const types = target === 'all' ? UNLOCK_TYPES : [target]
        for (const type of types) await deps.replaceFile(storedPath(type), bytes)
        const name = basename(path).slice(0, MAX_NAME_LENGTH)
        return { ok: true, settings: deps.saveName(types, name) }
      } catch (err) {
        if (err instanceof ProviderError) return fail('too_large')
        console.warn('Could not save the notification sound', err)
        return fail('failed')
      }
    },

    async remove(type) {
      const settings = deps.saveName([type], null)
      try {
        await deps.deleteFile(storedPath(type))
      } catch (err) {
        console.warn('Could not delete a notification sound', err)
      }
      return settings
    },

    async read(type) {
      try {
        return await deps.readFile(storedPath(type), MAX_CUSTOM_SOUND_BYTES)
      } catch (err) {
        console.warn('Could not read the notification sound', err)
        return null
      }
    },
  }
}
