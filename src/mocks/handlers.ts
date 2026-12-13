import { http, HttpResponse } from 'msw'

import { CONFIGCAT_CDN_URL_PATTERN, createConfigCatPayload } from './configcat'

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
  http.get(CONFIGCAT_CDN_URL_PATTERN, () => {
    return HttpResponse.json(createConfigCatPayload())
  }),
]
