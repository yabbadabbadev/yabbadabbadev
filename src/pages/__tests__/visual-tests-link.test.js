import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it, afterEach } from 'vitest'

import { ensureVisualTestsLink } from '../../../scripts/ensure-visual-tests-link.mjs'
import { updateVisualTestsIndex } from '../../../scripts/generate-visual-report.mjs'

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
