import { describe, expect, test } from 'vitest'

import {
  parseOverridesFromJson,
  parseOverridesFromSearch,
  resolveLocalOverrides,
} from '../../featureFlags/localOverrides'

describe('localOverrides', () => {
  test('parses valid boolean flags from query string with ff_ prefix', () => {
    expect(parseOverridesFromSearch('?ff_flightModeEnabled=false')).toEqual({
      flightModeEnabled: false,
    })
    expect(parseOverridesFromSearch('?ff_flightModeEnabled=true')).toEqual({
      flightModeEnabled: true,
    })
  })

  test('ignores unknown keys and invalid boolean values in query string', () => {
    expect(
      parseOverridesFromSearch(
        '?ff_unknownFlag=true&ff_flightModeEnabled=maybe&other=1',
      ),
    ).toEqual({})
  })

  test('parses valid flags from JSON string and ignores invalid entries or malformed JSON', () => {
    expect(parseOverridesFromJson('{"flightModeEnabled": false}')).toEqual({
      flightModeEnabled: false,
    })
    expect(
      parseOverridesFromJson('{"flightModeEnabled": "nope", "extra": true}'),
    ).toEqual({})
    expect(parseOverridesFromJson('{not-valid-json')).toEqual({})
    expect(parseOverridesFromJson(null)).toEqual({})
  })

  test('gives query string precedence over stored JSON overrides', () => {
    expect(
      resolveLocalOverrides({
        search: '?ff_flightModeEnabled=false',
        storageJson: '{"flightModeEnabled": true}',
      }),
    ).toEqual({
      flightModeEnabled: false,
    })
  })

  test('falls back to stored JSON overrides when query string has no match', () => {
    expect(
      resolveLocalOverrides({
        search: '?foo=bar',
        storageJson: '{"flightModeEnabled": false}',
      }),
    ).toEqual({
      flightModeEnabled: false,
    })
  })
})
