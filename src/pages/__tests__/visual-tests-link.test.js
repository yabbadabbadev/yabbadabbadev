import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it, afterEach } from 'vitest'

import { ensureVisualTestsLink } from '../../../scripts/ensure-visual-tests-link.mjs'
import {
  buildVisualReportHtml,
  updateVisualTestsIndex,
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

describe('ensureVisualTestsLink', () => {
  it('creates a symlink from a linked worktree to the main repo visual-tests dir and migrates existing local reports', async () => {
    const base = await fs.mkdtemp(path.join(os.tmpdir(), 'vt-link-test-'))
    tempDirs.push(base)

    const mainRepo = path.join(base, 'main-repo')
    const worktree = path.join(base, 'worktree-a')
    await fs.mkdir(mainRepo, { recursive: true })
    await fs.mkdir(path.join(worktree, 'visual-tests', '2026-12-12-demo'), {
      recursive: true,
    })
    await fs.writeFile(
      path.join(worktree, 'visual-tests', '2026-12-12-demo', 'index.html'),
      '<title>Demo Report</title>',
      'utf8',
    )

    const result = await ensureVisualTestsLink(worktree, {
      mainRepoRoot: mainRepo,
    })

    expect(result.linked).toBe(true)
    expect(result.sharedDir).toBe(path.join(mainRepo, 'visual-tests'))

    const stat = await fs.lstat(path.join(worktree, 'visual-tests'))
    expect(stat.isSymbolicLink()).toBe(true)

    const migrated = await fs.readFile(
      path.join(mainRepo, 'visual-tests', '2026-12-12-demo', 'index.html'),
      'utf8',
    )
    expect(migrated).toContain('Demo Report')
  })

  it('keeps real directory untouched when already in main repo', async () => {
    const base = await fs.mkdtemp(path.join(os.tmpdir(), 'vt-main-test-'))
    tempDirs.push(base)

    const result = await ensureVisualTestsLink(base, { mainRepoRoot: base })

    expect(result.linked).toBe(false)
    const stat = await fs.lstat(path.join(base, 'visual-tests'))
    expect(stat.isDirectory()).toBe(true)
    expect(stat.isSymbolicLink()).toBe(false)
  })
})

describe('updateVisualTestsIndex', () => {
  it('generates an index.html listing all report subdirectories newest first', async () => {
    const base = await fs.mkdtemp(path.join(os.tmpdir(), 'vt-index-test-'))
    tempDirs.push(base)

    await fs.mkdir(path.join(base, '2026-12-10-first'), { recursive: true })
    await fs.writeFile(
      path.join(base, '2026-12-10-first', 'index.html'),
      '<html><head><title>First QA</title></head></html>',
      'utf8',
    )
    await fs.mkdir(path.join(base, '2026-12-12-second'), { recursive: true })
    await fs.writeFile(
      path.join(base, '2026-12-12-second', 'index.html'),
      '<html><head><title>Second QA</title></head></html>',
      'utf8',
    )

    const indexPath = await updateVisualTestsIndex(base)
    const html = await fs.readFile(indexPath, 'utf8')

    expect(html).toContain('./2026-12-12-second/index.html')
    expect(html).toContain('Second QA')
    expect(html).toContain('./2026-12-10-first/index.html')
    expect(html).toContain('First QA')
    expect(html.indexOf('2026-12-12-second')).toBeLessThan(
      html.indexOf('2026-12-10-first'),
    )
  })
})

describe('buildVisualReportHtml', () => {
  it('places ANTES and DESPUÉS pills in a bar outside .slider-stage for desktop and mobile comparisons', () => {
    const html = buildVisualReportHtml({
      title: 'Visual QA Test',
      subtitle: 'Before vs After',
      badges: ['0 console errors'],
      comparisons: [
        {
          title: 'Desktop',
          description: 'Full viewport',
          layout: 'desktop',
          beforeSrc: 'before-desktop.png',
          afterSrc: 'after-desktop.png',
          beforeLabel: 'master (sin badge)',
          afterLabel: 'PR (v0.1.0)',
        },
        {
          title: 'Mobile',
          description: 'iPhone 390x844',
          layout: 'mobile',
          beforeSrc: 'before-mobile.png',
          afterSrc: 'after-mobile.png',
          beforeLabel: 'master',
          afterLabel: 'PR',
        },
      ],
    })

    const sliderStageMatches = [
      ...html.matchAll(/<div class="slider-stage"[\s\S]*?<\/div>\s*<\/div>/g),
    ]
    expect(sliderStageMatches).toHaveLength(2)

    const pillPositions = [
      ...html.matchAll(
        /<div class="slider-labels">([\s\S]*?)<\/div>\s*<div class="slider-stage"/g,
      ),
    ]
    expect(pillPositions).toHaveLength(2)
    expect(pillPositions[0][1]).toContain('ANTES · master (sin badge)')
    expect(pillPositions[0][1]).toContain('DESPUÉS · PR (v0.1.0)')
    expect(pillPositions[1][1]).toContain('ANTES · master')
    expect(pillPositions[1][1]).toContain('DESPUÉS · PR')

    const stageBlocks = html.split('<div class="slider-stage"').slice(1)
    for (const block of stageBlocks) {
      const stageContent = block.split('data-view-side=')[0]
      expect(stageContent).not.toContain('pill-left')
      expect(stageContent).not.toContain('pill-right')
    }

    const pillRuleMatch = html.match(/\.pill\s*\{([^}]*)\}/)
    expect(pillRuleMatch).not.toBeNull()
    expect(pillRuleMatch[1]).not.toMatch(/position\s*:\s*absolute/)
  })
})
