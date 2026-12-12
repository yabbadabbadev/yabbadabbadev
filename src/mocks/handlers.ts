import { http, HttpResponse } from 'msw'

import { emilyJohnson, johnMaverick, meryJaneSmith } from './responses'

export const handlers = [
  http.get('https://tiles.openfreemap.org/styles/positron', () => {
    return HttpResponse.json({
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
      ],
    })
  }),
  http.get('https://example.com/users/', () => {
    return HttpResponse.json({})
  }),
  http.get('https://example.com/users/:slug', ({ params }) => {
    if (params.slug === 'john-maverick') {
      return HttpResponse.json(johnMaverick)
    }

    if (params.slug === 'mery-jane-smith') {
      return HttpResponse.json(meryJaneSmith)
    }

    if (params.slug === 'emily-johnson') {
      return HttpResponse.json(emilyJohnson)
    }

    return new HttpResponse(null, { status: 404 })
  }),
]
