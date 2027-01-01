// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { playNotificationSound, stopCustomSound } from '@/overlay/notification-sound'
import { fakeApi } from '@/test/fake-api'
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  type CustomSoundResult,
  type NotificationSettings,
} from '@shared/ipc'
import type { CustomSoundTarget, NotificationSound, UnlockType } from '@shared/notification-sound'
import { SoundSection } from './SoundSection'

vi.mock('@/overlay/notification-sound', () => ({
  playNotificationSound: vi.fn(),
  stopCustomSound: vi.fn(),
}))

const patch = vi.fn(() => Promise.resolve())
const onSettings = vi.fn()
const chooseCustomSound = vi.fn<(target: CustomSoundTarget) => Promise<CustomSoundResult>>()
const removeCustomSound = vi.fn<(type: UnlockType) => Promise<NotificationSettings>>()

const WITH_FILE: NotificationSettings = {
  ...DEFAULT_NOTIFICATION_SETTINGS,
  sound: { ...DEFAULT_NOTIFICATION_SETTINGS.sound, customNames: { rare: 'victory.mp3' } },
}

function renderSection(overrides: Partial<NotificationSound> = {}) {
  render(
    <SoundSection
      sound={{ ...DEFAULT_NOTIFICATION_SETTINGS.sound, ...overrides }}
      patch={patch}
      onSettings={onSettings}
    />,
  )
}

const rows = () =>
  within(screen.getByRole('list', { name: 'Sound for each unlock type' })).getAllByRole('listitem')
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  vi.mocked(playNotificationSound).mockResolvedValue('played')
  chooseCustomSound.mockResolvedValue({ ok: true, settings: WITH_FILE })
  removeCustomSound.mockResolvedValue(DEFAULT_NOTIFICATION_SETTINGS)
  window.api = fakeApi({ chooseCustomSound, removeCustomSound })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('SoundSection', () => {
  it('lists every unlock type with its file, or the built-in sound it will play', () => {
    renderSection({ theme: 'bell', customNames: { rare: 'victory.mp3' } })

    const shown = rows().map((row) => row.textContent)
    expect(shown).toHaveLength(5)
    expect(shown[0]).toContain('CommonSoft bell (built-in)')
    expect(shown[2]).toContain('Rarevictory.mp3')
    expect(shown[4]).toContain('PlatinumSoft bell (built-in)')
  })

  it('saves only the chosen built-in sound', () => {
    renderSection()

    fireEvent.change(screen.getByRole('combobox', { name: 'Built-in sound' }), {
      target: { value: 'arcade' },
    })

    expect(patch).toHaveBeenCalledExactlyOnceWith({ sound: { theme: 'arcade' } })
  })

  it('plays the sound of one unlock type, stopping the one before', () => {
    renderSection(WITH_FILE.sound)

    click('Play the Platinum sound')

    expect(stopCustomSound).toHaveBeenCalledOnce()
    expect(playNotificationSound).toHaveBeenCalledExactlyOnceWith('platinum', WITH_FILE.sound)
  })

  it('cannot play at zero volume', () => {
    renderSection({ volume: 0 })

    expect(screen.getByRole('button', { name: 'Play the Rare sound' })).toBeDisabled()
  })

  it('takes the new settings after a file is chosen for one type, and plays it', async () => {
    renderSection()

    click('Choose a file for Rare')

    await vi.waitFor(() =>
      expect(playNotificationSound).toHaveBeenCalledWith('rare', WITH_FILE.sound),
    )
    expect(chooseCustomSound).toHaveBeenCalledExactlyOnceWith('rare')
    expect(onSettings).toHaveBeenCalledExactlyOnceWith(WITH_FILE)
  })

  it('can use one file for every type', async () => {
    renderSection()

    click('Use one for all…')

    await vi.waitFor(() => expect(onSettings).toHaveBeenCalledWith(WITH_FILE))
    expect(chooseCustomSound).toHaveBeenCalledExactlyOnceWith('all')
  })

  it('offers to remove a file only where there is one, and takes the new settings', async () => {
    renderSection(WITH_FILE.sound)
    expect(screen.getAllByRole('button', { name: /^Remove/ })).toHaveLength(1)

    click('Remove the Rare file')

    await vi.waitFor(() => expect(onSettings).toHaveBeenCalledWith(DEFAULT_NOTIFICATION_SETTINGS))
    expect(removeCustomSound).toHaveBeenCalledExactlyOnceWith('rare')
  })

  it('names the unlock type whose file cannot be played', async () => {
    vi.mocked(playNotificationSound).mockResolvedValue('fell_back')
    renderSection()

    click('Choose a file for Rare')

    expect(await screen.findByRole('alert')).toHaveTextContent('can’t play the file for Rare')
  })

  it('shows why a file was refused', async () => {
    chooseCustomSound.mockResolvedValue({ ok: false, reason: 'too_large', message: 'Too big.' })
    renderSection()

    click('Choose a file for Rare')

    expect(await screen.findByRole('alert')).toHaveTextContent('Too big.')
    expect(onSettings).not.toHaveBeenCalled()
  })

  it('says nothing when choosing a file was cancelled', async () => {
    chooseCustomSound.mockResolvedValue({ ok: false, reason: 'cancelled', message: 'No file.' })
    renderSection()

    click('Choose a file for Rare')

    await vi.waitFor(() => expect(chooseCustomSound).toHaveBeenCalledOnce())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
