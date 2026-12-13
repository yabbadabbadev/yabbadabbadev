export const DEFAULT_CONFIGCAT_CONFIG_ID =
  '08df193d-658c-4f1f-85fb-5fd99e02dd36'
export const CONFIGCAT_API_BASE_URL = 'https://api.configcat.com/v1'

export interface ConfigCatTag {
  tagId: number
  name: string
  color?: string | null
}

export interface ConfigCatSetting {
  settingId: number
  key: string
  name: string
  hint?: string | null
  tags: ConfigCatTag[]
}

export interface ConfigCatAdminClient {
  listSettings(): Promise<ConfigCatSetting[]>
  deleteSetting(settingId: number): Promise<void>
}

export interface CreateConfigCatAdminClientOptions {
  basicAuth?: string
  configId?: string
  baseUrl?: string
  fetchFn?: typeof fetch
}

/**
 * Accepts either raw `username:password` or a pre-encoded Base64 string.
 */
export function encodeBasicAuth(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.includes(':')) {
    return Buffer.from(trimmed, 'utf8').toString('base64')
  }
  return trimmed
}

export function createConfigCatAdminClient(
  options: CreateConfigCatAdminClientOptions = {},
): ConfigCatAdminClient | null {
  const rawAuth =
    options.basicAuth ?? process.env.CONFIGCAT_API_BASIC_AUTH ?? ''
  if (!rawAuth.trim()) return null

  const configId =
    options.configId ??
    process.env.CONFIGCAT_CONFIG_ID ??
    DEFAULT_CONFIGCAT_CONFIG_ID
  const baseUrl = (options.baseUrl ?? CONFIGCAT_API_BASE_URL).replace(
    /\/+$/,
    '',
  )
  const fetchFn = options.fetchFn ?? fetch
  const authHeader = `Basic ${encodeBasicAuth(rawAuth)}`

  return {
    async listSettings(): Promise<ConfigCatSetting[]> {
      const response = await fetchFn(
        `${baseUrl}/configs/${encodeURIComponent(configId)}/settings`,
        {
          method: 'GET',
          headers: {
            Authorization: authHeader,
            Accept: 'application/json',
          },
        },
      )

      if (!response.ok) {
        throw new Error(
          `ConfigCat listSettings failed with HTTP ${response.status}`,
        )
      }

      const data: unknown = await response.json()
      if (!Array.isArray(data)) {
        throw new Error('ConfigCat listSettings returned a non-array payload')
      }

      return data as ConfigCatSetting[]
    },

    async deleteSetting(settingId: number): Promise<void> {
      const response = await fetchFn(
        `${baseUrl}/settings/${encodeURIComponent(String(settingId))}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: authHeader,
          },
        },
      )

      if (!response.ok && response.status !== 404) {
        throw new Error(
          `ConfigCat deleteSetting(${settingId}) failed with HTTP ${response.status}`,
        )
      }
    },
  }
}
