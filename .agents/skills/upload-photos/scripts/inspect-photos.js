import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

import ExifReader from 'exifreader'

import { parseMetadata } from '../../../../scripts/process-images.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '../../../..')

const DEFAULT_ORIGINALS_DIR = path.join(REPO_ROOT, 'src/originals')
const DEFAULT_ANNOTATIONS_FILE = path.join(
  REPO_ROOT,
  'src/photos-annotations.json',
)

const DIRECT_IMAGE_RE = /\.(jpe?g|png)$/i
const HEIC_IMAGE_RE = /\.(heic|heif)$/i

export function expandUserPath(inputPath) {
  if (!inputPath) return ''
  if (inputPath === '~') return os.homedir()
  if (inputPath.startsWith('~/')) {
    return path.join(os.homedir(), inputPath.slice(2))
  }
  return inputPath
}

function collectCandidateFiles(resolvedPath) {
  const stat = fs.statSync(resolvedPath)
  if (stat.isFile()) {
    return [resolvedPath]
  }
  if (stat.isDirectory()) {
    return fs
      .readdirSync(resolvedPath)
      .filter((name) => DIRECT_IMAGE_RE.test(name) || HEIC_IMAGE_RE.test(name))
      .sort()
      .map((name) => path.join(resolvedPath, name))
  }
  return []
}

export function inspectSourcePath(
  sourcePath,
  {
    originalsDir = DEFAULT_ORIGINALS_DIR,
    annotationsFile = DEFAULT_ANNOTATIONS_FILE,
  } = {},
) {
  const expanded = path.resolve(expandUserPath(sourcePath))
  if (!fs.existsSync(expanded)) {
    throw new Error(`Source path not found: ${expanded}`)
  }

  const existingOriginals = fs.existsSync(originalsDir)
    ? new Set(
        fs
          .readdirSync(originalsDir)
          .filter((f) => DIRECT_IMAGE_RE.test(f))
          .map((f) => path.parse(f).name),
      )
    : new Set()

  const annotations = fs.existsSync(annotationsFile)
    ? JSON.parse(fs.readFileSync(annotationsFile, 'utf8'))
    : {}

  const files = collectCandidateFiles(expanded)
  const items = files.map((filePath) => {
    const filename = path.basename(filePath)
    const id = path.parse(filename).name
    const isHeic = HEIC_IMAGE_RE.test(filename)
    const isDirect = DIRECT_IMAGE_RE.test(filename)

    if (!isDirect && !isHeic) {
      return {
        sourcePath: filePath,
        filename,
        id,
        targetFilename: null,
        needsConversion: false,
        status: 'unsupported_format',
        reason: 'Only .jpg, .jpeg, .png, .heic, and .heif files are supported.',
      }
    }

    const targetFilename = isHeic ? `${id}.jpeg` : filename
    const existsInOriginals = existingOriginals.has(id)
    const existsInAnnotations = Object.prototype.hasOwnProperty.call(
      annotations,
      id,
    )

    try {
      const buffer = fs.readFileSync(filePath)
      const tags = ExifReader.load(buffer)
      const parsed = parseMetadata(tags)

      if (!parsed) {
        return {
          sourcePath: filePath,
          filename,
          id,
          targetFilename,
          needsConversion: isHeic,
          existsInOriginals,
          existsInAnnotations,
          status: 'missing_gps',
          reason:
            'No GPS EXIF metadata found; scripts/process-images.js would skip this photo.',
        }
      }

      const status =
        existsInOriginals || existsInAnnotations ? 'collision' : 'ready'
      return {
        sourcePath: filePath,
        filename,
        id,
        targetFilename,
        needsConversion: isHeic,
        existsInOriginals,
        existsInAnnotations,
        lat: parsed.lat,
        lon: parsed.lon,
        date: parsed.date,
        status,
      }
    } catch (error) {
      return {
        sourcePath: filePath,
        filename,
        id,
        targetFilename,
        needsConversion: isHeic,
        existsInOriginals,
        existsInAnnotations,
        status: 'error',
        reason: error instanceof Error ? error.message : String(error),
      }
    }
  })

  return {
    sourcePath: expanded,
    total: items.length,
    ready: items.filter((item) => item.status === 'ready').length,
    collisions: items.filter((item) => item.status === 'collision').length,
    missingGps: items.filter((item) => item.status === 'missing_gps').length,
    errors: items.filter(
      (item) => item.status === 'error' || item.status === 'unsupported_format',
    ).length,
    items,
  }
}

if (process.argv[1] === __filename) {
  const inputPath = process.argv[2]
  if (!inputPath) {
    console.error(
      'Usage: node .agents/skills/upload-photos/scripts/inspect-photos.js <file-or-dir-path>',
    )
    process.exit(1)
  }
  try {
    const report = inspectSourcePath(inputPath)
    console.log(JSON.stringify(report, null, 2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}
