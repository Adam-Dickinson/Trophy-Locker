import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_NOTIFICATION_SETTINGS } from '@shared/ipc'
import { applyMigrations } from './migrate'
import {
  readEmulatorProgram,
  readFeedbackAskAt,
  readSeenReleaseNotes,
  readLogLevel,
  readNotificationSettings,
  readOnboardingCompleted,
  readUpdateSettings,
  readProfileName,
  saveEmulatorProgram,
  saveFeedbackAskAt,
  saveSeenReleaseNotes,
  saveLogLevel,
  saveOnboardingCompleted,
  saveUpdateSettings,
  saveProfileName,
  saveCustomSoundName,
  updateNotificationSettings,
} from './settings-store'

describe('profile name setting', () => {
  let db: DatabaseSync

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    applyMigrations(db)
  })

  it('has no name until one is saved', () => {
    expect(readProfileName(db)).toBeNull()
  })

  it('saves a name, trimmed, and replaces it on the next save', () => {
    saveProfileName(db, '  Adam ')
    expect(readProfileName(db)).toBe('Adam')

    saveProfileName(db, 'Ada')
    expect(readProfileName(db)).toBe('Ada')
  })

  it('stores the name as JSON in the setting table', () => {
    saveProfileName(db, 'Adam')

    expect(db.prepare('SELECT key, value FROM setting').all()).toEqual([
      { key: 'profile.name', value: '"Adam"' },
    ])
  })

  it.each([
    ['null', null],
    ['an empty name', ''],
    ['only spaces', '   '],
  ])('forgets the name when saving %s', (_label, name) => {
    saveProfileName(db, 'Adam')

    saveProfileName(db, name)

    expect(readProfileName(db)).toBeNull()
    expect(db.prepare('SELECT COUNT(*) AS n FROM setting').get()).toEqual({ n: 0 })
  })

  it.each([
    ['not JSON', 'Adam'],
    ['not a string', '42'],
    ['an empty string', '""'],
  ])('ignores a stored value that is %s', (_label, value) => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run('profile.name', value)

    expect(readProfileName(db)).toBeNull()
  })
})

describe('notification settings', () => {
  let db: DatabaseSync

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    applyMigrations(db)
  })

  it('starts at the defaults until something is saved', () => {
    expect(readNotificationSettings(db)).toEqual(DEFAULT_NOTIFICATION_SETTINGS)
  })

  it('merges a patch into the current settings and persists it', () => {
    updateNotificationSettings(db, { corner: 'top-left', durationSec: 8 })

    expect(readNotificationSettings(db)).toEqual({
      ...DEFAULT_NOTIFICATION_SETTINGS,
      corner: 'top-left',
      durationSec: 8,
    })
  })

  it('merges a platform patch without dropping the other platforms', () => {
    updateNotificationSettings(db, { enabledPlatforms: { xbox: false } })

    const settings = readNotificationSettings(db)
    expect(settings.enabledPlatforms.xbox).toBe(false)
    expect(settings.enabledPlatforms.steam).toBe(true)
  })

  it('merges a sound patch without dropping the volume', () => {
    updateNotificationSettings(db, { sound: { enabled: false } })

    expect(readNotificationSettings(db).sound).toEqual({
      enabled: false,
      volume: 0.6,
      theme: 'classic',
      customNames: {},
    })
  })

  it('keeps settings saved before the sound choice existed, with the Classic sound', () => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'notifications.settings',
      JSON.stringify({
        ...DEFAULT_NOTIFICATION_SETTINGS,
        corner: 'top-left',
        sound: { enabled: true, volume: 0.2 },
      }),
    )

    expect(readNotificationSettings(db)).toEqual({
      ...DEFAULT_NOTIFICATION_SETTINGS,
      corner: 'top-left',
      sound: { enabled: true, volume: 0.2, theme: 'classic', customNames: {} },
    })
  })

  it('keeps a custom sound per unlock type, whatever the built-in sound is', () => {
    saveCustomSoundName(db, ['rare'], 'rare.mp3')
    saveCustomSoundName(db, ['platinum'], 'victory.mp3')
    updateNotificationSettings(db, { sound: { theme: 'deep' } })

    expect(readNotificationSettings(db).sound).toMatchObject({
      theme: 'deep',
      customNames: { rare: 'rare.mp3', platinum: 'victory.mp3' },
    })
  })

  it('saves one name for several unlock types and removes only the one asked for', () => {
    saveCustomSoundName(db, ['common', 'rare'], 'same.mp3')
    saveCustomSoundName(db, ['common'], null)

    expect(readNotificationSettings(db).sound.customNames).toEqual({ rare: 'same.mp3' })
  })

  it('starts with the stream overlay off on port 47821 with the chime on', () => {
    expect(readNotificationSettings(db).stream).toEqual({
      enabled: false,
      port: 47821,
      sound: { enabled: true, volume: 0.6 },
    })
  })

  it('reads settings saved before the stream overlay existed with stream defaults', () => {
    const legacy: Record<string, unknown> = { ...DEFAULT_NOTIFICATION_SETTINGS, corner: 'top-left' }
    delete legacy['stream']
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'notifications.settings',
      JSON.stringify(legacy),
    )

    const settings = readNotificationSettings(db)
    expect(settings.corner).toBe('top-left')
    expect(settings.stream).toEqual(DEFAULT_NOTIFICATION_SETTINGS.stream)
  })

  it('falls back to stream defaults when the saved stream settings are invalid', () => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'notifications.settings',
      JSON.stringify({
        ...DEFAULT_NOTIFICATION_SETTINGS,
        corner: 'top-left',
        stream: { port: 80 },
      }),
    )

    const settings = readNotificationSettings(db)
    expect(settings.corner).toBe('top-left')
    expect(settings.stream).toEqual(DEFAULT_NOTIFICATION_SETTINGS.stream)
  })

  it('merges a stream patch without dropping the stream port or chime', () => {
    updateNotificationSettings(db, { stream: { enabled: true } })
    updateNotificationSettings(db, { stream: { sound: { volume: 0.2 } } })

    expect(readNotificationSettings(db).stream).toEqual({
      enabled: true,
      port: 47821,
      sound: { enabled: true, volume: 0.2 },
    })
  })

  it('keeps the desktop sound separate from the stream chime', () => {
    updateNotificationSettings(db, { stream: { sound: { enabled: false } } })

    const settings = readNotificationSettings(db)
    expect(settings.sound.enabled).toBe(true)
    expect(settings.stream.sound.enabled).toBe(false)
  })

  it('starts with Windows notifications in full-screen off and quiet hours off from 22:00 to 07:00', () => {
    const settings = readNotificationSettings(db)

    expect(settings.nativeInFullscreen).toBe(false)
    expect(settings.quietHours).toEqual({ enabled: false, start: 1320, end: 420 })
  })

  it('reads settings saved before quiet hours existed with their defaults', () => {
    const legacy: Record<string, unknown> = { ...DEFAULT_NOTIFICATION_SETTINGS, corner: 'top-left' }
    delete legacy['nativeInFullscreen']
    delete legacy['quietHours']
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'notifications.settings',
      JSON.stringify(legacy),
    )

    const settings = readNotificationSettings(db)
    expect(settings.corner).toBe('top-left')
    expect(settings.nativeInFullscreen).toBe(false)
    expect(settings.quietHours).toEqual(DEFAULT_NOTIFICATION_SETTINGS.quietHours)
  })

  it('ignores the retired full-screen fallback key and drops it on the next save', () => {
    const legacy: Record<string, unknown> = {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      corner: 'top-left',
      fullscreenFallback: true,
    }
    delete legacy['nativeInFullscreen']
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'notifications.settings',
      JSON.stringify(legacy),
    )

    expect(readNotificationSettings(db)).toMatchObject({
      corner: 'top-left',
      nativeInFullscreen: false,
    })

    updateNotificationSettings(db, { durationSec: 8 })
    const row = db
      .prepare('SELECT value FROM setting WHERE key = ?')
      .get('notifications.settings') as { value: string }
    expect(JSON.parse(row.value)).not.toHaveProperty('fullscreenFallback')
  })

  it.each([
    ['a start past midnight', { enabled: true, start: 1440, end: 420 }],
    ['a negative end', { enabled: true, start: 1320, end: -1 }],
    ['a fractional minute', { enabled: true, start: 1320.5, end: 420 }],
    ['no switch', { start: 1320, end: 420 }],
  ])('falls back to the quiet hours defaults for %s', (_label, quietHours) => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'notifications.settings',
      JSON.stringify({ ...DEFAULT_NOTIFICATION_SETTINGS, corner: 'top-left', quietHours }),
    )

    const settings = readNotificationSettings(db)
    expect(settings.corner).toBe('top-left')
    expect(settings.quietHours).toEqual(DEFAULT_NOTIFICATION_SETTINGS.quietHours)
  })

  it('saves the Windows notifications in full-screen switch', () => {
    updateNotificationSettings(db, { nativeInFullscreen: true })

    expect(readNotificationSettings(db).nativeInFullscreen).toBe(true)
  })

  it('merges a quiet hours patch without dropping the other times', () => {
    updateNotificationSettings(db, { quietHours: { enabled: true } })
    updateNotificationSettings(db, { quietHours: { start: 1380 } })

    expect(readNotificationSettings(db).quietHours).toEqual({
      enabled: true,
      start: 1380,
      end: 420,
    })
  })

  it('keeps the latest settings across separate updates', () => {
    updateNotificationSettings(db, { corner: 'top-left' })
    updateNotificationSettings(db, { size: 'large' })

    expect(readNotificationSettings(db)).toMatchObject({ corner: 'top-left', size: 'large' })
  })

  it('falls back to the defaults when the stored value is not valid settings', () => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'notifications.settings',
      JSON.stringify({ corner: 'somewhere' }),
    )

    expect(readNotificationSettings(db)).toEqual(DEFAULT_NOTIFICATION_SETTINGS)
  })

  it('keeps saved settings from before a platform existed, turning the new platform on', () => {
    const olderPlatforms = Object.fromEntries(
      Object.entries({ ...DEFAULT_NOTIFICATION_SETTINGS.enabledPlatforms, xbox: false }).filter(
        ([platform]) => platform !== 'shadps4',
      ),
    )
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'notifications.settings',
      JSON.stringify({
        ...DEFAULT_NOTIFICATION_SETTINGS,
        corner: 'top-left',
        enabledPlatforms: olderPlatforms,
      }),
    )

    const settings = readNotificationSettings(db)

    expect(settings.corner).toBe('top-left')
    expect(settings.enabledPlatforms).toMatchObject({ xbox: false, shadps4: true })
  })

  it('falls back to the defaults when the stored value is not JSON', () => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'notifications.settings',
      'not json',
    )

    expect(readNotificationSettings(db)).toEqual(DEFAULT_NOTIFICATION_SETTINGS)
  })
})

describe('onboarding completed setting', () => {
  let db: DatabaseSync

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    applyMigrations(db)
  })

  it('has not been completed until it is saved', () => {
    expect(readOnboardingCompleted(db)).toBe(false)
  })

  it('is completed once saved, and stays that way', () => {
    saveOnboardingCompleted(db)

    expect(readOnboardingCompleted(db)).toBe(true)
  })

  it('stores it as JSON in the setting table', () => {
    saveOnboardingCompleted(db)

    expect(db.prepare('SELECT key, value FROM setting').all()).toEqual([
      { key: 'onboarding.completed', value: 'true' },
    ])
  })

  it('treats a corrupt stored value as not completed', () => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(
      'onboarding.completed',
      'not json',
    )

    expect(readOnboardingCompleted(db)).toBe(false)
  })
})

describe('log level', () => {
  let db: DatabaseSync

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    applyMigrations(db)
  })

  it('defaults to info', () => {
    expect(readLogLevel(db)).toBe('info')
  })

  it('saves and reads back a level', () => {
    saveLogLevel(db, 'debug')

    expect(readLogLevel(db)).toBe('debug')
  })

  it('falls back to info for a value it does not know', () => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run('logging.level', '"loud"')

    expect(readLogLevel(db)).toBe('info')
  })

  it('falls back to info for a value that is not JSON', () => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run('logging.level', 'debug')

    expect(readLogLevel(db)).toBe('info')
  })
})

describe('update settings', () => {
  let db: DatabaseSync

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    applyMigrations(db)
  })

  it('defaults to automatic checking with nothing dismissed or notified', () => {
    expect(readUpdateSettings(db)).toEqual({
      autoCheck: true,
      dismissedVersion: null,
      notifiedVersion: null,
    })
  })

  it('saves each setting on its own and reads them back', () => {
    saveUpdateSettings(db, { autoCheck: false })
    saveUpdateSettings(db, { dismissedVersion: '1.1.0' })
    saveUpdateSettings(db, { notifiedVersion: '1.2.0' })

    expect(readUpdateSettings(db)).toEqual({
      autoCheck: false,
      dismissedVersion: '1.1.0',
      notifiedVersion: '1.2.0',
    })
  })

  it('clears a version saved as null', () => {
    saveUpdateSettings(db, { dismissedVersion: '1.1.0' })
    saveUpdateSettings(db, { dismissedVersion: null })

    expect(readUpdateSettings(db).dismissedVersion).toBeNull()
  })

  it.each([
    ['autoCheck', 'updates.autoCheck', '"yes"'],
    ['autoCheck', 'updates.autoCheck', 'not json'],
    ['dismissedVersion', 'updates.dismissedVersion', '5'],
  ])('falls back to the default for a bad stored %s', (_name, key, value) => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run(key, value)

    expect(readUpdateSettings(db)).toEqual({
      autoCheck: true,
      dismissedVersion: null,
      notifiedVersion: null,
    })
  })
})

describe('emulator program setting', () => {
  let db: DatabaseSync

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    applyMigrations(db)
  })

  it('is null until one is saved', () => {
    expect(readEmulatorProgram(db, 'rpcs3')).toBeNull()
  })

  it('saves a path and reads it back', () => {
    saveEmulatorProgram(db, 'rpcs3', 'E:\\Tools\\rpcs3.exe')

    expect(readEmulatorProgram(db, 'rpcs3')).toBe('E:\\Tools\\rpcs3.exe')
  })

  it('ignores a stored value that is not a string', () => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run('emulator.rpcs3.exe', '42')

    expect(readEmulatorProgram(db, 'rpcs3')).toBeNull()
  })

  it('survives invalid JSON', () => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run('emulator.rpcs3.exe', '{nope')

    expect(readEmulatorProgram(db, 'rpcs3')).toBeNull()
  })
})

describe('seen release notes', () => {
  it('is null until a version is saved', () => {
    const db = new DatabaseSync(':memory:')
    applyMigrations(db)
    expect(readSeenReleaseNotes(db)).toBeNull()

    saveSeenReleaseNotes(db, '1.6.0')

    expect(readSeenReleaseNotes(db)).toBe('1.6.0')
  })
})

describe('feedback prompt schedule', () => {
  let db: DatabaseSync

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    applyMigrations(db)
  })

  it('is unset until a time is saved', () => {
    expect(readFeedbackAskAt(db)).toBeUndefined()
  })

  it('saves a time and reads it back', () => {
    saveFeedbackAskAt(db, 1_700_000_000_000)

    expect(readFeedbackAskAt(db)).toBe(1_700_000_000_000)
  })

  it('keeps "never ask again" as null rather than unset', () => {
    saveFeedbackAskAt(db, 1_700_000_000_000)
    saveFeedbackAskAt(db, null)

    expect(readFeedbackAskAt(db)).toBeNull()
  })

  it.each([
    ['text', '"soon"'],
    ['a negative number', '-5'],
    ['a fraction', '1.5'],
    ['invalid JSON', '{nope'],
  ])('treats %s as unset', (_label, value) => {
    db.prepare('INSERT INTO setting (key, value) VALUES (?, ?)').run('feedback.askAt', value)

    expect(readFeedbackAskAt(db)).toBeUndefined()
  })
})
