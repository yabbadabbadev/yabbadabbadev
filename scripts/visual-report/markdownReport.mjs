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
