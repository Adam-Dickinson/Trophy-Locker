import { describe, expect, it } from 'vitest'
import { version } from '../../package.json'
import { compareVersions, notesUpTo, RELEASE_NOTES } from './release-notes'

describe('RELEASE_NOTES', () => {
  it('has notes for the version in package.json, so no release ships without them', () => {
    expect(RELEASE_NOTES.map((note) => note.version)).toContain(version)
  })

  it('is newest first, with at least one change each', () => {
    const versions = RELEASE_NOTES.map((note) => note.version)
    expect(versions).toEqual([...versions].sort((a, b) => compareVersions(b, a)))
    for (const note of RELEASE_NOTES) expect(note.changes.length).toBeGreaterThan(0)
  })
})

describe('compareVersions', () => {
  it.each([
    ['1.10.0', '1.9.9', 1],
    ['1.5.0', '1.5.0', 0],
    ['1.5.0', '1.5.1', -1],
    ['2.0.0', '1.9.0', 1],
  ])('compares %s with %s by number', (a, b, sign) => {
    expect(Math.sign(compareVersions(a, b))).toBe(sign)
  })
})

describe('notesUpTo', () => {
  it('leaves out versions newer than the one given', () => {
    const notes = ['1.2.0', '1.1.0', '1.0.0'].map((v) => ({ version: v, changes: ['x'] }))

    expect(notesUpTo('1.1.0', notes).map((note) => note.version)).toEqual(['1.1.0', '1.0.0'])
  })
})
