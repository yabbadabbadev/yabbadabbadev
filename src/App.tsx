import { lazy, Suspense } from 'react'
import type React from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'

import { FeatureFlagsProvider } from './featureFlags'
import { ExplorerPage } from './pages/ExplorerPage'

const UploadPage = lazy(() =>
  import('./pages/UploadPage').then((module) => ({
    default: module.UploadPage,
  })),
)

export interface AppProps {
  featureFlagsSdkKey?: string
  enableLocalFlagOverrides?: boolean
}

const App = ({
  featureFlagsSdkKey,
  enableLocalFlagOverrides,
}: AppProps): React.ReactElement => {
  return (
    <FeatureFlagsProvider
      sdkKey={featureFlagsSdkKey}
      enableLocalOverrides={enableLocalFlagOverrides}
    >
      <Router>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<ExplorerPage />} />
            <Route path="/upload" element={<UploadPage />} />
          </Routes>
        </Suspense>
      </Router>
    </FeatureFlagsProvider>
  )
}

export { App }
