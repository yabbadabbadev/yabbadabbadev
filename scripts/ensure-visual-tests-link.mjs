#!/usr/bin/env node
/**
 * Ensures `visual-tests` lives inside the canonical main repository root
 * (`git rev-parse --git-common-dir`/..) and is symlinked into every linked git worktree,
 * so visual QA reports stay inside the project, remain gitignored, and survive worktree deletion.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'

export function resolveMainRepoRoot(cwd = process.cwd()) {
  try {
    const commonDir = execFileSync('git', ['rev-parse', '--git-common-dir'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    if (commonDir) {
      return path.resolve(cwd, commonDir, '..')
    }
  } catch {
    // Fallback to cwd outside git repositories
  }
  return path.resolve(cwd)
}

async function migrateDirectoryContents(srcDir, destDir) {
  const entries = await fs.readdir(srcDir, { withFileTypes: true })
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name)
    const destPath = path.join(destDir, entry.name)
    try {
      await fs.lstat(destPath)
      // Destination already exists; preserve existing canonical version
    } catch {
      await fs.cp(srcPath, destPath, { recursive: true })
    }
  }
}

export async function ensureVisualTestsLink(cwd = process.cwd(), options = {}) {
  const resolvedCwd = path.resolve(cwd)
  const mainRepoRoot = path.resolve(
    options.mainRepoRoot ?? resolveMainRepoRoot(resolvedCwd),
  )
  const sharedDir = path.join(mainRepoRoot, 'visual-tests')

  await fs.mkdir(sharedDir, { recursive: true })

  if (resolvedCwd === mainRepoRoot) {
    return { sharedDir, localPath: sharedDir, linked: false }
  }

  const localPath = path.join(resolvedCwd, 'visual-tests')
  let stat = null
  try {
    stat = await fs.lstat(localPath)
  } catch {
    stat = null
  }

  if (stat?.isSymbolicLink()) {
    const existingTarget = await fs.readlink(localPath)
    if (path.resolve(resolvedCwd, existingTarget) === sharedDir) {
      return { sharedDir, localPath, linked: true }
    }
    await fs.unlink(localPath)
  } else if (stat?.isDirectory()) {
    await migrateDirectoryContents(localPath, sharedDir)
    await fs.rm(localPath, { recursive: true, force: true })
  } else if (stat) {
    await fs.unlink(localPath)
  }

  await fs.symlink(sharedDir, localPath, 'dir')
  return { sharedDir, localPath, linked: true }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await ensureVisualTestsLink(process.cwd())
  if (result.linked) {
    console.log(`Linked visual-tests -> ${result.sharedDir}`)
  } else {
    console.log(`Visual tests directory ready at ${result.sharedDir}`)
  }
}
