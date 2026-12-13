/// <reference types="vite/types/importMeta.d.ts" />

interface ImportMetaEnv {
  readonly VITE_CONFIGCAT_SDK_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

