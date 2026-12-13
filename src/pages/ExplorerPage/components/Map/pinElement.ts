import type { PhotoMetadata } from '../../../../types'

export const buildPinElement = (
  photo: PhotoMetadata,
  index: number,
): HTMLDivElement => {
  const tiltClass = index % 2 === 0 ? 'pin-tilt-left' : 'pin-tilt-right'

  const wrapper = document.createElement('div')
  wrapper.className = `pin-wrapper pin-polaroid ${tiltClass}`
  wrapper.id = `pin-${photo.id}`

  const pushpin = document.createElement('span')
  pushpin.className = 'pin-pushpin'
  pushpin.setAttribute('aria-hidden', 'true')

  const frame = document.createElement('div')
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
