import { describe, expect, it } from 'vitest'
import { createReleaseNotesService } from './release-notes-service'

const NOTES = ['1.7.0', '1.6.0', '1.5.0', '1.4.0'].map((version) => ({ version, changes: ['x'] }))

function setup(currentVersion: string, stored: string | null) {
  let seen = stored
  const service = createReleaseNotesService({
    currentVersion,
    readSeenVersion: () => seen,
    saveSeenVersion: (version) => {
      seen = version
    },
    notes: NOTES,
  })
  return { service, versions: () => service.unseen().map((note) => note.version) }
}

describe('createReleaseNotesService', () => {
  it('shows nothing on a fresh install', () => {
    const { service, versions } = setup('1.6.0', null)

    service.start(false)

    expect(versions()).toEqual([])
  })

  it('shows only this version to someone updating from before release notes existed', () => {
    const { service, versions } = setup('1.6.0', null)

    service.start(true)

    expect(versions()).toEqual(['1.6.0'])
  })

  it('shows every version since the last one seen, but none newer than the app', () => {
    const { service, versions } = setup('1.6.0', '1.4.0')

    service.start(true)

    expect(versions()).toEqual(['1.6.0', '1.5.0'])
  })

  it('keeps showing them until they are marked seen', () => {
    const { service, versions } = setup('1.6.0', '1.5.0')
    expect(versions()).toEqual(['1.6.0'])
    expect(versions()).toEqual(['1.6.0'])

    service.markSeen()

    expect(versions()).toEqual([])
  })

  it('shows nothing after going back to an older version', () => {
    expect(setup('1.5.0', '1.6.0').versions()).toEqual([])
  })
})
