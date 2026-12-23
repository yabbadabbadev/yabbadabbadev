import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import sharp from 'sharp'
import { afterEach, describe, expect, it } from 'vitest'

import {
  buildInlineAssetsMap,
  buildVisualReportHtml,
  buildVisualReportMarkdown,
  encodeImageAsDataUri,
  sanitizeArtifactName,
} from '../../../scripts/generate-visual-report.mjs'

const tempDirs = []

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true })
    }
  }
})

async function createSamplePng(filePath, color) {
  await sharp({
    create: {
      width: 32,
      height: 24,
      channels: 4,
      background: color,
    },
  })
    .png()
    .toFile(filePath)
}

describe('buildVisualReportHtml inline deduplication', () => {
  it('emits each base64 data URI only once and wires both slider and side-by-side imgs via data-qa-asset', () => {
    const beforeUri = 'data:image/webp;base64,QUFBQUFBQUE='
    const afterUri = 'data:image/webp;base64,QkJCQkJCQkI='
    const inlineAssets = new Map([
      ['./before.png', beforeUri],
      ['./after.png', afterUri],
    ])

    const html = buildVisualReportHtml(
      {
        title: 'Dedup QA',
        subtitle: 'Inline assets test',
        badges: ['0 errors'],
        comparisons: [
          {
            title: 'Desktop',
            description: 'Main map',
            layout: 'desktop',
            beforeSrc: './before.png',
            afterSrc: './after.png',
            beforeLabel: 'master',
            afterLabel: 'PR',
          },
        ],
      },
      { inlineAssets },
    )

    expect(html.split(beforeUri).length - 1).toBe(1)
    expect(html.split(afterUri).length - 1).toBe(1)
    expect(html.split('data-qa-asset="asset-0"').length - 1).toBe(2)
    expect(html.split('data-qa-asset="asset-1"').length - 1).toBe(2)
    expect(html).not.toContain('src="./before.png"')
    expect(html).not.toContain('src="./after.png"')
    expect(html).toContain('const QA_ASSETS =')
  })

  it('replaces video elements with a companion-artifact notice when omitVideos is true', () => {
    const html = buildVisualReportHtml(
      {
        title: 'Video QA',
        subtitle: 'With video notice',
        badges: [],
        videos: [
          {
            title: 'Flight video',
            description: 'Before vs after',
            beforeLabel: 'master',
            afterLabel: 'PR',
            beforeSrc: './before.webm',
            afterSrc: './after.webm',
          },
        ],
      },
      { omitVideos: true },
    )

    expect(html).not.toContain('<video')
    expect(html).toContain('artefacto Markdown compañero')
    expect(html).toContain('Flight video')
  })

  it('keeps relative src attributes unchanged when inlineAssets is omitted', () => {
    const html = buildVisualReportHtml({
      title: 'Local QA',
      subtitle: 'file:// mode',
      badges: [],
      comparisons: [
        {
          title: 'Mobile',
          description: 'iPhone',
          layout: 'mobile',
          beforeSrc: './before.png',
          afterSrc: './after.png',
          beforeLabel: 'master',
          afterLabel: 'PR',
        },
      ],
    })

    expect(html).toContain('src="./before.png"')
    expect(html).toContain('src="./after.png"')
    expect(html).not.toContain('data-qa-asset=')
    expect(html).not.toContain('const QA_ASSETS =')
  })
})

describe('encodeImageAsDataUri & buildInlineAssetsMap', () => {
  it('encodes PNG files as webp, webp-lossless, png, or jpeg data URIs', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vt-encode-test-'))
    tempDirs.push(dir)
    const pngPath = path.join(dir, 'sample.png')
    await createSamplePng(pngPath, { r: 185, g: 28, b: 28, alpha: 1 })

    const webp = await encodeImageAsDataUri(pngPath, {
      imageFormat: 'webp',
      quality: 90,
    })
    expect(webp.dataUri).toMatch(/^data:image\/webp;base64,/)

    const webpLossless = await encodeImageAsDataUri(pngPath, {
      imageFormat: 'webp-lossless',
    })
    expect(webpLossless.dataUri).toMatch(/^data:image\/webp;base64,/)

    const png = await encodeImageAsDataUri(pngPath, { imageFormat: 'png' })
    expect(png.dataUri).toMatch(/^data:image\/png;base64,/)

    const jpeg = await encodeImageAsDataUri(pngPath, {
      imageFormat: 'jpeg',
      quality: 85,
    })
    expect(jpeg.dataUri).toMatch(/^data:image\/jpeg;base64,/)
  })

  it('deduplicates repeated image paths when building the inline asset map', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vt-map-test-'))
    tempDirs.push(dir)
    await createSamplePng(path.join(dir, 'before.png'), {
      r: 30,
      g: 30,
      b: 30,
      alpha: 1,
    })
    await createSamplePng(path.join(dir, 'after.png'), {
      r: 200,
      g: 150,
      b: 80,
      alpha: 1,
    })

    const result = await buildInlineAssetsMap(
      {
        comparisons: [
          { beforeSrc: './before.png', afterSrc: './after.png' },
          { beforeSrc: './before.png', afterSrc: './after.png' },
        ],
      },
      dir,
      { imageFormat: 'webp', quality: 90 },
    )

    expect(result.count).toBe(2)
    expect(result.assets.size).toBe(2)
  })
})

describe('buildVisualReportMarkdown', () => {
  it('emits standalone video references and deduplicated attachment paths', () => {
    const { markdown, attachments } = buildVisualReportMarkdown(
      {
        title: 'Flight Mode QA',
        subtitle: 'Video comparison',
        badges: ['0 errors'],
        videos: [
          {
            title: 'Full flight',
            description: 'Extremadura to Switzerland',
            beforeLabel: 'master',
            afterLabel: 'PR',
            beforeSrc: './before.webm',
            afterSrc: './after.webm',
          },
        ],
        comparisons: [
          {
            title: 'Cruise',
            description: 'DC-3 plane',
            beforeLabel: 'master',
            afterLabel: 'PR',
            beforeSrc: './before.png',
            afterSrc: './after.png',
          },
        ],
      },
      { includeComparisons: false, includeVideos: true },
    )

    expect(markdown).toContain('![](./before.webm)')
    expect(markdown).toContain('![](./after.webm)')
    expect(markdown).not.toContain('./before.png')
    expect(attachments).toEqual(['./before.webm', './after.webm'])
  })
})

describe('sanitizeArtifactName', () => {
  it('removes parentheses and unsupported punctuation to satisfy GitHub API validation', () => {
    expect(sanitizeArtifactName('Visual QA (HTML)')).toBe('Visual QA HTML')
    expect(sanitizeArtifactName('  ---12345---  ')).toBe('Visual QA')
    expect(sanitizeArtifactName('Slice 2 - Mobile QA')).toBe(
      'Slice 2 - Mobile QA',
    )
  })
})
