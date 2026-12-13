/// <reference types="vite/types/importMeta.d.ts" />

interface ImportMetaEnv {
  readonly VITE_CONFIGCAT_SDK_KEY?: string
  readonly VITE_FF_TELEMETRY_ENABLED?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
