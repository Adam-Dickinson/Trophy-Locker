// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeApi } from '@/test/fake-api'
import type { UnlockType } from '@shared/notification-sound'
import { playChime } from './chime'

vi.mock('./chime', () => ({ playChime: vi.fn() }))

class FakeSource {
  buffer: unknown = null
  onended: (() => void) | null = null
  connect = vi.fn((target: object) => target)
  start = vi.fn()
  stop = vi.fn(() => this.onended?.())
}

class FakeContext {
  currentTime = 3
  destination = {}
  source = new FakeSource()
  gain = {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  }
  close = vi.fn(() => Promise.resolve())
  decodeAudioData = vi.fn(() => decode())
  createBufferSource = () => this.source
  createGain = () => ({ gain: this.gain, connect: (target: object) => target })
}

let contexts: FakeContext[]
let decode: () => Promise<{ duration: number }>
const getCustomSound = vi.fn<(type: UnlockType) => Promise<Uint8Array | null>>()
let playNotificationSound: typeof import('./notification-sound').playNotificationSound
let stopCustomSound: typeof import('./notification-sound').stopCustomSound

const CUSTOM = {
  volume: 0.6,
  theme: 'deep',
  customNames: { common: 'a.mp3', rare: 'b.mp3', platinum: 'c.mp3' },
} as const

const started = () => contexts.filter((context) => context.source.start.mock.calls.length > 0)

beforeEach(async () => {
  vi.resetModules()
  ;({ playNotificationSound, stopCustomSound } = await import('./notification-sound'))
  contexts = []
  decode = () => Promise.resolve({ duration: 2 })
  getCustomSound.mockResolvedValue(new Uint8Array([1, 2, 3]))
  window.api = fakeApi({ getCustomSound })
  vi.stubGlobal(
    'AudioContext',
    vi.fn(function AudioContextMock() {
      const context = new FakeContext()
      contexts.push(context)
      return context
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('playNotificationSound', () => {
  it('plays the Classic chime when no sound is chosen, without asking the app for a file', async () => {
    expect(await playNotificationSound('rare', { volume: 0.6 })).toBe('played')

    expect(playChime).toHaveBeenCalledExactlyOnceWith('rare', 0.6, 'classic')
    expect(getCustomSound).not.toHaveBeenCalled()
  })

  it('plays the chosen built-in sound', async () => {
    await playNotificationSound('platinum', { volume: 0.4, theme: 'arcade' })

    expect(playChime).toHaveBeenCalledExactlyOnceWith('platinum', 0.4, 'arcade')
  })

  it('plays the custom file scaled by the volume, and closes the context when it ends', async () => {
    expect(await playNotificationSound('rare', CUSTOM)).toBe('played')

    const [context] = contexts
    expect(playChime).not.toHaveBeenCalled()
    expect(context?.gain.setValueAtTime).toHaveBeenCalledExactlyOnceWith(0.3, 3)
    expect(context?.source.start).toHaveBeenCalledOnce()
    expect(context?.close).not.toHaveBeenCalled()
    context?.source.onended?.()
    expect(context?.close).toHaveBeenCalledOnce()
  })

  it('fades a long file out and stops it at 10 seconds', async () => {
    decode = () => Promise.resolve({ duration: 90 })

    await playNotificationSound('rare', CUSTOM)

    expect(contexts[0]?.source.start).toHaveBeenCalledWith(3, 0, 10)
    expect(contexts[0]?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 13)
  })

  it('stops the custom sound that is still playing when another one starts', async () => {
    await playNotificationSound('rare', CUSTOM)
    await playNotificationSound('rare', CUSTOM)

    expect(contexts[0]?.source.stop).toHaveBeenCalledOnce()
    expect(contexts[1]?.source.stop).not.toHaveBeenCalled()
  })

  it('asks for the file of the unlock type', async () => {
    await playNotificationSound('platinum', CUSTOM)

    expect(getCustomSound).toHaveBeenCalledExactlyOnceWith('platinum')
  })

  it('plays the built-in sound for an unlock type without a file', async () => {
    expect(await playNotificationSound('uncommon', CUSTOM)).toBe('played')

    expect(playChime).toHaveBeenCalledExactlyOnceWith('uncommon', 0.6, 'deep')
    expect(getCustomSound).not.toHaveBeenCalled()
  })

  it.each([
    ['platinum', 'common'],
    ['common', 'platinum'],
  ] as const)('plays only the Platinum when %s and %s arrive together', async (first, second) => {
    await Promise.all([playNotificationSound(first, CUSTOM), playNotificationSound(second, CUSTOM)])

    expect(started()).toHaveLength(1)
    expect(getCustomSound).toHaveBeenCalledWith('platinum')
    expect(playChime).not.toHaveBeenCalled()
  })

  it('does not cut a Platinum off for a lesser unlock, until it ends', async () => {
    await playNotificationSound('platinum', CUSTOM)
    await playNotificationSound('common', CUSTOM)
    expect(started()).toHaveLength(1)

    contexts[0]?.source.onended?.()
    await playNotificationSound('common', CUSTOM)
    expect(started()).toHaveLength(2)
  })

  it('can be stopped so that any sound plays next', async () => {
    await playNotificationSound('platinum', CUSTOM)
    stopCustomSound()
    await playNotificationSound('common', CUSTOM)

    expect(contexts[0]?.source.stop).toHaveBeenCalledOnce()
    expect(started()).toHaveLength(2)
  })

  it.each([
    ['is missing', () => getCustomSound.mockResolvedValue(null)],
    ['cannot be read', () => getCustomSound.mockRejectedValue(new Error('gone'))],
    ['cannot be decoded', () => (decode = () => Promise.reject(new Error('bad audio')))],
  ])('falls back to the chosen built-in sound when the custom file %s', async (_label, arrange) => {
    arrange()

    expect(await playNotificationSound('rare', CUSTOM)).toBe('fell_back')

    expect(playChime).toHaveBeenCalledExactlyOnceWith('rare', 0.6, 'deep')
    for (const context of contexts) expect(context.close).toHaveBeenCalledOnce()
  })

  it('plays nothing when the volume is zero', async () => {
    await playNotificationSound('rare', { ...CUSTOM, volume: 0 })

    expect(contexts).toHaveLength(0)
    expect(playChime).not.toHaveBeenCalled()
  })
})
