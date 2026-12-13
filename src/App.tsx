import type React from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'

import { FeatureFlagsProvider } from './featureFlags'
import { ExplorerPage } from './pages/ExplorerPage'
import { UploadPage } from './pages/UploadPage'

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
        <Routes>
          <Route path="/" element={<ExplorerPage />} />
          <Route path="/upload" element={<UploadPage />} />
        </Routes>
      </Router>
    </FeatureFlagsProvider>
  )
}

export { App }
