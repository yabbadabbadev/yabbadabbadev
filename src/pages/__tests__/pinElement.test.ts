import { describe, expect, it } from 'vitest'

import {
  buildPinAriaLabel,
  buildPinAriaLabels,
} from '@/pages/ExplorerPage/components/Map/pinElement'
import rawMetadata from '@/photos-metadata.json'
import type { PhotoMetadata } from '@/types'

const createPhoto = (overrides: Partial<PhotoMetadata>): PhotoMetadata => ({
  id: 'photo-1',
  filename: 'photo-1.jpeg',
  lat: 0,
  lon: 0,
  date: '2026-01-01',
  year: 2026,
  month: 1,
  thumbnail: '/images/thumbnails/photo-1.jpeg',
  display: '/images/display/photo-1.jpeg',
  ...overrides,
})

describe('buildPinAriaLabel', () => {
  it('formats place and comment with action prefix', () => {
    const photo = createPhoto({ place: 'China', comment: 'Muralla china' })
    expect(buildPinAriaLabel(photo)).toBe('Ver foto de China: Muralla china')
  })

  it('omits comment separator when comment is absent or blank', () => {
    expect(buildPinAriaLabel(createPhoto({ place: 'Oporto' }))).toBe(
      'Ver foto de Oporto',
    )
    expect(
      buildPinAriaLabel(createPhoto({ place: 'Oporto', comment: '   ' })),
    ).toBe('Ver foto de Oporto')
  })

  it('falls back to filename when place is missing or blank', () => {
    expect(
      buildPinAriaLabel(
        createPhoto({ filename: 'IMG_0001.jpeg', place: undefined }),
      ),
    ).toBe('Ver foto de IMG_0001.jpeg')
    expect(
      buildPinAriaLabel(
        createPhoto({
          filename: 'IMG_0002.jpeg',
          place: '  ',
          comment: 'Notas',
        }),
      ),
    ).toBe('Ver foto de IMG_0002.jpeg')
  })

  it('appends occurrence counter when total is greater than 1', () => {
    const photo = createPhoto({ place: 'Sri Lanka', comment: "Lion's Rock" })
    expect(buildPinAriaLabel(photo, 1, 2)).toBe(
      "Ver foto de Sri Lanka: Lion's Rock (1/2)",
    )
    expect(buildPinAriaLabel(photo, 2, 2)).toBe(
      "Ver foto de Sri Lanka: Lion's Rock (2/2)",
    )
    expect(buildPinAriaLabel(photo, 1, 1)).toBe(
      "Ver foto de Sri Lanka: Lion's Rock",
    )
  })
})

describe('buildPinAriaLabels', () => {
  it('produces 17 unique non-empty labels for src/photos-metadata.json', () => {
    const photos = rawMetadata as PhotoMetadata[]
    expect(photos).toHaveLength(17)

    const labels = buildPinAriaLabels(photos)
    expect(labels.size).toBe(17)

    const values = [...labels.values()]
    expect(values.every((label) => label.trim().length > 0)).toBe(true)
    expect(new Set(values).size).toBe(17)

    expect(labels.get('IMG_3772')).toBe(
      "Ver foto de Sri Lanka: Lion's Rock (1/2)",
    )
    expect(labels.get('IMG_3789')).toBe(
      "Ver foto de Sri Lanka: Lion's Rock (2/2)",
    )
    expect(labels.get('IMG_0919')).toBe('Ver foto de China: Muralla china')
  })

  it('disambiguates duplicate base labels deterministically regardless of input order', () => {
    const first = createPhoto({
      id: 'IMG_3772',
      place: 'Sri Lanka',
      comment: "Lion's Rock",
    })
    const second = createPhoto({
      id: 'IMG_3789',
      place: 'Sri Lanka',
      comment: "Lion's Rock",
    })
    const unique = createPhoto({
      id: 'IMG_0919',
      place: 'China',
      comment: 'Muralla china',
    })

    const forward = buildPinAriaLabels([first, second, unique])
    const reversed = buildPinAriaLabels([unique, second, first])

    expect(reversed.get('IMG_3772')).toBe(forward.get('IMG_3772'))
    expect(reversed.get('IMG_3789')).toBe(forward.get('IMG_3789'))
    expect(reversed.get('IMG_0919')).toBe('Ver foto de China: Muralla china')
  })
})
