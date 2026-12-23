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

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function renderImgTag({ src, alt, className, draggable, assetKeyMap }) {
  const classAttr = className ? ` class="${escapeHtml(className)}"` : ''
  const draggableAttr = draggable === false ? ' draggable="false"' : ''
  const key = assetKeyMap?.get(src)
  if (key) {
    return `<img${classAttr} data-qa-asset="${escapeHtml(key)}" alt="${escapeHtml(alt)}"${draggableAttr} />`
  }
  return `<img${classAttr} src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${draggableAttr} />`
}

function renderComparisonSection(section, index, assetKeyMap) {
  const isMobile = section.layout === 'mobile'
  const id = `cmp-${index}`
  return `
      <section class="qa-section" data-section="${id}">
        <div class="section-head">
          <div>
            <h2>${escapeHtml(section.title)}</h2>
            <p class="section-desc">${escapeHtml(section.description)}</p>
          </div>
          <div class="mode-switch" role="group" aria-label="Modo de visualización">
            <button type="button" class="mode-btn active" data-target="${id}" data-mode="slider" aria-pressed="true">Deslizador</button>
            <button type="button" class="mode-btn" data-target="${id}" data-mode="side" aria-pressed="false">Lado a lado</button>
          </div>
        </div>

        <div class="view-slider ${isMobile ? 'is-mobile' : ''}" data-view-slider="${id}">
          <div class="slider-labels">
            <span class="pill pill-left">ANTES · ${escapeHtml(section.beforeLabel)}</span>
            <span class="pill pill-right">DESPUÉS · ${escapeHtml(section.afterLabel)}</span>
          </div>
          <div class="slider-stage" data-slider-stage>
            ${renderImgTag({
              src: section.afterSrc,
              alt: section.afterLabel,
              className: 'slider-img slider-after',
              draggable: false,
              assetKeyMap,
            })}
            <div class="slider-before-clip" data-slider-clip>
              ${renderImgTag({
                src: section.beforeSrc,
                alt: section.beforeLabel,
                className: 'slider-img slider-before',
                draggable: false,
                assetKeyMap,
              })}
            </div>
            <div class="slider-divider" data-slider-divider aria-hidden="true">
              <div class="slider-knob">⇄</div>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value="50"
              class="slider-range"
              aria-label="Comparar antes y después: ${escapeHtml(section.title)}"
              data-slider-range
            />
          </div>
        </div>

        <div class="view-side ${isMobile ? 'mobile-grid' : 'grid-2'} hidden" data-view-side="${id}">
          <div class="card">
            <div class="card-label"><span>ANTES</span><strong>${escapeHtml(section.beforeLabel)}</strong></div>
            ${renderImgTag({
              src: section.beforeSrc,
              alt: section.beforeLabel,
              assetKeyMap,
            })}
          </div>
          <div class="card">
            <div class="card-label"><span>DESPUÉS</span><strong>${escapeHtml(section.afterLabel)}</strong></div>
            ${renderImgTag({
              src: section.afterSrc,
              alt: section.afterLabel,
              assetKeyMap,
            })}
          </div>
        </div>
      </section>`
}

function renderVideoSection(video, index, { omitVideos = false } = {}) {
  const id = `vid-${index}`
  if (omitVideos) {
    return `
      <section class="qa-section">
        <div class="section-head">
          <div>
            <h2>${escapeHtml(video.title)}</h2>
            <p class="section-desc">${escapeHtml(video.description)}</p>
          </div>
        </div>
        <div class="video-notice">
          <strong>Vídeo disponible en el artefacto Markdown compañero.</strong>
          Los vídeos no se incrustan en Base64 dentro del informe HTML para respetar el límite de tamaño de GitHub PR Artifacts.
        </div>
      </section>`
  }
  return `
      <section class="qa-section">
        <div class="section-head">
          <div>
            <h2>${escapeHtml(video.title)}</h2>
            <p class="section-desc">${escapeHtml(video.description)}</p>
          </div>
          <div class="video-controls">
            <button type="button" class="action-btn" data-sync-play="${id}">Reproducir sincronizados</button>
            <button type="button" class="action-btn secondary" data-sync-restart="${id}">Reiniciar</button>
          </div>
        </div>
        <div class="grid-2">
          <div class="card">
            <div class="card-label"><span>ANTES</span><strong>${escapeHtml(video.beforeLabel)}</strong></div>
            <video data-video-before="${id}" src="${escapeHtml(video.beforeSrc)}" controls muted loop playsinline></video>
          </div>
          <div class="card">
            <div class="card-label"><span>DESPUÉS</span><strong>${escapeHtml(video.afterLabel)}</strong></div>
            <video data-video-after="${id}" src="${escapeHtml(video.afterSrc)}" controls muted loop playsinline></video>
          </div>
        </div>
      </section>`
}

function buildAssetMap(config, inlineAssets) {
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

export function buildVisualReportHtml(config, options = {}) {
  const { inlineAssets = null, omitVideos = false } = options
  const { assetKeyMap, serializedAssets } = buildAssetMap(config, inlineAssets)

  const badgesHtml = (config.badges || [])
    .map(
      (badge) =>
        `<span class="badge"><span class="dot"></span>${escapeHtml(badge)}</span>`,
    )
    .join('\n          ')

  const comparisonsHtml = (config.comparisons || [])
    .map((section, idx) => renderComparisonSection(section, idx, assetKeyMap))
    .join('\n')

  const videosHtml = (config.videos || [])
    .map((video, idx) => renderVideoSection(video, idx, { omitVideos }))
    .join('\n')

  const assetHydrationScript = serializedAssets
    ? `const QA_ASSETS = ${JSON.stringify(serializedAssets).replaceAll('<', '\\u003c')}
      document.querySelectorAll('[data-qa-asset]').forEach((img) => {
        const key = img.getAttribute('data-qa-asset')
        const uri = key && Object.prototype.hasOwnProperty.call(QA_ASSETS, key) ? QA_ASSETS[key] : null
        if (uri) img.setAttribute('src', uri)
      })

      `
    : ''

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(config.title)}</title>
    <style>
      :root {
        --bg: #171411;
        --surface: #221d18;
        --surface-alt: #2d261f;
        --border: rgba(230, 207, 160, 0.2);
        --text: #f5ebd6;
        --muted: #c2b296;
        --accent: #b91c1c;
        --accent-hover: #991b1b;
        --ok: #4ade80;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        background: var(--bg);
        color: var(--text);
        line-height: 1.5;
        padding: 32px 24px 64px;
      }
      .container {
        max-width: 1360px;
        margin: 0 auto;
      }
      header {
        border-bottom: 1px solid var(--border);
        padding-bottom: 20px;
        margin-bottom: 32px;
      }
      .header-top {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
      }
      h1 {
        margin: 0 0 8px;
        font-size: 28px;
        letter-spacing: -0.02em;
      }
      .subtitle {
        margin: 0;
        color: var(--muted);
        font-size: 15px;
      }
      .badges {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 16px;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 999px;
        background: var(--surface);
        border: 1px solid var(--border);
        font-size: 13px;
        color: var(--text);
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--ok);
      }
      .qa-section {
        margin-bottom: 48px;
      }
      .section-head {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-end;
        gap: 12px;
        margin-bottom: 16px;
      }
      h2 {
        margin: 0 0 4px;
        font-size: 20px;
      }
      .section-desc {
        margin: 0;
        color: var(--muted);
        font-size: 14px;
      }
      .mode-switch,
      .video-controls {
        display: inline-flex;
        gap: 6px;
        background: var(--surface);
        border: 1px solid var(--border);
        padding: 4px;
        border-radius: 10px;
      }
      .mode-btn,
      .action-btn {
        border: none;
        border-radius: 7px;
        padding: 7px 13px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        color: var(--text);
        background: transparent;
        transition: background-color 0.15s ease;
      }
      .mode-btn:hover {
        background: var(--surface-alt);
      }
      .mode-btn.active,
      .action-btn {
        background: var(--accent);
        color: #ffffff;
      }
      .action-btn:hover {
        background: var(--accent-hover);
      }
      .action-btn.secondary {
        background: var(--surface-alt);
        color: var(--text);
      }
      .hidden {
        display: none !important;
      }
      .view-slider {
        width: 100%;
      }
      .view-slider.is-mobile {
        max-width: 420px;
        margin: 0 auto;
      }
      .slider-stage {
        position: relative;
        width: 100%;
        overflow: hidden;
        border-radius: 12px;
        border: 1px solid var(--border);
        background: #0c0b0a;
        user-select: none;
        --pos: 50%;
      }
      .slider-img {
        display: block;
        width: 100%;
        height: auto;
      }
      .slider-before-clip {
        position: absolute;
        inset: 0;
        clip-path: inset(0 calc(100% - var(--pos)) 0 0);
      }
      .slider-divider {
        position: absolute;
        top: 0;
        bottom: 0;
        left: var(--pos);
        width: 2px;
        background: #ffffff;
        box-shadow: 0 0 10px rgba(0, 0, 0, 0.75);
        transform: translateX(-1px);
        pointer-events: none;
      }
      .slider-knob {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: var(--accent);
        color: #ffffff;
        border: 2px solid #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        font-weight: 700;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
      }
      .slider-range {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        opacity: 0;
        cursor: ew-resize;
      }
      .slider-labels {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 8px 12px;
        margin-block-end: 8px;
      }
      .pill {
        display: inline-flex;
        align-items: center;
        min-inline-size: 0;
        max-inline-size: 100%;
        padding: 4px 10px;
        border-radius: 999px;
        background: var(--surface);
        color: var(--text);
        border: 1px solid var(--border);
        font-size: 12px;
        font-weight: 600;
        overflow-wrap: anywhere;
      }
      .pill-right {
        margin-inline-start: auto;
      }
      .grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 20px;
      }
      .mobile-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 390px));
        justify-content: center;
        gap: 28px;
      }
      .card {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        overflow: hidden;
      }
      .card-label {
        padding: 10px 14px;
        font-size: 13px;
        font-weight: 600;
        color: var(--muted);
        border-bottom: 1px solid var(--border);
        display: flex;
        justify-content: space-between;
      }
      .card-label strong {
        color: var(--text);
      }
      .card img,
      .card video {
        display: block;
        width: 100%;
        height: auto;
        background: #0c0b0a;
      }
      .video-notice {
        padding: 16px 18px;
        border-radius: 12px;
        background: var(--surface);
        border: 1px solid var(--border);
        color: var(--muted);
        font-size: 14px;
      }
      .video-notice strong {
        color: var(--text);
        margin-right: 6px;
      }
      @media (max-width: 900px) {
        .grid-2,
        .mobile-grid {
          grid-template-columns: 1fr;
        }
      }
    </style>
  </head>
  <body>
    <div class="container">
      <header>
        <div class="header-top">
          <div>
            <h1>${escapeHtml(config.title)}</h1>
            <p class="subtitle">${escapeHtml(config.subtitle)}</p>
          </div>
          <div class="mode-switch" role="group" aria-label="Modo global">
            <button type="button" class="mode-btn active" data-global-mode="slider" aria-pressed="true">Todo en Deslizador</button>
            <button type="button" class="mode-btn" data-global-mode="side" aria-pressed="false">Todo Lado a lado</button>
          </div>
        </div>
        <div class="badges">
          ${badgesHtml}
        </div>
      </header>

      ${comparisonsHtml}
      ${videosHtml}
    </div>

    <script>
      ${assetHydrationScript}function setSectionMode(targetId, mode) {
        const sliderEl = document.querySelector('[data-view-slider="' + targetId + '"]')
        const sideEl = document.querySelector('[data-view-side="' + targetId + '"]')
        if (!sliderEl || !sideEl) return
        const isSlider = mode === 'slider'
        sliderEl.classList.toggle('hidden', !isSlider)
        sideEl.classList.toggle('hidden', isSlider)
        document.querySelectorAll('[data-target="' + targetId + '"]').forEach((btn) => {
          const active = btn.getAttribute('data-mode') === mode
          btn.classList.toggle('active', active)
          btn.setAttribute('aria-pressed', String(active))
        })
      }

      document.querySelectorAll('[data-target]').forEach((btn) => {
        btn.addEventListener('click', () => {
          setSectionMode(btn.getAttribute('data-target'), btn.getAttribute('data-mode'))
        })
      })

      document.querySelectorAll('[data-global-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-global-mode')
          document.querySelectorAll('[data-global-mode]').forEach((b) => {
            const active = b.getAttribute('data-global-mode') === mode
            b.classList.toggle('active', active)
            b.setAttribute('aria-pressed', String(active))
          })
          document.querySelectorAll('[data-section]').forEach((sec) => {
            setSectionMode(sec.getAttribute('data-section'), mode)
          })
        })
      })

      document.querySelectorAll('[data-slider-stage]').forEach((stage) => {
        const range = stage.querySelector('[data-slider-range]')
        if (!range) return
        const update = () => {
          stage.style.setProperty('--pos', range.value + '%')
        }
        range.addEventListener('input', update)
        update()
      })

      document.querySelectorAll('[data-sync-play]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-sync-play')
          const b = document.querySelector('[data-video-before="' + id + '"]')
          const a = document.querySelector('[data-video-after="' + id + '"]')
          if (b) b.play()
          if (a) a.play()
        })
      })

      document.querySelectorAll('[data-sync-restart]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-sync-restart')
          const b = document.querySelector('[data-video-before="' + id + '"]')
          const a = document.querySelector('[data-video-after="' + id + '"]')
          if (b) { b.currentTime = 0; b.play() }
          if (a) { a.currentTime = 0; a.play() }
        })
      })
    </script>
  </body>
</html>
`
}

export async function updateVisualTestsIndex(visualTestsDir) {
  await fs.mkdir(visualTestsDir, { recursive: true })
  const entries = await fs.readdir(visualTestsDir, { withFileTypes: true })
  const reports = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const reportHtmlPath = path.join(visualTestsDir, entry.name, 'index.html')
    try {
      const content = await fs.readFile(reportHtmlPath, 'utf8')
      const titleMatch = content.match(/<title>([^<]+)<\/title>/i)
      reports.push({
        slug: entry.name,
        title: titleMatch ? titleMatch[1].trim() : entry.name,
      })
    } catch {
      // Skip non-report directories
    }
  }

  reports.sort((a, b) => b.slug.localeCompare(a.slug))

  const itemsHtml = reports
    .map(
      (r) => `        <li>
          <a href="./${escapeHtml(r.slug)}/index.html">${escapeHtml(r.title)}</a>
          <div class="meta">${escapeHtml(r.slug)}</div>
        </li>`,
    )
    .join('\n')

  const indexHtml = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Histórico de Informes Visual QA — Jump Around</title>
    <style>
      :root {
        --bg: #171411;
        --surface: #221d18;
        --border: rgba(230, 207, 160, 0.2);
        --text: #f5ebd6;
        --muted: #c2b296;
        --link: #fbbf24;
      }
      body {
        margin: 0;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        background: var(--bg);
        color: var(--text);
        padding: 40px 24px;
        line-height: 1.5;
      }
      .container {
        max-width: 820px;
        margin: 0 auto;
      }
      h1 {
        margin: 0 0 8px;
        font-size: 26px;
      }
      p {
        margin: 0 0 28px;
        color: var(--muted);
      }
      ul {
        list-style: none;
        padding: 0;
        margin: 0;
        display: grid;
        gap: 14px;
      }
      li {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 18px 20px;
      }
      a {
        color: var(--link);
        font-size: 17px;
        font-weight: 600;
        text-decoration: none;
      }
      a:hover {
        text-decoration: underline;
      }
      .meta {
        margin-top: 6px;
        font-size: 13px;
        color: var(--muted);
      }
    </style>
  </head>
  <body>
    <div class="container">
      <h1>Histórico de Informes Visual QA — Jump Around</h1>
      <p>Informes HTML persistentes en el proyecto (compartidos entre worktrees vía symlink y compatibles con <code>file://</code>).</p>
      <ul>
${itemsHtml}
      </ul>
    </div>
  </body>
</html>
`

  const indexPath = path.join(visualTestsDir, 'index.html')
  await fs.writeFile(indexPath, indexHtml, 'utf8')
  return indexPath
}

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

export function buildVisualReportMarkdown(
  config,
  { includeComparisons = false, includeVideos = true } = {},
) {
  const lines = [`# ${config.title}`, '']
  if (config.subtitle) {
    lines.push(config.subtitle, '')
  }
  if ((config.badges || []).length > 0) {
    lines.push(config.badges.map((badge) => `- ${badge}`).join('\n'), '')
  }

  const attachmentSet = new Set()

  if (includeVideos && (config.videos || []).length > 0) {
    for (const video of config.videos) {
      lines.push(`## ${video.title}`, '')
      if (video.description) {
        lines.push(video.description, '')
      }
      if (video.beforeSrc) {
        lines.push(`### ANTES — ${video.beforeLabel}`, '')
        lines.push(`![](${video.beforeSrc})`, '')
        attachmentSet.add(video.beforeSrc)
      }
      if (video.afterSrc) {
        lines.push(`### DESPUÉS — ${video.afterLabel}`, '')
        lines.push(`![](${video.afterSrc})`, '')
        attachmentSet.add(video.afterSrc)
      }
    }
  }

  if (includeComparisons && (config.comparisons || []).length > 0) {
    for (const section of config.comparisons) {
      lines.push(`## ${section.title}`, '')
      if (section.description) {
        lines.push(section.description, '')
      }
      if (section.beforeSrc) {
        lines.push(
          `### ANTES — ${section.beforeLabel}`,
          '',
          `![${section.beforeLabel}](${section.beforeSrc})`,
          '',
        )
        attachmentSet.add(section.beforeSrc)
      }
      if (section.afterSrc) {
        lines.push(
          `### DESPUÉS — ${section.afterLabel}`,
          '',
          `![${section.afterLabel}](${section.afterSrc})`,
          '',
        )
        attachmentSet.add(section.afterSrc)
      }
    }
  }

  return {
    markdown: `${lines.join('\n').trim()}\n`,
    attachments: [...attachmentSet],
  }
}

export function sanitizeArtifactName(name) {
  const cleaned = String(name)
    .replace(/[^\p{L}\p{N}\p{M} ._-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[ ._-]+|[ ._-]+$/g, '')
  if (!cleaned || /^\d+$/.test(cleaned)) {
    return 'Visual QA'
  }
  return cleaned
}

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

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseCliArgs(process.argv)
  if (!args.config || !args.out) {
    console.error(
      'Usage: node scripts/generate-visual-report.mjs --config <report.json> --out <index.html> [--inline] [--artifact-out <artifact.html>] [--markdown-out <artifact.md>] [--markdown-include-images] [--image-format webp|webp-lossless|png|jpeg] [--image-quality 90] [--no-index]',
    )
    process.exit(1)
  }

  const imageFormat = args['image-format'] || 'webp'
  const imageQuality = args['image-quality']
    ? Number.parseInt(args['image-quality'], 10)
    : 90
  const isInlineOut =
    Boolean(args.inline) || hasBooleanFlag(process.argv, 'inline')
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
    const inlineResult = await buildInlineAssetsMap(config, configDir, {
      imageFormat,
      quality: imageQuality,
      fallbackDir: outDir,
    })
    const html = buildVisualReportHtml(config, {
      inlineAssets: inlineResult.assets,
      omitVideos: Boolean((config.videos || []).length > 0),
    })
    await fs.mkdir(path.dirname(args.out), { recursive: true })
    await fs.writeFile(args.out, html, 'utf8')
    console.log(
      `Generated inline visual QA report: ${args.out} (${inlineResult.count} unique images, ${(inlineResult.originalBytes / 1024).toFixed(0)} KB raw -> ${(inlineResult.encodedBytes / 1024).toFixed(0)} KB ${imageFormat}, ${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(0)} KB HTML)`,
    )
  } else {
    const html = buildVisualReportHtml(config)
    await fs.mkdir(path.dirname(args.out), { recursive: true })
    await fs.writeFile(args.out, html, 'utf8')
    console.log(`Generated visual QA report: ${args.out}`)
  }

  if (args['artifact-out']) {
    const inlineResult = await buildInlineAssetsMap(config, configDir, {
      imageFormat,
      quality: imageQuality,
      fallbackDir: outDir,
    })
    const artifactHtml = buildVisualReportHtml(config, {
      inlineAssets: inlineResult.assets,
      omitVideos: Boolean((config.videos || []).length > 0),
    })
    await fs.mkdir(path.dirname(args['artifact-out']), { recursive: true })
    await fs.writeFile(args['artifact-out'], artifactHtml, 'utf8')
    console.log(
      `Generated PR artifact HTML: ${args['artifact-out']} (${inlineResult.count} unique images, ${(inlineResult.originalBytes / 1024).toFixed(0)} KB raw -> ${(inlineResult.encodedBytes / 1024).toFixed(0)} KB ${imageFormat}, ${(Buffer.byteLength(artifactHtml, 'utf8') / 1024).toFixed(0)} KB HTML)`,
    )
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
