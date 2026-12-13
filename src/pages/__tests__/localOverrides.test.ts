import { describe, expect, test } from 'vitest'

import {
  parseOverridesFromJson,
  parseOverridesFromSearch,
  resolveLocalOverrides,
} from '../../featureFlags/localOverrides'

const TEST_DEFAULTS = {
  sampleFlag: true,
}

describe('localOverrides', () => {
  test('parses valid boolean flags from query string with ff_ prefix', () => {
    expect(
      parseOverridesFromSearch('?ff_sampleFlag=false', TEST_DEFAULTS),
    ).toEqual({
      sampleFlag: false,
    })
    expect(
      parseOverridesFromSearch('?ff_sampleFlag=true', TEST_DEFAULTS),
    ).toEqual({
      sampleFlag: true,
    })
  })

  test('ignores unknown keys and invalid boolean values in query string', () => {
    expect(
      parseOverridesFromSearch(
        '?ff_unknownFlag=true&ff_sampleFlag=maybe&other=1',
        TEST_DEFAULTS,
      ),
    ).toEqual({})
  })

  test('ignores all keys when using empty default flag registry', () => {
    expect(parseOverridesFromSearch('?ff_flightModeEnabled=false')).toEqual({})
    expect(parseOverridesFromJson('{"flightModeEnabled": false}')).toEqual({})
  })

  test('parses valid flags from JSON string and ignores invalid entries or malformed JSON', () => {
    expect(
      parseOverridesFromJson('{"sampleFlag": false}', TEST_DEFAULTS),
    ).toEqual({
      sampleFlag: false,
    })
    expect(
      parseOverridesFromJson(
        '{"sampleFlag": "nope", "extra": true}',
        TEST_DEFAULTS,
      ),
    ).toEqual({})
    expect(parseOverridesFromJson('{not-valid-json', TEST_DEFAULTS)).toEqual({})
    expect(parseOverridesFromJson(null, TEST_DEFAULTS)).toEqual({})
  })

  test('gives query string precedence over stored JSON overrides', () => {
    expect(
      resolveLocalOverrides({
        search: '?ff_sampleFlag=false',
        storageJson: '{"sampleFlag": true}',
        defaults: TEST_DEFAULTS,
      }),
    ).toEqual({
      sampleFlag: false,
    })
  })

  test('falls back to stored JSON overrides when query string has no match', () => {
    expect(
      resolveLocalOverrides({
        search: '?foo=bar',
        storageJson: '{"sampleFlag": false}',
        defaults: TEST_DEFAULTS,
      }),
    ).toEqual({
      sampleFlag: false,
    })
  })
})
