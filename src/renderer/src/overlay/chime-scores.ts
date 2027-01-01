import type { ChimeTheme, UnlockType } from '@shared/notification-sound'

export type Wave = 'sine' | 'square' | 'triangle'

interface Overtone {
  readonly ratio: number
  readonly gain: number
  readonly attack: number
  readonly decay: number
}

export interface ToneEvent {
  readonly kind: 'tone'
  readonly at: number
  readonly frequency: number
  readonly gain: number
  readonly overtones: readonly Overtone[]
  readonly wave: Wave
}

interface PopEvent {
  readonly kind: 'pop'
  readonly at: number
}

export interface AirEvent {
  readonly kind: 'air'
  readonly at: number
  readonly gain: number
  readonly attack: number
  readonly decay: number
}

export type ChimeEvent = ToneEvent | PopEvent | AirEvent

export type ChimeScore = Readonly<Record<UnlockType, readonly ChimeEvent[]>>

interface Instrument {
  readonly wave: Wave
  readonly overtones: readonly Overtone[]
}

const NOTE = {
  D3: 146.83,
  A3: 220,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  A4: 440,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  Fs5: 739.99,
  G5: 783.99,
  A5: 880,
  B5: 987.77,
  C6: 1046.5,
  Cs6: 1108.73,
  E6: 1318.51,
  G6: 1567.98,
  A6: 1760,
  Cs7: 2217.46,
  E7: 2637.02,
  A7: 3520,
  Cs8: 4434.92,
} as const

type Note = keyof typeof NOTE

const GLASS: Instrument = {
  wave: 'sine',
  overtones: [
    { ratio: 1, gain: 1, attack: 0.002, decay: 0.38 },
    { ratio: 1.004, gain: 0.6, attack: 0.002, decay: 0.42 },
    { ratio: 2, gain: 0.12, attack: 0.001, decay: 0.12 },
  ],
}

const SWELL: Instrument = {
  wave: 'sine',
  overtones: [
    { ratio: 1, gain: 1, attack: 0.3, decay: 0.9 },
    { ratio: 2.003, gain: 0.25, attack: 0.35, decay: 0.7 },
  ],
}

const BLIP: Instrument = {
  wave: 'square',
  overtones: [{ ratio: 1, gain: 1.2, attack: 0.002, decay: 0.05 }],
}

const HELD_BLIP: Instrument = {
  wave: 'square',
  overtones: [
    { ratio: 1, gain: 0.75, attack: 0.002, decay: 0.16 },
    { ratio: 1.006, gain: 0.45, attack: 0.002, decay: 0.16 },
  ],
}

const BELL: Instrument = {
  wave: 'sine',
  overtones: [
    { ratio: 0.5, gain: 0.4, attack: 0.01, decay: 0.7 },
    { ratio: 1, gain: 1.35, attack: 0.006, decay: 0.55 },
    { ratio: 2, gain: 0.3, attack: 0.004, decay: 0.3 },
    { ratio: 2.76, gain: 0.15, attack: 0.002, decay: 0.14 },
  ],
}

const DEEP_TONE: Instrument = {
  wave: 'triangle',
  overtones: [
    { ratio: 1, gain: 1, attack: 0.012, decay: 0.45 },
    { ratio: 1.005, gain: 0.5, attack: 0.012, decay: 0.45 },
    { ratio: 2, gain: 0.3, attack: 0.006, decay: 0.2 },
  ],
}

function tone(at: number, note: Note, gain: number, instrument = GLASS): ToneEvent {
  return { kind: 'tone', at, frequency: NOTE[note], gain, ...instrument }
}

function run(
  at: number,
  notes: readonly Note[],
  step: number,
  gain: number,
  instrument = GLASS,
): ToneEvent[] {
  return notes.map((note, index) => tone(at + index * step, note, gain, instrument))
}

function chord(
  at: number,
  notes: readonly Note[],
  gain: number,
  instrument: Instrument,
): ToneEvent[] {
  return run(at, notes, 0, gain, instrument)
}

function pop(at: number): PopEvent {
  return { kind: 'pop', at }
}

function air(at: number, gain: number, attack: number, decay: number): AirEvent {
  return { kind: 'air', at, gain, attack, decay }
}

const CLASSIC: ChimeScore = {
  common: [pop(0), tone(0, 'A5', 0.8), tone(0.055, 'E6', 0.9)],
  uncommon: [pop(0), ...run(0, ['A5', 'E6', 'A6'], 0.055, 0.85)],
  rare: [pop(0), ...run(0, ['A5', 'Cs6', 'E6', 'A6'], 0.05, 0.85), air(0.1, 0.07, 0.02, 0.12)],
  ultra_rare: [
    pop(0),
    ...run(0, ['A5', 'Cs6', 'E6', 'A6', 'Cs7'], 0.045, 0.85),
    air(0.1, 0.08, 0.02, 0.14),
    ...run(0.35, ['E7', 'A7'], 0.07, 0.15),
  ],
  platinum: [
    air(0, 0.05, 0.25, 0.25),
    tone(0, 'A3', 0.3, SWELL),
    tone(0, 'E4', 0.3, SWELL),
    tone(0, 'A4', 0.3, SWELL),
    pop(0.25),
    ...run(0.25, ['A5', 'Cs6', 'E6', 'A6', 'Cs7', 'E7'], 0.045, 0.8),
    tone(0.55, 'A5', 0.45),
    tone(0.55, 'E6', 0.45),
    tone(0.55, 'A6', 0.45),
    tone(0.55, 'Cs7', 0.45),
    air(0.55, 0.06, 0.02, 0.2),
    ...run(0.75, ['E7', 'A7', 'Cs8', 'A7'], 0.08, 0.14),
  ],
}

const ARCADE: ChimeScore = {
  common: [...run(0, ['G5'], 0, 0.9, BLIP), tone(0.07, 'C6', 0.9, HELD_BLIP)],
  uncommon: [...run(0, ['E5', 'G5'], 0.07, 0.9, BLIP), tone(0.14, 'C6', 0.9, HELD_BLIP)],
  rare: [...run(0, ['C5', 'E5', 'G5'], 0.07, 0.9, BLIP), tone(0.21, 'C6', 0.9, HELD_BLIP)],
  ultra_rare: [
    ...run(0, ['C5', 'E5', 'G5', 'C6', 'E6'], 0.065, 0.9, BLIP),
    tone(0.325, 'G6', 0.9, HELD_BLIP),
  ],
  platinum: [
    ...run(0, ['C5', 'E5', 'G5', 'C6'], 0.065, 0.9, BLIP),
    ...run(0.3, ['E5', 'G5', 'C6', 'E6'], 0.065, 0.9, BLIP),
    ...chord(0.6, ['C5', 'E5', 'G5', 'C6'], 0.5, HELD_BLIP),
    ...run(0.8, ['E6', 'G6', 'E6', 'G6'], 0.065, 0.4, BLIP),
    ...chord(1.1, ['C5', 'G5', 'E6'], 0.5, HELD_BLIP),
  ],
}

const SOFT_BELL: ChimeScore = {
  common: run(0, ['E5', 'B5'], 0.14, 0.7, BELL),
  uncommon: run(0, ['E5', 'A5', 'B5'], 0.14, 0.7, BELL),
  rare: run(0, ['A4', 'E5', 'A5', 'Cs6'], 0.14, 0.65, BELL),
  ultra_rare: run(0, ['A4', 'E5', 'A5', 'Cs6', 'E6'], 0.14, 0.65, BELL),
  platinum: [
    ...chord(0, ['A3', 'E4', 'A4'], 0.25, SWELL),
    ...run(0.2, ['A4', 'E5', 'A5', 'Cs6', 'E6'], 0.14, 0.55, BELL),
    ...chord(1, ['A4', 'E5', 'A5', 'Cs6'], 0.35, BELL),
  ],
}

const DEEP: ChimeScore = {
  common: run(0, ['D4', 'A4'], 0.1, 0.8, DEEP_TONE),
  uncommon: run(0, ['D4', 'Fs4', 'A4'], 0.1, 0.8, DEEP_TONE),
  rare: run(0, ['A3', 'D4', 'Fs4', 'A4'], 0.1, 0.75, DEEP_TONE),
  ultra_rare: run(0, ['A3', 'D4', 'Fs4', 'A4', 'D5'], 0.1, 0.75, DEEP_TONE),
  platinum: [
    ...chord(0, ['D3', 'A3', 'D4'], 0.3, SWELL),
    ...run(0.2, ['A3', 'D4', 'Fs4', 'A4', 'D5'], 0.1, 0.65, DEEP_TONE),
    ...chord(0.8, ['D4', 'A4', 'D5', 'Fs5'], 0.35, DEEP_TONE),
  ],
}

export const CHIME_SCORES: Readonly<Record<ChimeTheme, ChimeScore>> = {
  classic: CLASSIC,
  arcade: ARCADE,
  bell: SOFT_BELL,
  deep: DEEP,
}
