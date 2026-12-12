// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FeedbackInput, FeedbackResult } from '@shared/feedback'
import { fakeApi } from '@/test/fake-api'
import { FeedbackDialog } from './FeedbackDialog'

const sendFeedback = vi.fn<(input: FeedbackInput) => Promise<FeedbackResult>>()

beforeEach(() => {
  sendFeedback.mockResolvedValue({ ok: true })
  window.api = fakeApi({ sendFeedback })
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

function write(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /what/i }), { target: { value: text } })
}

describe('FeedbackDialog', () => {
  it('asks whether the app is enjoyable', () => {
    render(<FeedbackDialog onClose={vi.fn()} />)

    expect(screen.getByRole('dialog', { name: 'Enjoying Trophy Locker?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Yes!' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Not really' })).toBeInTheDocument()
  })

  it('offers later and never only when it was asked for', () => {
    const { unmount } = render(<FeedbackDialog onClose={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Maybe later' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Don’t ask again' })).not.toBeInTheDocument()
    unmount()

    render(<FeedbackDialog onClose={vi.fn()} onNever={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Maybe later' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Don’t ask again' })).toBeInTheDocument()
  })

  it('reports maybe later and never', () => {
    const onClose = vi.fn()
    const onNever = vi.fn()
    render(<FeedbackDialog onClose={onClose} onNever={onNever} />)

    fireEvent.click(screen.getByRole('button', { name: 'Maybe later' }))
    expect(onClose).toHaveBeenCalledExactlyOnceWith(false)

    fireEvent.click(screen.getByRole('button', { name: 'Don’t ask again' }))
    expect(onNever).toHaveBeenCalledOnce()
  })

  it('closes with the close button and with Escape', () => {
    const onClose = vi.fn()
    render(<FeedbackDialog onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: 'Close feedback' }))
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(onClose.mock.calls).toEqual([[false], [false]])
  })

  it.each([
    ['Yes!', 'Glad to hear it!', 'What do you like most?'],
    ['Not really', 'Sorry to hear that', 'What could be better?'],
  ])('after %s asks a matching question', (answer, title, prompt) => {
    render(<FeedbackDialog onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: answer }))

    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: prompt })).toHaveFocus()
    expect(screen.getByText(/with your app and Windows versions/)).toBeInTheDocument()
  })

  it('cannot send an empty message', () => {
    render(<FeedbackDialog onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes!' }))

    write('   ')

    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it('sends the answer, the trimmed message and no reply address', async () => {
    render(<FeedbackDialog onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Not really' }))

    write('  The Library is slow  ')
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByRole('dialog', { name: 'Thank you!' })).toBeInTheDocument()
    expect(sendFeedback).toHaveBeenCalledExactlyOnceWith({
      mood: 'not_enjoying',
      message: 'The Library is slow',
      replyTo: null,
    })
  })

  it('sends a reply address when one is given', async () => {
    render(<FeedbackDialog onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes!' }))

    write('Love the toasts')
    fireEvent.change(screen.getByRole('textbox', { name: /your email/i }), {
      target: { value: ' player@example.com ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    await screen.findByRole('dialog', { name: 'Thank you!' })
    expect(sendFeedback).toHaveBeenCalledExactlyOnceWith({
      mood: 'enjoying',
      message: 'Love the toasts',
      replyTo: 'player@example.com',
    })
  })

  it('says it is sending while it waits', async () => {
    let finish: (result: FeedbackResult) => void = () => undefined
    sendFeedback.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(<FeedbackDialog onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes!' }))
    write('Great')

    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByRole('button', { name: 'Sending…' })).toBeDisabled()
    finish({ ok: true })
    await screen.findByRole('dialog', { name: 'Thank you!' })
  })

  it('tells the caller the feedback was sent when it closes', async () => {
    const onClose = vi.fn()
    render(<FeedbackDialog onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes!' }))
    write('Great')
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByRole('button', { name: 'Done' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close feedback' }))
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(onClose.mock.calls).toEqual([[true], [true], [true]])
  })

  it.each([
    [{ ok: false, reason: 'network' } as const, /Could not reach the feedback service/],
    [{ ok: false, reason: 'rejected' } as const, /did not take the message/],
    [{ ok: false, reason: 'invalid_input' } as const, /Check the email address/],
  ])('explains a failure (%j) and keeps the text to try again', async (result, message) => {
    sendFeedback.mockResolvedValueOnce(result)
    render(<FeedbackDialog onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes!' }))
    write('Great')

    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('textbox', { name: /what/i })).toHaveValue('Great')

    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await screen.findByRole('dialog', { name: 'Thank you!' })
    expect(sendFeedback).toHaveBeenCalledTimes(2)
  })

  it('treats a failed call as a network problem', async () => {
    sendFeedback.mockRejectedValueOnce(new Error('ipc gone'))
    render(<FeedbackDialog onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes!' }))
    write('Great')

    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not reach/)
  })

  it('stops listening for Escape when it closes', () => {
    const onClose = vi.fn()
    const { unmount } = render(<FeedbackDialog onClose={onClose} />)

    unmount()
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(onClose).not.toHaveBeenCalled()
  })
})
