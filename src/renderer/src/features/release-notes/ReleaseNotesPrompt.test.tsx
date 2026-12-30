// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeApi } from '@/test/fake-api'
import { ReleaseNotesPrompt } from './ReleaseNotesPrompt'

afterEach(cleanup)

const NOTES = [
  { version: '1.6.0', changes: ['First change', 'Second change'] },
  { version: '1.5.0', changes: ['Older change'] },
]

describe('ReleaseNotesPrompt', () => {
  it('lists every unseen version with its changes', async () => {
    window.api = fakeApi({ getUnseenReleaseNotes: vi.fn().mockResolvedValue(NOTES) })
    const onNothingNew = vi.fn()
    render(<ReleaseNotesPrompt onNothingNew={onNothingNew} />)

    expect(await screen.findByRole('region', { name: 'Version 1.6.0' })).toHaveTextContent(
      'Second change',
    )
    expect(screen.getByRole('region', { name: 'Version 1.5.0' })).toHaveTextContent('Older change')
    expect(onNothingNew).not.toHaveBeenCalled()
    expect(window.api.markReleaseNotesSeen).not.toHaveBeenCalled()
  })

  it('marks the notes seen when closed with Escape', async () => {
    window.api = fakeApi({ getUnseenReleaseNotes: vi.fn().mockResolvedValue(NOTES) })
    render(<ReleaseNotesPrompt onNothingNew={vi.fn()} />)
    await screen.findByRole('dialog')

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(window.api.markReleaseNotesSeen).toHaveBeenCalledOnce()
  })

  it.each([
    ['there are none', vi.fn().mockResolvedValue([])],
    ['the check fails', vi.fn().mockRejectedValue(new Error('ipc gone'))],
  ])('stays hidden and says so when %s', async (_label, getUnseenReleaseNotes) => {
    window.api = fakeApi({ getUnseenReleaseNotes })
    const onNothingNew = vi.fn()
    render(<ReleaseNotesPrompt onNothingNew={onNothingNew} />)

    await waitFor(() => expect(onNothingNew).toHaveBeenCalledOnce())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
