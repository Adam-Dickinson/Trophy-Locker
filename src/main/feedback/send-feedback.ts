import { z } from 'zod'
import type { FeedbackInput, FeedbackMood, FeedbackResult } from '@shared/feedback'

export const FEEDBACK_ENDPOINT = 'https://api.web3forms.com/submit'
export const FEEDBACK_ACCESS_KEY = '616db7ef-bf53-422f-a3d7-f4dbd4b399d9'
export const FEEDBACK_TIMEOUT_MS = 20_000

const MOOD_LABELS: Record<FeedbackMood, string> = {
  enjoying: 'Enjoying it',
  not_enjoying: 'Not really',
}

const replySchema = z.object({ success: z.boolean(), message: z.string().optional() })

type Reply = z.infer<typeof replySchema>

export type FeedbackFetch = (url: string, init: RequestInit) => Promise<Response>

export interface SendFeedbackDeps {
  readonly fetch: FeedbackFetch
  readonly appVersion: string
  readonly osVersion: string
  readonly warn: (message: string) => void
  readonly timeoutMs?: number
}

export function feedbackBody(
  input: FeedbackInput,
  deps: Pick<SendFeedbackDeps, 'appVersion' | 'osVersion'>,
): Record<string, string> {
  return {
    access_key: FEEDBACK_ACCESS_KEY,
    subject: `Trophy Locker feedback: ${MOOD_LABELS[input.mood]}`,
    from_name: 'Trophy Locker',
    enjoying: MOOD_LABELS[input.mood],
    message: input.message,
    app_version: deps.appVersion,
    windows_version: deps.osVersion,
    ...(input.replyTo === null ? {} : { email: input.replyTo }),
  }
}

export async function sendFeedback(
  input: FeedbackInput,
  deps: SendFeedbackDeps,
): Promise<FeedbackResult> {
  let response: Response
  let text: string
  try {
    response = await deps.fetch(FEEDBACK_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(feedbackBody(input, deps)),
      signal: AbortSignal.timeout(deps.timeoutMs ?? FEEDBACK_TIMEOUT_MS),
    })
    text = await response.text()
  } catch (error) {
    deps.warn(`Feedback: could not reach Web3Forms (${errorName(error)})`)
    return { ok: false, reason: 'network' }
  }

  if (response.status >= 500) {
    deps.warn(`Feedback: Web3Forms server error (HTTP ${response.status})`)
    return { ok: false, reason: 'network' }
  }

  const reply = readReply(text)
  if (response.ok && reply?.success === true) return { ok: true }

  const detail = reply?.message ? `: ${reply.message}` : reply ? '' : ', not a Web3Forms reply'
  deps.warn(`Feedback: Web3Forms refused the message (HTTP ${response.status}${detail})`)
  return { ok: false, reason: 'rejected' }
}

function readReply(text: string): Reply | null {
  try {
    const parsed = replySchema.safeParse(JSON.parse(text))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown error'
}
