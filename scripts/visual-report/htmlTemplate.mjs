import { buildAssetMap } from './assets.mjs'

export function escapeHtml(value) {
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
