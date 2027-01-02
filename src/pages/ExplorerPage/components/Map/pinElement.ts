import type { PhotoMetadata } from '@/types'

const buildPinBaseLabel = (photo: PhotoMetadata): string => {
  const place = photo.place?.trim()
  const comment = photo.comment?.trim()
  if (!place) return photo.filename
  return comment ? `${place}: ${comment}` : place
}

export const buildPinAriaLabel = (
  photo: PhotoMetadata,
  occurrence?: number,
  total?: number,
): string => {
  const base = buildPinBaseLabel(photo)
  const disambiguator =
    total !== undefined && total > 1 && occurrence !== undefined
      ? ` (${occurrence}/${total})`
      : ''
  return `Ver foto de ${base}${disambiguator}`
}

export const buildPinAriaLabels = (
  photos: PhotoMetadata[],
): Map<string, string> => {
  const groupedByBase = new Map<string, PhotoMetadata[]>()

  for (const photo of photos) {
    const base = buildPinBaseLabel(photo)
    const group = groupedByBase.get(base)
    if (group) {
      group.push(photo)
    } else {
      groupedByBase.set(base, [photo])
    }
  }

  const labels = new Map<string, string>()

  for (const group of groupedByBase.values()) {
    if (group.length === 1) {
      const onlyPhoto = group[0]
      if (onlyPhoto) {
        labels.set(onlyPhoto.id, buildPinAriaLabel(onlyPhoto))
      }
      continue
    }

    const sortedGroup = [...group].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    )
    sortedGroup.forEach((photo, index) => {
      labels.set(
        photo.id,
        buildPinAriaLabel(photo, index + 1, sortedGroup.length),
      )
    })
  }

  return labels
}

export const buildPinElement = (
  photo: PhotoMetadata,
  index: number,
  ariaLabel?: string,
): HTMLButtonElement => {
  const tiltClass = index % 2 === 0 ? 'pin-tilt-left' : 'pin-tilt-right'

  const wrapper = document.createElement('button')
  wrapper.type = 'button'
  wrapper.className = `pin-wrapper pin-polaroid ${tiltClass}`
  wrapper.id = `pin-${photo.id}`
  wrapper.setAttribute('aria-label', ariaLabel ?? buildPinAriaLabel(photo))

  const pushpin = document.createElement('span')
  pushpin.className = 'pin-pushpin'
  pushpin.setAttribute('aria-hidden', 'true')

  const frame = document.createElement('span')
  frame.className = 'pin-polaroid-frame'

  const img = document.createElement('img')
  img.src = photo.thumbnail
  img.className = 'pin-image'
  img.alt = photo.place || photo.filename
  img.decoding = 'async'
  img.width = 40
  img.height = 38

  frame.appendChild(img)
  wrapper.append(pushpin, frame)
  return wrapper
}
