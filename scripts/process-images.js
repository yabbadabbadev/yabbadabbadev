import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

import ExifReader from 'exifreader'
import sharp from 'sharp'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const ORIGINALS_DIR = path.join(__dirname, '../src/originals')
const OUTPUT_DIR = path.join(__dirname, '../public/images')
const METADATA_FILE = path.join(__dirname, '../src/photos-metadata.json')
const ANNOTATIONS_FILE = path.join(__dirname, '../src/photos-annotations.json')

const DEFAULT_DATE = '2025-01-01'
const DEFAULT_YEAR = 2025
const DEFAULT_MONTH = 1
const THUMBNAIL_SIZE = 120
const DISPLAY_MAX_SIZE = 1200

export function mergeAnnotation(photo, annotations) {
  const entry = annotations?.[photo.id]
  if (!entry || !entry.place) {
    return photo
  }
  return {
    ...photo,
    place: entry.place,
    ...(entry.comment ? { comment: entry.comment } : {}),
  }
}

function extractExifDate(dateTag) {
  let dateStr = DEFAULT_DATE
  if (dateTag) {
    const datePart = dateTag.split(' ')[0]
    if (datePart) {
      dateStr = datePart.replace(/:/g, '-')
    }
  }
  const [yearRaw, monthRaw] = dateStr.split('-')
  return {
    date: dateStr,
    year: parseInt(yearRaw, 10) || DEFAULT_YEAR,
    month: parseInt(monthRaw, 10) || DEFAULT_MONTH,
  }
}

export function parseMetadata(tags) {
  const lat = tags.GPSLatitude ? tags.GPSLatitude.description : null
  const lon = tags.GPSLongitude ? tags.GPSLongitude.description : null
  if (lat === null || lon === null) {
    return null
  }

  const latRef = tags.GPSLatitudeRef
    ? String(
        tags.GPSLatitudeRef.value[0] || tags.GPSLatitudeRef.description || 'N',
      )
        .trim()
        .toUpperCase()
    : 'N'
  const lonRef = tags.GPSLongitudeRef
    ? String(
        tags.GPSLongitudeRef.value[0] ||
          tags.GPSLongitudeRef.description ||
          'E',
      )
        .trim()
        .toUpperCase()
    : 'E'
  const dateTag = tags.DateTimeOriginal
    ? tags.DateTimeOriginal.description
    : tags.DateTime
      ? tags.DateTime.description
      : null

  const { date, year, month } = extractExifDate(dateTag)

  let latVal = parseFloat(lat)
  let lonVal = parseFloat(lon)
  if (latRef.startsWith('S')) {
    latVal = -Math.abs(latVal)
  }
  if (lonRef.startsWith('W')) {
    lonVal = -Math.abs(lonVal)
  }

  return { lat: latVal, lon: lonVal, date, year, month }
}

async function processPhotoFile(file, annotations) {
  const inputPath = path.join(ORIGINALS_DIR, file)
  const name = path.parse(file).name
  const fileBuffer = fs.readFileSync(inputPath)
  const tags = ExifReader.load(fileBuffer)

  const parsed = parseMetadata(tags)
  if (!parsed) {
    console.warn(`Skipping ${file}: Missing GPS metadata`)
    return null
  }

  const outputFilename = `${name}.jpeg`

  await sharp(fileBuffer)
    .rotate()
    .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'cover' })
    .toFormat('jpeg', { quality: 80 })
    .toFile(path.join(OUTPUT_DIR, 'thumbnails', outputFilename))

  await sharp(fileBuffer)
    .rotate()
    .resize(DISPLAY_MAX_SIZE, DISPLAY_MAX_SIZE, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .toFormat('jpeg', { quality: 85 })
    .toFile(path.join(OUTPUT_DIR, 'display', outputFilename))

  const photoRecord = mergeAnnotation(
    {
      id: name,
      filename: file,
      lat: parsed.lat,
      lon: parsed.lon,
      date: parsed.date,
      year: parsed.year,
      month: parsed.month,
      thumbnail: `/images/thumbnails/${outputFilename}`,
      display: `/images/display/${outputFilename}`,
    },
    annotations,
  )
  if (!photoRecord.place) {
    console.warn(
      `Missing annotation for ${file} (id: ${name}) in src/photos-annotations.json`,
    )
  }
  console.log(
    `Processed ${file}: Lat=${parsed.lat}, Lon=${parsed.lon}, Date=${parsed.date}`,
  )
  return photoRecord
}

async function main() {
  console.log('Starting image processing...')
  if (!fs.existsSync(ORIGINALS_DIR)) {
    console.error(`Originals directory not found: ${ORIGINALS_DIR}`)
    process.exit(1)
  }

  fs.mkdirSync(path.join(OUTPUT_DIR, 'thumbnails'), { recursive: true })
  fs.mkdirSync(path.join(OUTPUT_DIR, 'display'), { recursive: true })

  const annotations = fs.existsSync(ANNOTATIONS_FILE)
    ? JSON.parse(fs.readFileSync(ANNOTATIONS_FILE, 'utf8'))
    : {}

  const files = fs
    .readdirSync(ORIGINALS_DIR)
    .filter((f) => /\.(jpe?g|png)$/i.test(f))
  const metadata = []

  for (const file of files) {
    try {
      const record = await processPhotoFile(file, annotations)
      if (record) {
        metadata.push(record)
      }
    } catch (error) {
      console.error(`Error processing file ${file}:`, error)
    }
  }

  fs.writeFileSync(METADATA_FILE, JSON.stringify(metadata, null, 2))
  console.log(`Wrote metadata database of ${metadata.length} photos.`)
}

if (process.argv[1] === __filename) {
  main().catch((err) => {
    console.error('Error processing images:', err)
    process.exit(1)
  })
}
