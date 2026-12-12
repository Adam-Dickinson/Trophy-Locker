// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FeedbackAnswer } from '@shared/feedback'
import { fakeApi } from '@/test/fake-api'
import { FeedbackCard } from './FeedbackCard'

const answerFeedbackPrompt = vi.fn<(answer: FeedbackAnswer) => Promise<void>>()

beforeEach(() => {
  window.api = fakeApi({ answerFeedbackPrompt })
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe('FeedbackCard', () => {
  it('has a titled region with a send feedback button', () => {
    render(<FeedbackCard />)

    expect(screen.getByRole('region', { name: 'Feedback' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the feedback popup without the later and never choices', () => {
    render(<FeedbackCard />)

    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }))

    expect(screen.getByRole('dialog', { name: 'Enjoying Trophy Locker?' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Maybe later' })).not.toBeInTheDocument()
  })

  it('closes it without changing when the app asks next', () => {
    render(<FeedbackCard />)
    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }))

    fireEvent.click(screen.getByRole('button', { name: 'Close feedback' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(answerFeedbackPrompt).not.toHaveBeenCalled()
  })
})
