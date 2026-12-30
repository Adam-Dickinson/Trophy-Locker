import { afterEach, describe, expect, it, vi } from 'vitest'
import { REQUEST_TIMEOUT_MS, withTimeout } from './http'

afterEach(() => vi.restoreAllMocks())

describe('withTimeout', () => {
  it('aborts after the time limit, leaving the caller’s own signal alone', () => {
    const limit = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal)
    const caller = new AbortController()

    const signal = withTimeout(caller.signal)
    expect(signal.aborted).toBe(false)
    limit.abort()

    expect(timeout).toHaveBeenCalledExactlyOnceWith(REQUEST_TIMEOUT_MS)
    expect(signal.aborted).toBe(true)
    expect(caller.signal.aborted).toBe(false)
  })

  it('aborts with the caller', () => {
    const caller = new AbortController()
    const signal = withTimeout(caller.signal)

    caller.abort()

    expect(signal.aborted).toBe(true)
  })

  it('limits a request that has no signal of its own', () => {
    const limit = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal)

    expect(withTimeout()).toBe(limit.signal)
  })
})
