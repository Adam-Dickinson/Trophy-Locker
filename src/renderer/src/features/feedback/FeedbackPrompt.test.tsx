// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FeedbackAnswer } from '@shared/feedback'
import { fakeApi } from '@/test/fake-api'
import { FeedbackPrompt } from './FeedbackPrompt'

const getFeedbackPromptDue = vi.fn<() => Promise<boolean>>()
const answerFeedbackPrompt = vi.fn<(answer: FeedbackAnswer) => Promise<void>>()

beforeEach(() => {
  answerFeedbackPrompt.mockResolvedValue(undefined)
  window.api = fakeApi({ getFeedbackPromptDue, answerFeedbackPrompt })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.resetAllMocks()
})

describe('FeedbackPrompt', () => {
  it('stays hidden when the prompt is not due', async () => {
    getFeedbackPromptDue.mockResolvedValue(false)
    render(<FeedbackPrompt delayMs={0} />)

    await vi.waitFor(() => expect(getFeedbackPromptDue).toHaveBeenCalled())
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays hidden when the check fails', async () => {
    getFeedbackPromptDue.mockRejectedValue(new Error('ipc gone'))
    render(<FeedbackPrompt delayMs={0} />)

    await act(() => new Promise((resolve) => setTimeout(resolve, 10)))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('appears after a short pause when it is due', async () => {
    vi.useFakeTimers()
    getFeedbackPromptDue.mockResolvedValue(true)
    render(<FeedbackPrompt delayMs={4000} />)
    await act(() => vi.advanceTimersByTimeAsync(3999))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(1))

    expect(screen.getByRole('dialog', { name: 'Enjoying Trophy Locker?' })).toBeInTheDocument()
  })

  it('does not appear after it has gone', async () => {
    vi.useFakeTimers()
    getFeedbackPromptDue.mockResolvedValue(true)
    const { unmount } = render(<FeedbackPrompt delayMs={4000} />)
    await act(() => vi.advanceTimersByTimeAsync(10))

    unmount()

    expect(vi.getTimerCount()).toBe(0)
  })

  it('asks again later when closed with maybe later', async () => {
    getFeedbackPromptDue.mockResolvedValue(true)
    render(<FeedbackPrompt delayMs={0} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Maybe later' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(answerFeedbackPrompt).toHaveBeenCalledExactlyOnceWith('later')
  })

  it('asks again later when closed', async () => {
    getFeedbackPromptDue.mockResolvedValue(true)
    render(<FeedbackPrompt delayMs={0} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Close feedback' }))

    expect(answerFeedbackPrompt).toHaveBeenCalledExactlyOnceWith('later')
  })

  it('stops asking with don’t ask again', async () => {
    getFeedbackPromptDue.mockResolvedValue(true)
    render(<FeedbackPrompt delayMs={0} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Don’t ask again' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(answerFeedbackPrompt).toHaveBeenCalledExactlyOnceWith('never')
  })

  it('does not snooze after feedback was sent', async () => {
    getFeedbackPromptDue.mockResolvedValue(true)
    render(<FeedbackPrompt delayMs={0} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Yes!' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'What do you like most?' }), {
      target: { value: 'Great' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Done' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(answerFeedbackPrompt).not.toHaveBeenCalled()
  })
})
