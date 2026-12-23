#!/usr/bin/env node
/**
 * Publishes a Visual QA report to GitHub Pull Request Artifacts via `gh pr-artifact`.
 * - Interactive comparisons are published as a single deduplicated `embedded_html` artifact (WebP q90 by default).
 * - Videos (or optional Markdown copy) are published as a `generic` Markdown artifact with `--attach`.
 *
 * Usage:
 *   node scripts/publish-visual-artifact.mjs --pr <number|url> --config <report.json> \
 *     [--repo OWNER/REPO] [--out-dir <dir>] [--name-prefix "Visual QA"] \
 *     [--image-format webp|webp-lossless|png|jpeg] [--image-quality 90] \
 *     [--commit <full-oid>] [--with-markdown] [--dry-run]
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'

import {
  buildInlineAssetsMap,
  buildVisualReportHtml,
  buildVisualReportMarkdown,
  sanitizeArtifactName,
} from './generate-visual-report.mjs'

const HTML_SIZE_WARN_BYTES = 14 * 1024 * 1024
const IMAGE_MAX_BYTES = 10 * 1024 * 1024
const FREE_VIDEO_MAX_BYTES = 10 * 1024 * 1024

function parseArgs(argv) {
  const args = {}
  const booleanFlags = new Set(['dry-run', 'with-markdown'])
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

function isUrl(value) {
  return /^https?:\/\//i.test(value)
}

function buildPublishArgs({
  pr,
  repo,
  name,
  type,
  bodyFile,
  commit,
  attachments = [],
}) {
  const cmdArgs = ['pr-artifact', 'publish', String(pr)]
  if (repo && !isUrl(pr)) {
    cmdArgs.push('-R', repo)
  }
  cmdArgs.push('--name', name)
  if (type) {
    cmdArgs.push('--type', type)
  }
  if (commit) {
    cmdArgs.push('--commit', commit)
  }
  cmdArgs.push('--body-file', bodyFile)
  for (const attachment of attachments) {
    cmdArgs.push('--attach', attachment)
  }
  return cmdArgs
}

function validateAttachmentSizes(attachments) {
  const warnings = []
  for (const item of attachments) {
    const ext = path.extname(item.resolved).toLowerCase()
    const isVideo = ext === '.mp4' || ext === '.mov' || ext === '.webm'
    if (isVideo && item.bytes > FREE_VIDEO_MAX_BYTES) {
      warnings.push(
        `Warning: video ${item.src} is ${(item.bytes / 1024 / 1024).toFixed(1)} MiB (exceeds 10 MiB GitHub Free org limit).`,
      )
    } else if (!isVideo && item.bytes > IMAGE_MAX_BYTES) {
      warnings.push(
        `Warning: image ${item.src} is ${(item.bytes / 1024 / 1024).toFixed(1)} MiB (exceeds 10 MiB GitHub limit).`,
      )
    }
  }
  return warnings
}

async function resolveAttachments(sources, baseDir) {
  const items = []
  for (const src of sources) {
    const resolved = path.resolve(baseDir, src)
    const stat = await fs.stat(resolved)
    items.push({ src, resolved, bytes: stat.size })
  }
  return items
}

async function main() {
  const args = parseArgs(process.argv)
  if (!args.pr || !args.config) {
    console.error(
      'Usage: node scripts/publish-visual-artifact.mjs --pr <number|url> --config <report.json> [--repo OWNER/REPO] [--out-dir <dir>] [--name-prefix "Visual QA"] [--image-format webp] [--image-quality 90] [--commit <full-oid>] [--with-markdown] [--dry-run]',
    )
    process.exit(1)
  }

  const configPath = path.resolve(args.config)
  const configDir = path.dirname(configPath)
  const outDir = args['out-dir'] ? path.resolve(args['out-dir']) : configDir
  const imageFormat = args['image-format'] || 'webp'
  const imageQuality = args['image-quality']
    ? Number.parseInt(args['image-quality'], 10)
    : 90
  const namePrefix = sanitizeArtifactName(args['name-prefix'] || 'Visual QA')
  const dryRun = Boolean(args['dry-run'])

  const config = JSON.parse(await fs.readFile(configPath, 'utf8'))
  const hasVideos = (config.videos || []).length > 0
  const shouldPublishMarkdown = Boolean(args['with-markdown']) || hasVideos

  await fs.mkdir(outDir, { recursive: true })

  const inlineResult = await buildInlineAssetsMap(config, configDir, {
    imageFormat,
    quality: imageQuality,
    fallbackDir: outDir,
  })
  const html = buildVisualReportHtml(config, {
    inlineAssets: inlineResult.assets,
    omitVideos: hasVideos,
  })
  const htmlPath = path.join(outDir, 'artifact.html')
  await fs.writeFile(htmlPath, html, 'utf8')
  const htmlBytes = Buffer.byteLength(html, 'utf8')

  console.log(
    `Prepared ${htmlPath}: ${inlineResult.count} unique images, ${(inlineResult.originalBytes / 1024).toFixed(0)} KB raw -> ${(inlineResult.encodedBytes / 1024).toFixed(0)} KB ${imageFormat}, ${(htmlBytes / 1024).toFixed(0)} KB HTML`,
  )
  if (htmlBytes > HTML_SIZE_WARN_BYTES) {
    console.warn(
      `Warning: ${htmlPath} is ${(htmlBytes / 1024 / 1024).toFixed(1)} MiB (close to the ~16 MiB PR Artifact limit). Consider lower --image-quality or Markdown mode.`,
    )
  }

  const jobs = [
    {
      label: sanitizeArtifactName(`${namePrefix} HTML`),
      args: buildPublishArgs({
        pr: args.pr,
        repo: args.repo,
        name: sanitizeArtifactName(`${namePrefix} HTML`),
        type: 'embedded_html',
        bodyFile: htmlPath,
        commit: args.commit,
      }),
      cwd: outDir,
    },
  ]

  if (shouldPublishMarkdown) {
    const includeComparisons = Boolean(args['with-markdown']) || !hasVideos
    const { markdown, attachments } = buildVisualReportMarkdown(config, {
      includeComparisons,
      includeVideos: true,
    })
    const mdPath = path.join(outDir, 'artifact.md')
    await fs.writeFile(mdPath, markdown, 'utf8')
    const resolvedAttachments = await resolveAttachments(attachments, configDir)
    for (const warning of validateAttachmentSizes(resolvedAttachments)) {
      console.warn(warning)
    }
    const mdName = sanitizeArtifactName(
      hasVideos && !includeComparisons
        ? `${namePrefix} Videos`
        : `${namePrefix} Markdown`,
    )
    jobs.push({
      label: mdName,
      args: buildPublishArgs({
        pr: args.pr,
        repo: args.repo,
        name: mdName,
        type: 'generic',
        bodyFile: mdPath,
        commit: args.commit,
        attachments,
      }),
      cwd: configDir,
    })
    console.log(`Prepared ${mdPath}: ${attachments.length} attachment(s)`)
  }

  for (const job of jobs) {
    if (dryRun) {
      console.log(`[dry-run] (cwd=${job.cwd}) gh ${job.args.join(' ')}`)
      continue
    }
    console.log(`Publishing "${job.label}"...`)
    execFileSync('gh', job.args, { cwd: job.cwd, stdio: 'inherit' })
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main()
}
