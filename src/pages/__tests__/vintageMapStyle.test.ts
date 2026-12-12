import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { server } from '../../mocks/server'
import {
  OPENFREEMAP_BASE_STYLE_URL,
  applyVintageThemeToStyle,
  loadVintageMapStyle,
  type MapLibreStyleLike,
} from '../ExplorerPage/components/Map/vintageMapStyle'

const sampleRawStyle: MapLibreStyleLike = {
  version: 8,
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#f8f4f0' },
    },
    {
      id: 'water',
      type: 'fill',
      'source-layer': 'water',
      paint: { 'fill-color': '#a0c8f0' },
    },
    {
      id: 'waterway',
      type: 'line',
      'source-layer': 'waterway',
      paint: { 'line-color': '#a0c8f0' },
    },
    {
      id: 'landcover_grass',
      type: 'fill',
      'source-layer': 'landcover',
      paint: { 'fill-color': '#d8e8c8' },
    },
    {
      id: 'park',
      type: 'fill',
      'source-layer': 'park',
      paint: { 'fill-color': '#cde6b4' },
    },
    {
      id: 'boundary_country',
      type: 'line',
      'source-layer': 'boundary',
      paint: { 'line-color': '#999999', 'line-opacity': 1 },
    },
    {
      id: 'highway_major',
      type: 'line',
      'source-layer': 'transportation',
      paint: { 'line-color': '#ffffff' },
    },
    {
      id: 'place_city',
      type: 'symbol',
      'source-layer': 'place',
      paint: { 'text-color': '#333333' },
    },
  ],
}

describe('vintageMapStyle', () => {
  it('recolors map layers to antique parchment palette without mutating the input', () => {
    const originalSnapshot = structuredClone(sampleRawStyle)
    const themed = applyVintageThemeToStyle(sampleRawStyle)

    expect(sampleRawStyle).toEqual(originalSnapshot)
    expect(themed).not.toBe(sampleRawStyle)

    const byId = Object.fromEntries(
      themed.layers.map((layer) => [layer.id, layer]),
    )

    expect(byId.background.paint?.['background-color']).toBe('#e6cfa0')
    expect(byId.water.paint?.['fill-color']).toBe('#8db6b2')
    expect(byId.waterway.paint?.['line-color']).toBe('#7aa5a1')
    expect(byId.landcover_grass.paint?.['fill-color']).toBe('#dcc089')
    expect(byId.park.paint?.['fill-color']).toBe('#cfb076')
    expect(byId.boundary_country.paint?.['line-color']).toBe('#6e4b2a')
    expect(byId.boundary_country.paint?.['line-opacity']).toBe(0.72)
    expect(byId.highway_major.paint?.['line-color']).toBe('#b38e5d')
    expect(byId.place_city.paint?.['text-color']).toBe('#362211')
    expect(byId.place_city.paint?.['text-halo-color']).toBe(
      'rgba(244, 232, 204, 0.85)',
    )
    expect(byId.place_city.paint?.['text-halo-width']).toBe(1.2)
  })

  it('fetches OpenFreeMap positron style and returns the vintage-themed style object', async () => {
    server.use(
      http.get(OPENFREEMAP_BASE_STYLE_URL, () => {
        return HttpResponse.json(sampleRawStyle)
      }),
    )

    const result = await loadVintageMapStyle()

    expect(typeof result).toBe('object')
    if (typeof result !== 'string') {
      const bgLayer = result.layers.find((l) => l.id === 'background')
      expect(bgLayer?.paint?.['background-color']).toBe('#e6cfa0')
    }
  })

  it('falls back to OPENFREEMAP_BASE_STYLE_URL when fetch fails or returns an error status', async () => {
    server.use(
      http.get(OPENFREEMAP_BASE_STYLE_URL, () => {
        return new HttpResponse(null, { status: 503 })
      }),
    )

    const resultStatusError = await loadVintageMapStyle()
    expect(resultStatusError).toBe(OPENFREEMAP_BASE_STYLE_URL)

    server.use(
      http.get(OPENFREEMAP_BASE_STYLE_URL, () => {
        return HttpResponse.error()
      }),
    )

    const resultNetworkError = await loadVintageMapStyle()
    expect(resultNetworkError).toBe(OPENFREEMAP_BASE_STYLE_URL)
  })
})
