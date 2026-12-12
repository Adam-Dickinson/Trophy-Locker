export const FEEDBACK_MOODS = ['enjoying', 'not_enjoying'] as const
export type FeedbackMood = (typeof FEEDBACK_MOODS)[number]

export const FEEDBACK_ANSWERS = ['later', 'never'] as const
export type FeedbackAnswer = (typeof FEEDBACK_ANSWERS)[number]

export const MAX_FEEDBACK_MESSAGE = 2000
export const MAX_FEEDBACK_EMAIL = 254

export interface FeedbackInput {
  readonly mood: FeedbackMood
  readonly message: string
  readonly replyTo: string | null
}

export type FeedbackFailure = 'invalid_input' | 'network' | 'rejected'

export type FeedbackResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: FeedbackFailure }
