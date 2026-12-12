import type { FeedbackAnswer, FeedbackInput, FeedbackResult } from '@shared/feedback'

const DAY_MS = 24 * 60 * 60 * 1000

export const FIRST_ASK_DELAY_MS = 7 * DAY_MS
export const SNOOZE_MS = 30 * DAY_MS

export interface FeedbackServiceDeps {
  readonly readAskAt: () => number | null | undefined
  readonly saveAskAt: (askAt: number | null) => void
  readonly now: () => number
  readonly send: (input: FeedbackInput) => Promise<FeedbackResult>
}

export interface FeedbackService {
  schedule(): void
  isDue(): boolean
  answer(answer: FeedbackAnswer): void
  send(input: FeedbackInput): Promise<FeedbackResult>
}

export function createFeedbackService(deps: FeedbackServiceDeps): FeedbackService {
  const schedule = (): void => {
    if (deps.readAskAt() === undefined) deps.saveAskAt(deps.now() + FIRST_ASK_DELAY_MS)
  }

  return {
    schedule,
    isDue: () => {
      schedule()
      const askAt = deps.readAskAt()
      return askAt !== null && askAt !== undefined && deps.now() >= askAt
    },
    answer: (answer) => {
      deps.saveAskAt(answer === 'later' ? deps.now() + SNOOZE_MS : null)
    },
    send: async (input) => {
      const result = await deps.send(input)
      if (result.ok) deps.saveAskAt(null)
      return result
    },
  }
}
