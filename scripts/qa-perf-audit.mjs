#!/usr/bin/env node
/**
 * Reusable local QA performance + screenshot audit against a built `dist/` folder.
 * Serves files with gzip compression and production-equivalent Cache-Control headers,
 * capturing Desktop (1440x900) and iPhone (390x844 @3x, Slow 4G + 4x CPU) metrics.
 *
 * Usage:
 *   node scripts/qa-perf-audit.mjs [--dist dist] [--out visual-tests/<folder>] [--prefix after]
 */
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'

import { chromium } from 'playwright'

import { ensureVisualTestsLink } from './ensure-visual-tests-link.mjs'

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json',
}

function parseArgs(argv) {
  const args = { dist: 'dist', out: '', prefix: 'capture' }
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i]
    if (key.startsWith('--') && argv[i + 1]) {
      args[key.slice(2)] = argv[i + 1]
      i += 1
    }
  }
  return args
}

function startStaticServer(rootDir) {
  const resolvedRoot = path.resolve(rootDir)
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let decodedPath = '/'
      try {
        decodedPath = decodeURIComponent((req.url || '/').split('?')[0])
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Bad request')
        return
      }
      const relativePath = decodedPath.replace(/^\/+/, '')
      let filePath = path.resolve(resolvedRoot, relativePath || 'index.html')
      if (
        filePath !== resolvedRoot &&
        !filePath.startsWith(`${resolvedRoot}${path.sep}`)
      ) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Forbidden')
        return
      }
      const isStaticAsset =
        decodedPath.startsWith('/assets/') || decodedPath.startsWith('/images/')

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        if (isStaticAsset) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('Not found')
          return
        }
        filePath = path.join(resolvedRoot, 'index.html')
      }

      const ext = path.extname(filePath)
      let cacheControl = 'public, max-age=0, must-revalidate'
      if (decodedPath.startsWith('/assets/')) {
        cacheControl = 'public, max-age=31536000, immutable'
      } else if (decodedPath.startsWith('/images/')) {
        cacheControl = 'public, max-age=3600, stale-while-revalidate=86400'
      }

      const raw = fs.readFileSync(filePath)
      const compressible = /\.(html|js|mjs|css|svg|json)$/.test(ext)
      const acceptGzip = String(req.headers['accept-encoding'] || '').includes(
        'gzip',
      )

      if (compressible && acceptGzip) {
        const gz = zlib.gzipSync(raw)
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Content-Encoding': 'gzip',
          'Content-Length': String(gz.length),
          'Cache-Control': cacheControl,
        })
        res.end(gz)
        return
      }

      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Content-Length': String(raw.length),
        'Cache-Control': cacheControl,
      })
      res.end(raw)
    })

    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      resolve({ server, port: typeof address === 'object' ? address.port : 0 })
    })
  })
}

async function auditViewport(browser, url, options) {
  const context = await browser.newContext({
    viewport: options.viewport,
    deviceScaleFactor: options.dpr,
    isMobile: options.isMobile,
    hasTouch: options.isMobile,
    userAgent: options.isMobile
      ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
      : undefined,
  })
  const page = await context.newPage()

  if (options.throttle) {
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
      latency: 150,
    })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  }

  const requests = []
  const consoleErrors = []
  const pageErrors = []
  const t0 = Date.now()

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('requestfinished', async (req) => {
    const endMs = Date.now() - t0
    let status = 0
    let sizeBytes = 0
    try {
      const res = await req.response()
      status = res ? res.status() : 0
      const sizes = await req.sizes()
      if (sizes.responseBodySize > 0) {
        sizeBytes = sizes.responseBodySize
      } else if (res) {
        const contentLength = Number(res.headers()['content-length'] || 0)
        sizeBytes = Number.isFinite(contentLength) ? contentLength : 0
      }
    } catch {
      // Ignore size lookup errors for aborted or closed requests
    }
    requests.push({
      url: req.url(),
      status,
      endMs,
      sizeBytes,
    })
  })

  await page.addInitScript(() => {
    window.__qaPerf = { paints: [], lcp: [], longTasks: [] }
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__qaPerf.paints.push({
            name: entry.name,
            startTime: Math.round(entry.startTime),
          })
        }
      }).observe({ type: 'paint', buffered: true })
    } catch {
      // Unsupported observer
    }
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__qaPerf.lcp.push({ startTime: Math.round(entry.startTime) })
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true })
    } catch {
      // Unsupported observer
    }
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__qaPerf.longTasks.push({
            duration: Math.round(entry.duration),
          })
        }
      }).observe({ type: 'longtask', buffered: true })
    } catch {
      // Unsupported observer
    }
  })

  await page.goto(url, { waitUntil: 'load', timeout: 60000 })
  await page.waitForSelector('.maplibregl-canvas', { timeout: 25000 })
  await page.waitForTimeout(options.throttle ? 7000 : 2500)

  if (options.screenshotPath) {
    await page.screenshot({ path: options.screenshotPath })
  }

  const domMetrics = await page.evaluate(() => {
    const canvas = document.querySelector('.maplibregl-canvas')
    return {
      perf: window.__qaPerf,
      canvas: canvas
        ? {
            width: canvas.width,
            height: canvas.height,
            clientWidth: canvas.clientWidth,
            clientHeight: canvas.clientHeight,
          }
        : null,
      pins: document.querySelectorAll('.pin-polaroid').length,
    }
  })

  await context.close()

  const workerReqs = requests.filter((r) =>
    r.url.includes('maplibre-gl-worker'),
  )
  const tileReqs = requests.filter(
    (r) => r.url.includes('.pbf') && r.url.includes('/planet/'),
  )
  const fcp =
    domMetrics.perf.paints.find((p) => p.name === 'first-contentful-paint')
      ?.startTime ?? null
  const lcp = domMetrics.perf.lcp.at(-1)?.startTime ?? fcp
  const tbt = domMetrics.perf.longTasks.reduce(
    (sum, t) => sum + Math.max(0, t.duration - 50),
    0,
  )

  return {
    totalRequests: requests.length,
    totalKB: Math.round(
      requests.reduce((sum, r) => sum + r.sizeBytes, 0) / 1024,
    ),
    workerRequests: workerReqs.length,
    workerKB: Math.round(
      workerReqs.reduce((sum, r) => sum + r.sizeBytes, 0) / 1024,
    ),
    firstTileMs:
      tileReqs.length > 0 ? Math.min(...tileReqs.map((r) => r.endMs)) : null,
    fcpMs: fcp,
    lcpMs: lcp,
    tbtMs: tbt,
    canvas: domMetrics.canvas,
    pins: domMetrics.pins,
    consoleErrors,
    pageErrors,
  }
}

async function main() {
  const args = parseArgs(process.argv)
  const distDir = path.resolve(process.cwd(), args.dist)
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.error(`Built dist directory not found: ${distDir}`)
    process.exit(1)
  }

  const outDir = args.out ? path.resolve(process.cwd(), args.out) : ''
  if (outDir) {
    const visualTestsRoot = path.resolve(process.cwd(), 'visual-tests')
    if (
      outDir === visualTestsRoot ||
      outDir.startsWith(`${visualTestsRoot}${path.sep}`)
    ) {
      ensureVisualTestsLink(process.cwd())
    }
    fs.mkdirSync(outDir, { recursive: true })
  }

  const { server, port } = await startStaticServer(distDir)
  const browser = await chromium.launch({ headless: true })
  const url = `http://127.0.0.1:${port}/`

  try {
    const desktop = await auditViewport(browser, url, {
      viewport: { width: 1440, height: 900 },
      dpr: 1,
      isMobile: false,
      throttle: false,
      screenshotPath: outDir
        ? path.join(outDir, `desktop-${args.prefix}.png`)
        : null,
    })
    const mobile = await auditViewport(browser, url, {
      viewport: { width: 390, height: 844 },
      dpr: 3,
      isMobile: true,
      throttle: true,
      screenshotPath: outDir
        ? path.join(outDir, `mobile-${args.prefix}.png`)
        : null,
    })
    console.log(JSON.stringify({ desktop, mobile }, null, 2))
  } finally {
    await browser.close()
    server.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
