import type { ChimeTheme, UnlockType } from '@shared/notification-sound'
import { CHIME_SCORES, type AirEvent, type ChimeEvent, type ToneEvent } from './chime-scores'

export const POP = { from: 1200, to: 600, glide: 0.03, gain: 0.5, attack: 0.001, decay: 0.04 }

export const MASTER_LEVEL = 0.2
export const ECHO_SECONDS = 1.4
const ECHO_DECAY = 0.35
const ECHO_MIX = 0.2
const ECHO_SMOOTHING = 0.4
const AIR_SECONDS = 1
const AIR_SMOOTHING = 0.9
const AIR_DRIFT = 0.25
const AIR_SEED = 7
const RING_OUT = 7

function ringOut(attack: number, decay: number): number {
  return attack + decay * RING_OUT
}

function airLength(event: AirEvent): number {
  return Math.min(AIR_SECONDS, ringOut(event.attack, event.decay))
}

function eventEnd(event: ChimeEvent): number {
  switch (event.kind) {
    case 'tone':
      return event.at + Math.max(...event.overtones.map((o) => ringOut(o.attack, o.decay)))
    case 'pop':
      return event.at + ringOut(POP.attack, POP.decay)
    case 'air':
      return event.at + airLength(event)
  }
}

export function chimeDuration(sound: UnlockType, theme: ChimeTheme = 'classic'): number {
  return Math.max(...CHIME_SCORES[theme][sound].map(eventEnd)) + ECHO_SECONDS
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function filteredNoise(
  length: number,
  seed: number,
  smoothing: number,
  drift: number,
): Float32Array {
  const random = seededRandom(seed)
  const samples = new Float32Array(length)
  let smooth = 0
  let slow = 0
  for (let i = 0; i < length; i++) {
    smooth += smoothing * (random() * 2 - 1 - smooth)
    slow += drift * (smooth - slow)
    samples[i] = smooth - slow
  }
  return samples
}

function echoImpulse(length: number, sampleRate: number, seed: number): Float32Array {
  const samples = filteredNoise(length, seed, ECHO_SMOOTHING, 0)
  let energy = 0
  for (let i = 0; i < length; i++) {
    const sample = (samples[i] ?? 0) * Math.exp(-i / sampleRate / ECHO_DECAY)
    samples[i] = sample
    energy += sample * sample
  }
  const scale = energy > 0 ? 1 / Math.sqrt(energy) : 0
  return samples.map((sample) => sample * scale)
}

function createEcho(context: AudioContext): ConvolverNode {
  const length = Math.round(ECHO_SECONDS * context.sampleRate)
  const buffer = context.createBuffer(2, length, context.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    buffer.getChannelData(channel).set(echoImpulse(length, context.sampleRate, channel + 1))
  }
  const convolver = context.createConvolver()
  convolver.normalize = false
  convolver.buffer = buffer
  return convolver
}

function envelope(
  context: AudioContext,
  peak: number,
  start: number,
  attack: number,
  decay: number,
): GainNode {
  const node = context.createGain()
  node.gain.setValueAtTime(0, start)
  node.gain.linearRampToValueAtTime(peak, start + attack)
  node.gain.setTargetAtTime(0, start + attack, decay)
  return node
}

function playTone(context: AudioContext, bus: AudioNode, event: ToneEvent, start: number): void {
  for (const overtone of event.overtones) {
    const oscillator = context.createOscillator()
    oscillator.type = event.wave
    oscillator.frequency.value = event.frequency * overtone.ratio
    const shape = envelope(
      context,
      event.gain * overtone.gain,
      start,
      overtone.attack,
      overtone.decay,
    )
    oscillator.connect(shape).connect(bus)
    oscillator.start(start)
    oscillator.stop(start + ringOut(overtone.attack, overtone.decay))
  }
}

function playPop(context: AudioContext, bus: AudioNode, start: number): void {
  const oscillator = context.createOscillator()
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(POP.from, start)
  oscillator.frequency.exponentialRampToValueAtTime(POP.to, start + POP.glide)
  oscillator.connect(envelope(context, POP.gain, start, POP.attack, POP.decay)).connect(bus)
  oscillator.start(start)
  oscillator.stop(start + ringOut(POP.attack, POP.decay))
}

function playAir(context: AudioContext, bus: AudioNode, event: AirEvent, start: number): void {
  const length = Math.round(AIR_SECONDS * context.sampleRate)
  const buffer = context.createBuffer(1, length, context.sampleRate)
  buffer.getChannelData(0).set(filteredNoise(length, AIR_SEED, AIR_SMOOTHING, AIR_DRIFT))
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(envelope(context, event.gain, start, event.attack, event.decay)).connect(bus)
  source.start(start)
  source.stop(start + airLength(event))
}

function playEvent(context: AudioContext, bus: AudioNode, event: ChimeEvent, start: number): void {
  switch (event.kind) {
    case 'tone':
      return playTone(context, bus, event, start + event.at)
    case 'pop':
      return playPop(context, bus, start + event.at)
    case 'air':
      return playAir(context, bus, event, start + event.at)
  }
}

export function playChime(sound: UnlockType, volume: number, theme: ChimeTheme = 'classic'): void {
  if (volume <= 0 || typeof AudioContext === 'undefined') return

  const context = new AudioContext()
  const output = context.createGain()
  output.gain.value = volume * MASTER_LEVEL
  output.connect(context.destination)

  const echoMix = context.createGain()
  echoMix.gain.value = ECHO_MIX
  const bus = context.createGain()
  bus.connect(output)
  bus.connect(createEcho(context)).connect(echoMix).connect(output)

  const start = context.currentTime
  for (const event of CHIME_SCORES[theme][sound]) playEvent(context, bus, event, start)

  setTimeout(() => void context.close(), chimeDuration(sound, theme) * 1000)
}
