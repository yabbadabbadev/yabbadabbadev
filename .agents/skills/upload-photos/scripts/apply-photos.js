import { execFileSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

import { expandUserPath } from './inspect-photos.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '../../../..')

const DEFAULT_ORIGINALS_DIR = path.join(REPO_ROOT, 'src/originals')
const DEFAULT_ANNOTATIONS_FILE = path.join(
  REPO_ROOT,
  'src/photos-annotations.json',
)
const DEFAULT_METADATA_FILE = path.join(REPO_ROOT, 'src/photos-metadata.json')
const DEFAULT_OUTPUT_DIR = path.join(REPO_ROOT, 'public/images')
const DEFAULT_PROCESS_SCRIPT = path.join(REPO_ROOT, 'scripts/process-images.js')

const HEIC_IMAGE_RE = /\.(heic|heif)$/i

export function upsertAnnotations(existing, entries) {
  const merged = { ...(existing || {}) }
  for (const entry of entries) {
    const place = String(entry.place || '').trim()
    const comment =
      entry.comment !== undefined ? String(entry.comment).trim() : ''
    merged[entry.id] = comment ? { place, comment } : { place }
  }
  const sorted = {}
  for (const key of Object.keys(merged).sort()) {
    sorted[key] = merged[key]
  }
  return sorted
}

export function validateManifestEntries(
  entries,
  { originalsDir = DEFAULT_ORIGINALS_DIR } = {},
) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('Manifest must be a non-empty JSON array.')
  }

  const seenIds = new Set()
  return entries.map((entry, idx) => {
    const rawSource = entry?.sourcePath
    if (!rawSource || typeof rawSource !== 'string') {
      throw new Error(`Entry #${idx + 1}: missing sourcePath.`)
    }
    const resolvedSource = path.resolve(expandUserPath(rawSource))
    if (!fs.existsSync(resolvedSource)) {
      throw new Error(
        `Entry #${idx + 1}: source file not found (${resolvedSource}).`,
      )
    }

    const place = typeof entry.place === 'string' ? entry.place.trim() : ''
    if (!place) {
      throw new Error(
        `Entry #${idx + 1}: place is required and cannot be empty.`,
      )
    }
    const comment =
      typeof entry.comment === 'string' ? entry.comment.trim() : ''

    const originalFilename = path.basename(resolvedSource)
    const isHeic = HEIC_IMAGE_RE.test(originalFilename)
    const ext = isHeic ? '.jpeg' : path.extname(originalFilename)
    const id = entry.targetName
      ? path.parse(String(entry.targetName).trim()).name
      : path.parse(originalFilename).name

    if (!id) {
      throw new Error(`Entry #${idx + 1}: could not derive a valid photo id.`)
    }
    if (seenIds.has(id)) {
      throw new Error(`Duplicate photo id in batch: "${id}".`)
    }
    seenIds.add(id)

    const targetFilename = `${id}${ext}`
    const targetPath = path.join(originalsDir, targetFilename)
    if (fs.existsSync(targetPath) && !entry.overwrite) {
      throw new Error(
        `Target already exists in originals (${targetFilename}). Set "overwrite": true or pass "targetName" to rename.`,
      )
    }

    return {
      sourcePath: resolvedSource,
      id,
      targetFilename,
      targetPath,
      isHeic,
      place,
      comment,
    }
  })
}

export function applyPhotoBatch(
  entries,
  {
    originalsDir = DEFAULT_ORIGINALS_DIR,
    annotationsFile = DEFAULT_ANNOTATIONS_FILE,
    metadataFile = DEFAULT_METADATA_FILE,
    outputDir = DEFAULT_OUTPUT_DIR,
    processScript = DEFAULT_PROCESS_SCRIPT,
  } = {},
) {
  const validated = validateManifestEntries(entries, { originalsDir })
  fs.mkdirSync(originalsDir, { recursive: true })

  for (const item of validated) {
    if (item.isHeic) {
      execFileSync(
        'sips',
        ['-s', 'format', 'jpeg', item.sourcePath, '--out', item.targetPath],
        {
          stdio: 'pipe',
        },
      )
    } else {
      fs.copyFileSync(item.sourcePath, item.targetPath)
    }
  }

  const existingAnnotations = fs.existsSync(annotationsFile)
    ? JSON.parse(fs.readFileSync(annotationsFile, 'utf8'))
    : {}
  const nextAnnotations = upsertAnnotations(existingAnnotations, validated)
  fs.writeFileSync(
    annotationsFile,
    `${JSON.stringify(nextAnnotations, null, 2)}\n`,
  )

  execFileSync(process.execPath, [processScript], { stdio: 'pipe' })

  const metadata = JSON.parse(fs.readFileSync(metadataFile, 'utf8'))
  const metadataById = new Map(metadata.map((record) => [record.id, record]))

  const verified = validated.map((item) => {
    const record = metadataById.get(item.id)
    if (!record) {
      throw new Error(
        `Photo "${item.id}" was not emitted to ${metadataFile} (likely missing GPS EXIF).`,
      )
    }
    const thumbPath = path.join(outputDir, 'thumbnails', `${item.id}.jpeg`)
    const displayPath = path.join(outputDir, 'display', `${item.id}.jpeg`)
    if (!fs.existsSync(thumbPath) || !fs.existsSync(displayPath)) {
      throw new Error(`Generated image assets missing for "${item.id}".`)
    }
    return {
      id: item.id,
      filename: item.targetFilename,
      date: record.date,
      lat: record.lat,
      lon: record.lon,
      place: record.place,
      ...(record.comment ? { comment: record.comment } : {}),
    }
  })

  return {
    addedCount: verified.length,
    totalPhotos: metadata.length,
    added: verified,
  }
}

if (process.argv[1] === __filename) {
  const flag = process.argv[2]
  let rawJson = ''

  if (flag === '--manifest' && process.argv[3]) {
    rawJson = process.argv[3]
  } else if (flag === '--stdin') {
    rawJson = fs.readFileSync(0, 'utf8')
  } else {
    console.error(
      'Usage: node .agents/skills/upload-photos/scripts/apply-photos.js --manifest \'[{"sourcePath":"...","place":"...","comment":"..."}]\' | --stdin',
    )
    process.exit(1)
  }

  try {
    const manifest = JSON.parse(rawJson)
    const result = applyPhotoBatch(manifest)
    console.log(JSON.stringify(result, null, 2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}
