import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

import { describe, it, expect, beforeEach, afterEach } from 'vitest'

import {
  upsertAnnotations,
  validateManifestEntries,
} from '../../../.agents/skills/upload-photos/scripts/apply-photos.js'
import { inspectSourcePath } from '../../../.agents/skills/upload-photos/scripts/inspect-photos.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '../../..')
const SAMPLE_PHOTO_WITH_GPS = path.join(REPO_ROOT, 'src/originals/oporto.jpeg')

describe('upload-photos skill scripts', () => {
  let tmpDir
  let originalsDir
  let annotationsFile

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upload-photos-test-'))
    originalsDir = path.join(tmpDir, 'originals')
    fs.mkdirSync(originalsDir, { recursive: true })
    annotationsFile = path.join(tmpDir, 'photos-annotations.json')
    fs.writeFileSync(
      annotationsFile,
      JSON.stringify(
        { existing: { place: 'España', comment: 'Madrid' } },
        null,
        2,
      ),
    )
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  describe('inspectSourcePath', () => {
    it('inspects a single valid photo with GPS EXIF and marks it ready', () => {
      const incoming = path.join(tmpDir, 'suiza-hoy.jpeg')
      fs.copyFileSync(SAMPLE_PHOTO_WITH_GPS, incoming)

      const report = inspectSourcePath(incoming, {
        originalsDir,
        annotationsFile,
      })

      expect(report.total).toBe(1)
      expect(report.ready).toBe(1)
      expect(report.items[0]).toMatchObject({
        id: 'suiza-hoy',
        filename: 'suiza-hoy.jpeg',
        targetFilename: 'suiza-hoy.jpeg',
        status: 'ready',
        needsConversion: false,
        existsInOriginals: false,
        existsInAnnotations: false,
      })
      expect(typeof report.items[0].lat).toBe('number')
      expect(typeof report.items[0].lon).toBe('number')
      expect(report.items[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })

    it('detects collisions when id already exists in originals or annotations', () => {
      const incoming = path.join(tmpDir, 'existing.jpeg')
      fs.copyFileSync(SAMPLE_PHOTO_WITH_GPS, incoming)

      const report = inspectSourcePath(incoming, {
        originalsDir,
        annotationsFile,
      })

      expect(report.items[0].status).toBe('collision')
      expect(report.items[0].existsInAnnotations).toBe(true)
    })

    it('marks images without GPS EXIF as missing_gps', () => {
      // Minimal valid 1x1 PNG without EXIF
      const pngBytes = Buffer.from(
        '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
        'hex',
      )
      const noGpsFile = path.join(tmpDir, 'no-gps.png')
      fs.writeFileSync(noGpsFile, pngBytes)

      const report = inspectSourcePath(noGpsFile, {
        originalsDir,
        annotationsFile,
      })

      expect(report.total).toBe(1)
      expect(report.ready).toBe(0)
      expect(report.items[0].status).toBe('missing_gps')
    })

    it('scans a directory and ignores non-image files', () => {
      const folder = path.join(tmpDir, 'incoming')
      fs.mkdirSync(folder)
      fs.copyFileSync(SAMPLE_PHOTO_WITH_GPS, path.join(folder, 'foto-a.jpeg'))
      fs.writeFileSync(path.join(folder, 'notes.txt'), 'ignore me')

      const report = inspectSourcePath(folder, {
        originalsDir,
        annotationsFile,
      })

      expect(report.total).toBe(1)
      expect(report.items[0].id).toBe('foto-a')
    })
  })

  describe('apply-photos helpers', () => {
    it('upserts annotations with trimmed values, omits empty comment, and sorts keys', () => {
      const existing = {
        oporto: { place: 'Oporto', comment: 'Gaia' },
      }
      const updated = upsertAnnotations(existing, [
        { id: 'bern', place: '  Suiza  ', comment: '  Casco antiguo  ' },
        { id: 'alpes', place: 'Suiza', comment: '   ' },
      ])

      expect(Object.keys(updated)).toEqual(['alpes', 'bern', 'oporto'])
      expect(updated.bern).toEqual({ place: 'Suiza', comment: 'Casco antiguo' })
      expect(updated.alpes).toEqual({ place: 'Suiza' })
    })

    it('rejects manifest entries missing place or pointing to nonexistent files', () => {
      const incoming = path.join(tmpDir, 'ok.jpeg')
      fs.copyFileSync(SAMPLE_PHOTO_WITH_GPS, incoming)

      expect(() =>
        validateManifestEntries([{ sourcePath: incoming, place: '   ' }], {
          originalsDir,
        }),
      ).toThrow(/place/i)

      expect(() =>
        validateManifestEntries(
          [{ sourcePath: path.join(tmpDir, 'missing.jpeg'), place: 'Suiza' }],
          { originalsDir },
        ),
      ).toThrow(/not found/i)
    })
  })
})
