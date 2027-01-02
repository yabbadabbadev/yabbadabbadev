import * as Sentry from '@sentry/react'
import { useEffect } from 'react'
import {
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from 'react-router-dom'

const LOCAL_TRACE_SAMPLE_RATE = 1
const PROD_TRACE_SAMPLE_RATE = 0.1

const dsn = import.meta.env.VITE_SENTRY_DSN

if (typeof dsn === 'string' && dsn.trim().length > 0) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    integrations: [
      Sentry.reactRouterV7BrowserTracingIntegration({
        useEffect,
        useLocation,
        useNavigationType,
        createRoutesFromChildren,
        matchRoutes,
      }),
      Sentry.replayIntegration(),
    ],
    tracesSampleRate: import.meta.env.DEV
      ? LOCAL_TRACE_SAMPLE_RATE
      : PROD_TRACE_SAMPLE_RATE,
    tracePropagationTargets: [/^\//],
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
  })
}
