import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { FeedbackInput } from '@shared/feedback'
import {
  FEEDBACK_ACCESS_KEY,
  FEEDBACK_ENDPOINT,
  feedbackBody,
  sendFeedback,
  type FeedbackFetch,
  type SendFeedbackDeps,
} from './send-feedback'

const FIXTURES = join(__dirname, '../../../tests/fixtures/web3forms')
const fixture = (name: string): string => readFileSync(join(FIXTURES, name), 'utf8')

const INPUT: FeedbackInput = {
  mood: 'not_enjoying',
  message: 'The Library could load faster.',
  replyTo: 'player@example.com',
}

function deps(fetch: FeedbackFetch) {
  return {
    fetch,
    appVersion: '1.4.4',
    osVersion: '10.0.26300',
    warn: vi.fn<SendFeedbackDeps['warn']>(),
  }
}

function replying(status: number, body: string): FeedbackFetch {
  return vi.fn<FeedbackFetch>(() => Promise.resolve(new Response(body, { status })))
}

describe('feedbackBody', () => {
  it('carries the answer, the text, the reply address and the versions', () => {
    expect(feedbackBody(INPUT, { appVersion: '1.4.4', osVersion: '10.0.26300' })).toEqual({
      access_key: FEEDBACK_ACCESS_KEY,
      subject: 'Trophy Locker feedback: Not really',
      from_name: 'Trophy Locker',
      enjoying: 'Not really',
      message: 'The Library could load faster.',
      app_version: '1.4.4',
      windows_version: '10.0.26300',
      email: 'player@example.com',
    })
  })

  it('leaves the email field out when no reply address was given', () => {
    const body = feedbackBody(
      { mood: 'enjoying', message: 'Great', replyTo: null },
      { appVersion: '1.4.4', osVersion: '10.0.26300' },
    )

    expect(body).not.toHaveProperty('email')
    expect(body['subject']).toBe('Trophy Locker feedback: Enjoying it')
  })
})

describe('sendFeedback', () => {
  it('posts JSON to Web3Forms and succeeds on its success reply', async () => {
    const fetch = replying(200, fixture('submit-ok.json'))

    await expect(sendFeedback(INPUT, deps(fetch))).resolves.toEqual({ ok: true })

    const [url, init] = vi.mocked(fetch).mock.calls[0]!
    expect(url).toBe(FEEDBACK_ENDPOINT)
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    })
    expect(JSON.parse(String(init.body))).toEqual(
      feedbackBody(INPUT, { appVersion: '1.4.4', osVersion: '10.0.26300' }),
    )
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('reports a refused key as rejected and logs the reason without the message', async () => {
    const d = deps(replying(400, fixture('submit-bad-key.json')))

    await expect(sendFeedback(INPUT, d)).resolves.toEqual({ ok: false, reason: 'rejected' })

    expect(d.warn).toHaveBeenCalledExactlyOnceWith(
      'Feedback: Web3Forms refused the message (HTTP 400: Invalid form_id/access_key format. Must be a valid UUID.)',
    )
    expect(String(d.warn.mock.calls[0]![0])).not.toContain(INPUT.message)
    expect(String(d.warn.mock.calls[0]![0])).not.toContain('player@example.com')
  })

  it('treats a 200 reply that says success false as rejected', async () => {
    const d = deps(replying(200, '{"success":false,"message":"Spam detected"}'))

    await expect(sendFeedback(INPUT, d)).resolves.toEqual({ ok: false, reason: 'rejected' })
  })

  it('treats a page that is not a Web3Forms reply as rejected', async () => {
    const d = deps(replying(403, '<!DOCTYPE html><title>Just a moment...</title>'))

    await expect(sendFeedback(INPUT, d)).resolves.toEqual({ ok: false, reason: 'rejected' })
    expect(d.warn).toHaveBeenCalledExactlyOnceWith(
      'Feedback: Web3Forms refused the message (HTTP 403, not a Web3Forms reply)',
    )
  })

  it('treats a 200 reply with the wrong shape as rejected', async () => {
    const d = deps(replying(200, '{"ok":true}'))

    await expect(sendFeedback(INPUT, d)).resolves.toEqual({ ok: false, reason: 'rejected' })
  })

  it('reports a server error as a network failure', async () => {
    const d = deps(replying(502, 'Bad gateway'))

    await expect(sendFeedback(INPUT, d)).resolves.toEqual({ ok: false, reason: 'network' })
    expect(d.warn).toHaveBeenCalledExactlyOnceWith('Feedback: Web3Forms server error (HTTP 502)')
  })

  it('reports an unreachable server as a network failure', async () => {
    const d = deps(vi.fn<FeedbackFetch>(() => Promise.reject(new TypeError('fetch failed'))))

    await expect(sendFeedback(INPUT, d)).resolves.toEqual({ ok: false, reason: 'network' })
    expect(d.warn).toHaveBeenCalledExactlyOnceWith(
      'Feedback: could not reach Web3Forms (TypeError)',
    )
  })

  it('gives up after the timeout', async () => {
    const hanging = vi.fn<FeedbackFetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
    )
    const d = { ...deps(hanging), timeoutMs: 10 }

    await expect(sendFeedback(INPUT, d)).resolves.toEqual({ ok: false, reason: 'network' })
    expect(d.warn).toHaveBeenCalledExactlyOnceWith(
      'Feedback: could not reach Web3Forms (TimeoutError)',
    )
  })
})
