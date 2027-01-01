import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CHIME_THEMES,
  UNLOCK_TYPES,
  type ChimeTheme,
  type UnlockType,
} from '@shared/notification-sound'
import { ECHO_SECONDS, MASTER_LEVEL, POP, chimeDuration, playChime } from './chime'
import { CHIME_SCORES, type ChimeEvent } from './chime-scores'

const SAMPLE_RATE = 48000

class FakeParam {
  value = 0
  setValueAtTime = vi.fn()
  linearRampToValueAtTime = vi.fn()
  exponentialRampToValueAtTime = vi.fn()
  setTargetAtTime = vi.fn()
}

class FakeNode {
  targets: object[] = []
  connect = vi.fn((target: object) => {
    this.targets.push(target)
    return target
  })
}

class FakeGain extends FakeNode {
  gain = new FakeParam()
}

class FakeOscillator extends FakeNode {
  type = ''
  frequency = new FakeParam()
  start = vi.fn()
  stop = vi.fn()
}

class FakeBuffer {
  readonly channels: Float32Array[]

  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
  ) {
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
  }

  getChannelData(channel: number): Float32Array {
    const data = this.channels[channel]
    if (!data) throw new Error(`no channel ${channel}`)
    return data
  }
}

class FakeBufferSource extends FakeNode {
  buffer: FakeBuffer | null = null
  start = vi.fn()
  stop = vi.fn()
}

class FakeConvolver extends FakeNode {
  normalize = true
  buffer: FakeBuffer | null = null
}

class FakeAudioContext {
  currentTime = 0
  sampleRate = SAMPLE_RATE
  destination = new FakeNode()
  close = vi.fn()
  gains: FakeGain[] = []
  oscillators: FakeOscillator[] = []
  sources: FakeBufferSource[] = []
  convolvers: FakeConvolver[] = []

  createGain(): FakeGain {
    const node = new FakeGain()
    this.gains.push(node)
    return node
  }

  createOscillator(): FakeOscillator {
    const node = new FakeOscillator()
    this.oscillators.push(node)
    return node
  }

  createBufferSource(): FakeBufferSource {
    const node = new FakeBufferSource()
    this.sources.push(node)
    return node
  }

  createConvolver(): FakeConvolver {
    const node = new FakeConvolver()
    this.convolvers.push(node)
    return node
  }

  createBuffer(channels: number, length: number, sampleRate: number): FakeBuffer {
    return new FakeBuffer(channels, length, sampleRate)
  }

  get output(): FakeGain {
    const node = this.gains.find((gain) => gain.targets.includes(this.destination))
    if (!node) throw new Error('nothing reaches the speakers')
    return node
  }
}

let created: FakeAudioContext[]

function playOnce(sound: UnlockType, volume = 0.6, theme?: ChimeTheme): FakeAudioContext {
  playChime(sound, volume, theme)
  const context = created.at(-1)
  if (!context) throw new Error('no audio context was created')
  return context
}

function tones(events: readonly ChimeEvent[]): ChimeEvent[] {
  return events.filter((event) => event.kind === 'tone')
}

beforeEach(() => {
  vi.useFakeTimers()
  created = []
  vi.stubGlobal(
    'AudioContext',
    vi.fn(function AudioContextMock() {
      const context = new FakeAudioContext()
      created.push(context)
      return context
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('CHIME_SCORES', () => {
  it('opens every rarity tier with the pop', () => {
    for (const sound of UNLOCK_TYPES) {
      expect(CHIME_SCORES.classic[sound].some((event) => event.kind === 'pop')).toBe(true)
    }
  })

  it('plays two rising notes for a common unlock', () => {
    const notes = tones(CHIME_SCORES.classic.common)

    expect(notes.map((note) => note.kind === 'tone' && note.frequency)).toEqual([880, 1318.51])
    expect(notes[0]?.at).toBeLessThan(notes[1]?.at ?? 0)
  })

  it.each(CHIME_THEMES)('gives each rarer %s tier more notes than the one before', (theme) => {
    const counts = UNLOCK_TYPES.map((sound) => tones(CHIME_SCORES[theme][sound]).length)

    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]).toBeGreaterThan(counts[i - 1] ?? 0)
    }
  })

  it('adds a breath of air from rare upwards', () => {
    const hasAir = (sound: UnlockType) =>
      CHIME_SCORES.classic[sound].some((event) => event.kind === 'air')

    expect(hasAir('common')).toBe(false)
    expect(hasAir('uncommon')).toBe(false)
    expect(hasAir('rare')).toBe(true)
    expect(hasAir('ultra_rare')).toBe(true)
    expect(hasAir('platinum')).toBe(true)
  })

  it.each(CHIME_THEMES)('makes each rarer %s tier ring for longer', (theme) => {
    const durations = UNLOCK_TYPES.map((sound) => chimeDuration(sound, theme))

    for (let i = 1; i < durations.length; i++) {
      expect(durations[i]).toBeGreaterThan(durations[i - 1] ?? 0)
    }
  })
})

describe('playChime', () => {
  it('plays nothing when muted', () => {
    playChime('common', 0)

    expect(created).toHaveLength(0)
  })

  it('does nothing where Web Audio is missing', () => {
    vi.stubGlobal('AudioContext', undefined)

    expect(() => playChime('platinum', 0.6)).not.toThrow()
  })

  it('opens with a pop that drops in pitch', () => {
    const context = playOnce('common')
    const popped = context.oscillators.find((oscillator) =>
      oscillator.frequency.setValueAtTime.mock.calls.some(([value]) => value === POP.from),
    )

    expect(popped?.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(POP.to, POP.glide)
  })

  it('plays each note of the score as soft sine tones', () => {
    const context = playOnce('common')
    const pitches = context.oscillators.map((oscillator) => oscillator.frequency.value)

    expect(pitches).toEqual(expect.arrayContaining([880, 1318.51]))
    for (const oscillator of context.oscillators) {
      expect(oscillator.type).toBe('sine')
    }
  })

  it('plays the notes of the chosen theme with its own wave', () => {
    const context = playOnce('common', 0.6, 'arcade')

    expect(context.oscillators.map((oscillator) => oscillator.type)).toEqual(
      context.oscillators.map(() => 'square'),
    )
    expect(context.oscillators[0]?.frequency.value).toBe(783.99)
  })

  it('scales the whole chime by the volume', () => {
    const quiet = playOnce('rare', 0.3)
    const loud = playOnce('rare', 0.6)

    expect(quiet.output.gain.value).toBeCloseTo(0.3 * MASTER_LEVEL)
    expect(loud.output.gain.value).toBeCloseTo(0.6 * MASTER_LEVEL)
  })

  it('fades every note in and then out to silence', () => {
    const context = playOnce('ultra_rare')
    const shapes = context.gains.filter((gain) => gain.gain.setTargetAtTime.mock.calls.length > 0)

    expect(shapes.length).toBe(context.oscillators.length + context.sources.length)
    for (const shape of shapes) {
      expect(shape.gain.setValueAtTime).toHaveBeenCalledWith(0, expect.any(Number))
      expect(shape.gain.linearRampToValueAtTime).toHaveBeenCalledOnce()
      expect(shape.gain.setTargetAtTime).toHaveBeenCalledWith(
        0,
        expect.any(Number),
        expect.any(Number),
      )
    }
  })

  it('starts and stops every tone and burst of air once', () => {
    const context = playOnce('platinum')

    for (const node of [...context.oscillators, ...context.sources]) {
      expect(node.start).toHaveBeenCalledOnce()
      expect(node.stop).toHaveBeenCalledOnce()
      const [startedAt] = node.start.mock.calls[0] as [number]
      const [stoppedAt] = node.stop.mock.calls[0] as [number]
      expect(stoppedAt).toBeGreaterThan(startedAt)
    }
  })

  it('plays a burst of air for a rare unlock but not a common one', () => {
    expect(playOnce('common').sources).toHaveLength(0)
    expect(playOnce('rare').sources).toHaveLength(1)
  })

  it('schedules the score from the moment it is played', () => {
    vi.stubGlobal(
      'AudioContext',
      vi.fn(function AudioContextMock() {
        const context = new FakeAudioContext()
        context.currentTime = 5
        created.push(context)
        return context
      }),
    )

    const context = playOnce('common')
    const starts = context.oscillators.map((o) => (o.start.mock.calls[0] as [number])[0])

    expect(Math.min(...starts)).toBe(5)
  })

  it('adds a stereo echo built the same way every time', () => {
    const first = playOnce('rare').convolvers
    const second = playOnce('rare').convolvers

    expect(first).toHaveLength(1)
    const echo = first[0]
    expect(echo?.normalize).toBe(false)
    expect(echo?.buffer?.numberOfChannels).toBe(2)
    expect(echo?.buffer?.length).toBe(Math.round(ECHO_SECONDS * SAMPLE_RATE))
    expect(echo?.buffer?.getChannelData(0)).not.toEqual(echo?.buffer?.getChannelData(1))
    expect(second[0]?.buffer?.getChannelData(0)).toEqual(echo?.buffer?.getChannelData(0))
  })

  it('closes the context once the chime and its echo have faded', () => {
    const context = playOnce('common')
    const duration = chimeDuration('common') * 1000

    vi.advanceTimersByTime(duration - 1)
    expect(context.close).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(context.close).toHaveBeenCalledOnce()
  })
})
