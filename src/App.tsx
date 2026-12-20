import * as Sentry from '@sentry/react'
import {
  Component,
  lazy,
  Suspense,
  type ErrorInfo,
  type ReactElement,
  type ReactNode,
} from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'

const SentryRoutes = Sentry.withSentryReactRouterV7Routing(Routes)

import { VersionBadge } from './app/components/VersionBadge'
import { ExplorerPage } from './pages/ExplorerPage'
import { FeatureFlagsProvider } from './services/featureFlags'

const UploadPage = lazy(() =>
  import('./pages/UploadPage').then((module) => ({
    default: module.UploadPage,
  })),
)

interface LazyRouteErrorBoundaryProps {
  children: ReactNode
}

interface LazyRouteErrorBoundaryState {
  hasError: boolean
}

class LazyRouteErrorBoundary extends Component<
  LazyRouteErrorBoundaryProps,
  LazyRouteErrorBoundaryState
> {
  state: LazyRouteErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): LazyRouteErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    Sentry.captureException(error, {
      extra: { componentStack: errorInfo.componentStack },
    })
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main role="alert">
          <p>Could not load this page. Please reload and try again.</p>
          <button
            type="button"
            onClick={(): void => {
              window.location.reload()
            }}
          >
            Reload
          </button>
        </main>
      )
    }

    return this.props.children
  }
}

export interface AppProps {
  featureFlagsSdkKey?: string
  enableLocalFlagOverrides?: boolean
}

const App = ({
  featureFlagsSdkKey,
  enableLocalFlagOverrides,
}: AppProps): ReactElement => {
  return (
    <FeatureFlagsProvider
      sdkKey={featureFlagsSdkKey}
      enableLocalOverrides={enableLocalFlagOverrides}
    >
      <Router>
        <SentryRoutes>
          <Route path="/" element={<ExplorerPage />} />
          <Route
            path="/upload"
            element={
              <LazyRouteErrorBoundary>
                <Suspense fallback={null}>
                  <UploadPage />
                </Suspense>
              </LazyRouteErrorBoundary>
            }
          />
        </SentryRoutes>
        <VersionBadge />
      </Router>
    </FeatureFlagsProvider>
  )
}

export { App }
