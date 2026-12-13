import { createContext, useContext } from 'react'

import type { ExplorerContextValue } from './types'

export const ExplorerContext = createContext<ExplorerContextValue | null>(null)

export const useExplorer = (): ExplorerContextValue => {
  const context = useContext(ExplorerContext)
  if (!context) {
    throw new Error('useExplorer must be used within an ExplorerProvider')
  }
  return context
}
