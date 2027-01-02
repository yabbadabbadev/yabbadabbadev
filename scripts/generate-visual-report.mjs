#!/usr/bin/env node
/**
 * Deterministic generator for self-contained Visual QA HTML reports (file:// compatible).
 * Supports interactive Slider (split curtain) vs Side-by-Side toggles and synced before/after videos.
 *
 * Usage:
 *   node scripts/generate-visual-report.mjs --config <path/to/report.json> --out <path/to/index.html>
 */
import fs from 'node:fs/promises'
import path from 'node:path'

import { ensureVisualTestsLink } from './ensure-visual-tests-link.mjs'
import {
  buildInlineAssetsMap,
  encodeImageAsDataUri,
  SUPPORTED_IMAGE_FORMATS,
} from './visual-report/assets.mjs'
import { buildVisualReportHtml } from './visual-report/htmlTemplate.mjs'
import { updateVisualTestsIndex } from './visual-report/indexPage.mjs'
import {
  buildVisualReportMarkdown,
  sanitizeArtifactName,
} from './visual-report/markdownReport.mjs'

export {
  buildInlineAssetsMap,
  buildVisualReportHtml,
  buildVisualReportMarkdown,
  encodeImageAsDataUri,
  sanitizeArtifactName,
  SUPPORTED_IMAGE_FORMATS,
  updateVisualTestsIndex,
}

const CLI_USAGE =
  'Usage: node scripts/generate-visual-report.mjs --config <report.json> --out <index.html> [--inline] [--artifact-out <artifact.html>] [--markdown-out <artifact.md>] [--markdown-include-images] [--image-format webp|webp-lossless|png|jpeg] [--image-quality 90] [--no-index]'

function hasBooleanFlag(argv, flag) {
  return argv.slice(2).includes(`--${flag}`)
}

function parseCliArgs(argv) {
  const args = {}
  const booleanFlags = new Set([
    'inline',
    'no-index',
    'markdown-include-images',
  ])
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i]
    if (!key.startsWith('--')) continue
    const name = key.slice(2)
    if (booleanFlags.has(name)) {
      args[name] = true
      continue
    }
    if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      args[name] = argv[i + 1]
      i += 1
    }
  }
  return args
}

async function writeInlineHtmlReport({
  config,
  configDir,
  outDir,
  outPath,
  imageFormat,
  imageQuality,
  label,
}) {
  const inlineResult = await buildInlineAssetsMap(config, configDir, {
    imageFormat,
    quality: imageQuality,
    fallbackDir: outDir,
  })
  const html = buildVisualReportHtml(config, {
    inlineAssets: inlineResult.assets,
    omitVideos: Boolean((config.videos || []).length > 0),
  })
  await fs.mkdir(path.dirname(outPath), { recursive: true })
  await fs.writeFile(outPath, html, 'utf8')
  console.log(
    `Generated ${label}: ${outPath} (${inlineResult.count} unique images, ${(inlineResult.originalBytes / 1024).toFixed(0)} KB raw -> ${(inlineResult.encodedBytes / 1024).toFixed(0)} KB ${imageFormat}, ${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(0)} KB HTML)`,
  )
}

async function main(argv) {
  const args = parseCliArgs(argv)
  if (!args.config || !args.out) {
    console.error(CLI_USAGE)
    process.exit(1)
  }

  const imageFormat = args['image-format'] || 'webp'
  const imageQuality = args['image-quality']
    ? Number.parseInt(args['image-quality'], 10)
    : 90
  const isInlineOut = Boolean(args.inline) || hasBooleanFlag(argv, 'inline')
  const shouldUpdateIndex = !args['no-index']

  const { sharedDir } = shouldUpdateIndex
    ? await ensureVisualTestsLink(process.cwd())
    : { sharedDir: null }

  const configPath = path.resolve(args.config)
  const configDir = path.dirname(configPath)
  const outDir = path.dirname(path.resolve(args.out))
  const raw = await fs.readFile(configPath, 'utf8')
  const config = JSON.parse(raw)

  if (isInlineOut) {
    await writeInlineHtmlReport({
      config,
      configDir,
      outDir,
      outPath: args.out,
      imageFormat,
      imageQuality,
      label: 'inline visual QA report',
    })
  } else {
    const html = buildVisualReportHtml(config)
    await fs.mkdir(path.dirname(args.out), { recursive: true })
    await fs.writeFile(args.out, html, 'utf8')
    console.log(`Generated visual QA report: ${args.out}`)
  }

  if (args['artifact-out']) {
    await writeInlineHtmlReport({
      config,
      configDir,
      outDir,
      outPath: args['artifact-out'],
      imageFormat,
      imageQuality,
      label: 'PR artifact HTML',
    })
  }

  if (args['markdown-out']) {
    const includeComparisons =
      Boolean(args['markdown-include-images']) ||
      (config.videos || []).length === 0
    const { markdown, attachments } = buildVisualReportMarkdown(config, {
      includeComparisons,
      includeVideos: true,
    })
    await fs.mkdir(path.dirname(args['markdown-out']), { recursive: true })
    await fs.writeFile(args['markdown-out'], markdown, 'utf8')
    console.log(
      `Generated PR artifact Markdown: ${args['markdown-out']} (${attachments.length} attachment(s))`,
    )
  }

  if (shouldUpdateIndex && sharedDir) {
    await updateVisualTestsIndex(sharedDir)
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main(process.argv)
}
