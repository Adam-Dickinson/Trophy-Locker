import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProviderError } from '@shared/errors'
import { DEFAULT_NOTIFICATION_SETTINGS, type NotificationSettings } from '@shared/ipc'
import { UNLOCK_TYPES, type UnlockType } from '@shared/notification-sound'
import { createCustomSoundService, isSupportedSound } from './custom-sound'

const MP3 = new TextEncoder().encode('ID3 some audio')
const FOLDER = join('data', 'notification-sounds')

const deps = {
  folder: FOLDER,
  chooseFile: vi.fn<() => Promise<string | null>>(),
  readFile: vi.fn<(path: string, maxBytes: number) => Promise<Uint8Array | null>>(),
  replaceFile: vi.fn<(path: string, bytes: Uint8Array) => Promise<void>>(),
  deleteFile: vi.fn<(path: string) => Promise<void>>(),
  saveName: vi.fn<(types: readonly UnlockType[], name: string | null) => NotificationSettings>(),
}
const service = createCustomSoundService(deps)

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  deps.chooseFile.mockResolvedValue('sounds/victory.mp3')
  deps.readFile.mockResolvedValue(MP3)
  deps.replaceFile.mockResolvedValue()
  deps.deleteFile.mockResolvedValue()
  deps.saveName.mockReturnValue(DEFAULT_NOTIFICATION_SETTINGS)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('choosing a custom sound', () => {
  it('copies the file for that unlock type, then saves only its name', async () => {
    const result = await service.choose('rare')

    expect(deps.replaceFile).toHaveBeenCalledExactlyOnceWith(join(FOLDER, 'rare'), MP3)
    expect(deps.saveName).toHaveBeenCalledExactlyOnceWith(['rare'], 'victory.mp3')
    expect(result).toEqual({ ok: true, settings: DEFAULT_NOTIFICATION_SETTINGS })
  })

  it('copies one file for every unlock type when asked for all', async () => {
    await service.choose('all')

    expect(deps.chooseFile).toHaveBeenCalledOnce()
    expect(deps.replaceFile.mock.calls.map(([path]) => path)).toEqual(
      UNLOCK_TYPES.map((type) => join(FOLDER, type)),
    )
    expect(deps.saveName).toHaveBeenCalledExactlyOnceWith(UNLOCK_TYPES, 'victory.mp3')
  })

  it.each([
    ['cancelled', () => deps.chooseFile.mockResolvedValue(null)],
    ['too_large', () => deps.readFile.mockRejectedValue(new ProviderError('parse', 'too big'))],
    ['unsupported', () => deps.readFile.mockResolvedValue(new TextEncoder().encode('MZ program'))],
    ['failed', () => deps.readFile.mockResolvedValue(null)],
    ['failed', () => deps.readFile.mockRejectedValue(new Error('locked'))],
  ])('reports %s and keeps the sound already saved', async (reason, arrange) => {
    arrange()

    expect(await service.choose('rare')).toMatchObject({ ok: false, reason })
    expect(deps.replaceFile).not.toHaveBeenCalled()
    expect(deps.saveName).not.toHaveBeenCalled()
  })

  it('does not select the sound when it could not be copied', async () => {
    deps.replaceFile.mockRejectedValue(new Error('disk full'))

    expect(await service.choose('rare')).toMatchObject({ ok: false, reason: 'failed' })
    expect(deps.saveName).not.toHaveBeenCalled()
  })
})

describe('removing a custom sound', () => {
  it('forgets the name and deletes the copy', async () => {
    expect(await service.remove('rare')).toBe(DEFAULT_NOTIFICATION_SETTINGS)

    expect(deps.saveName).toHaveBeenCalledExactlyOnceWith(['rare'], null)
    expect(deps.deleteFile).toHaveBeenCalledExactlyOnceWith(join(FOLDER, 'rare'))
  })

  it('still goes back to the built-in sound when the copy cannot be deleted', async () => {
    deps.deleteFile.mockRejectedValue(new Error('locked'))

    expect(await service.remove('rare')).toBe(DEFAULT_NOTIFICATION_SETTINGS)
  })
})

describe('reading the custom sound', () => {
  it('reads the copy the app keeps', async () => {
    expect(await service.read('platinum')).toBe(MP3)
    expect(deps.readFile).toHaveBeenCalledWith(join(FOLDER, 'platinum'), 2 * 1024 * 1024)
  })

  it('returns nothing when the copy cannot be read', async () => {
    deps.readFile.mockRejectedValue(new Error('locked'))

    expect(await service.read('platinum')).toBeNull()
  })
})

describe('isSupportedSound', () => {
  const text = (value: string) => new TextEncoder().encode(value)

  it.each([
    ['a tagged MP3', text('ID3xxxx')],
    ['a bare MP3', new Uint8Array([0xff, 0xfb, 0x90, 0x00])],
    ['an OGG', text('OggSxxxx')],
    ['a WAV', text('RIFF1234WAVEfmt ')],
  ])('accepts %s', (_label, bytes) => {
    expect(isSupportedSound(bytes)).toBe(true)
  })

  it.each([
    ['an empty file', new Uint8Array()],
    ['another RIFF file', text('RIFF1234AVI xxxx')],
    ['a text file starting with a byte order mark', new Uint8Array([0xff, 0xfe, 0x41, 0x00])],
    ['a JPEG', new Uint8Array([0xff, 0xd8, 0xff, 0xe0])],
  ])('refuses %s', (_label, bytes) => {
    expect(isSupportedSound(bytes)).toBe(false)
  })
})
