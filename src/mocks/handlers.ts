import { http, HttpResponse } from 'msw'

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
      ],
    })
  }),
]
