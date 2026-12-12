import { describe, expect, it, vi } from 'vitest'
import type { FeedbackInput, FeedbackResult } from '@shared/feedback'
import {
  createFeedbackService,
  FIRST_ASK_DELAY_MS,
  SNOOZE_MS,
  type FeedbackServiceDeps,
} from './feedback-service'

const NOW = 1_800_000_000_000
const INPUT: FeedbackInput = { mood: 'enjoying', message: 'Love it', replyTo: null }

function setup(stored: number | null | undefined, result: FeedbackResult = { ok: true }) {
  let askAt = stored
  let now = NOW
  const deps = {
    readAskAt: vi.fn(() => askAt),
    saveAskAt: vi.fn((next: number | null) => {
      askAt = next
    }),
    now: () => now,
    send: vi.fn<FeedbackServiceDeps['send']>(() => Promise.resolve(result)),
  }
  return {
    deps,
    service: createFeedbackService(deps),
    askAt: () => askAt,
    advance: (ms: number) => {
      now += ms
    },
  }
}

describe('createFeedbackService', () => {
  it('schedules the first ask a week after it first runs', () => {
    const { service, askAt } = setup(undefined)

    service.schedule()

    expect(askAt()).toBe(NOW + FIRST_ASK_DELAY_MS)
  })

  it('keeps an existing schedule', () => {
    const { service, deps } = setup(NOW + 5)

    service.schedule()

    expect(deps.saveAskAt).not.toHaveBeenCalled()
  })

  it('is not due on the first run, and schedules itself', () => {
    const { service, askAt } = setup(undefined)

    expect(service.isDue()).toBe(false)
    expect(askAt()).toBe(NOW + FIRST_ASK_DELAY_MS)
  })

  it('becomes due once the week has passed', () => {
    const { service, advance } = setup(undefined)
    service.schedule()

    advance(FIRST_ASK_DELAY_MS - 1)
    expect(service.isDue()).toBe(false)

    advance(1)
    expect(service.isDue()).toBe(true)
  })

  it('is never due after "don\'t ask again"', () => {
    const { service, advance } = setup(NOW - 1)

    service.answer('never')
    advance(10 * SNOOZE_MS)

    expect(service.isDue()).toBe(false)
  })

  it('asks again 30 days after "maybe later"', () => {
    const { service, askAt, advance } = setup(NOW - 1)

    service.answer('later')

    expect(askAt()).toBe(NOW + SNOOZE_MS)
    expect(service.isDue()).toBe(false)
    advance(SNOOZE_MS)
    expect(service.isDue()).toBe(true)
  })

  it('stops asking once feedback is sent', async () => {
    const { service, deps, askAt } = setup(NOW - 1)

    await expect(service.send(INPUT)).resolves.toEqual({ ok: true })

    expect(deps.send).toHaveBeenCalledExactlyOnceWith(INPUT)
    expect(askAt()).toBeNull()
  })

  it('keeps the schedule when sending fails', async () => {
    const { service, askAt } = setup(NOW - 1, { ok: false, reason: 'network' })

    await expect(service.send(INPUT)).resolves.toEqual({ ok: false, reason: 'network' })

    expect(askAt()).toBe(NOW - 1)
  })
})
