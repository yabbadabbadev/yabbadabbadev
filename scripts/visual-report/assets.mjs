import fs from 'node:fs/promises'
import path from 'node:path'

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
}

export const SUPPORTED_IMAGE_FORMATS = new Set([
  'webp',
  'webp-lossless',
  'png',
  'jpeg',
])

export async function encodeImageAsDataUri(
  filePath,
  { imageFormat = 'webp', quality = 90 } = {},
) {
  if (!SUPPORTED_IMAGE_FORMATS.has(imageFormat)) {
    throw new Error(
      `Unsupported image format "${imageFormat}". Use: ${[...SUPPORTED_IMAGE_FORMATS].join(', ')}.`,
    )
  }
  const raw = await fs.readFile(filePath)
  const ext = path.extname(filePath).toLowerCase()

  if (ext === '.svg' || ext === '.gif') {
    const mime = MIME_BY_EXT[ext] ?? 'application/octet-stream'
    return {
      dataUri: `data:${mime};base64,${raw.toString('base64')}`,
      bytes: raw.length,
      mime,
    }
  }

  if (imageFormat === 'png' && ext === '.png') {
    return {
      dataUri: `data:image/png;base64,${raw.toString('base64')}`,
      bytes: raw.length,
      mime: 'image/png',
    }
  }

  const { default: sharp } = await import('sharp')
  let buffer
  let mime
  if (imageFormat === 'webp') {
    buffer = await sharp(raw).webp({ quality }).toBuffer()
    mime = 'image/webp'
  } else if (imageFormat === 'webp-lossless') {
    buffer = await sharp(raw).webp({ lossless: true }).toBuffer()
    mime = 'image/webp'
  } else if (imageFormat === 'jpeg') {
    buffer = await sharp(raw).jpeg({ quality, mozjpeg: true }).toBuffer()
    mime = 'image/jpeg'
  } else {
    buffer = await sharp(raw).png({ compressionLevel: 9 }).toBuffer()
    mime = 'image/png'
  }

  return {
    dataUri: `data:${mime};base64,${buffer.toString('base64')}`,
    bytes: buffer.length,
    mime,
  }
}

export async function buildInlineAssetsMap(
  config,
  baseDir,
  { imageFormat = 'webp', quality = 90, fallbackDir = null } = {},
) {
  const uniqueSources = new Set()
  for (const section of config.comparisons || []) {
    if (section.beforeSrc) uniqueSources.add(section.beforeSrc)
    if (section.afterSrc) uniqueSources.add(section.afterSrc)
  }

  const assets = new Map()
  let originalBytes = 0
  let encodedBytes = 0

  for (const src of uniqueSources) {
    if (/^(data:|https?:)/i.test(src)) continue
    let resolved = path.resolve(baseDir, src)
    let stat
    try {
      stat = await fs.stat(resolved)
    } catch (error) {
      if (fallbackDir) {
        resolved = path.resolve(fallbackDir, src)
        stat = await fs.stat(resolved)
      } else {
        throw error
      }
    }
    originalBytes += stat.size
    const encoded = await encodeImageAsDataUri(resolved, {
      imageFormat,
      quality,
    })
    encodedBytes += encoded.bytes
    assets.set(src, encoded.dataUri)
  }

  return {
    assets,
    count: assets.size,
    originalBytes,
    encodedBytes,
  }
}

export function buildAssetMap(config, inlineAssets) {
  if (!inlineAssets) {
    return { assetKeyMap: null, serializedAssets: null }
  }
  const assetKeyMap = new Map()
  const serializedAssets = {}
  let nextIndex = 0
  for (const section of config.comparisons || []) {
    for (const src of [section.beforeSrc, section.afterSrc]) {
      if (!src || assetKeyMap.has(src)) continue
      const dataUri = inlineAssets.get(src) ?? inlineAssets[src]
      if (!dataUri) continue
      const key = `asset-${nextIndex}`
      nextIndex += 1
      assetKeyMap.set(src, key)
      serializedAssets[key] = dataUri
    }
  }
  if (assetKeyMap.size === 0) {
    return { assetKeyMap: null, serializedAssets: null }
  }
  return { assetKeyMap, serializedAssets }
}
