import type React from 'react'
import { useEffect } from 'react'

import { FEATURE_FLAGS, useFeatureFlag } from '../../featureFlags'
import { ExplorerProvider, useExplorer } from './components/ExplorerProvider'
import { Header } from './components/Header'
import { Lightbox } from './components/Lightbox'
import { Map } from './components/Map'
import { RouteControls } from './components/RouteControls'

import './ExplorerPage.css'

const ExplorerContent: React.FC = () => {
  // DEC-006: fail-open default true for flightModeEnabled; cleanly closes flight mode if disabled live.
  const isFlightModeEnabled = useFeatureFlag(FEATURE_FLAGS.FLIGHT_MODE_ENABLED)
  const { state, actions } = useExplorer()

  useEffect(() => {
    if (!isFlightModeEnabled && state.flightModeOpen) {
      actions.closeFlightMode()
    }
  }, [isFlightModeEnabled, state.flightModeOpen, actions])

  return (
    <div className="explorer-page-layout">
      <Map />
      <Header />
      {isFlightModeEnabled && <RouteControls />}
      <Lightbox />
    </div>
  )
}

export const ExplorerPage: React.FC = () => {
  return (
    <ExplorerProvider>
      <ExplorerContent />
    </ExplorerProvider>
  )
}
