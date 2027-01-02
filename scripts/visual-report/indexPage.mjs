import fs from 'node:fs/promises'
import path from 'node:path'

import { escapeHtml } from './htmlTemplate.mjs'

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
    } catch {}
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
