import type React from 'react'

import { ExplorerProvider } from './components/ExplorerProvider'
import { Header } from './components/Header'
import { Lightbox } from './components/Lightbox'
import { Map } from './components/Map'
import { RouteControls } from './components/RouteControls'

import './ExplorerPage.css'

export const ExplorerPage = (): React.ReactElement => {
  return (
    <ExplorerProvider>
      <div className="explorer-page-layout">
        <Map />
        <Header />
        <RouteControls />
        <Lightbox />
      </div>
    </ExplorerProvider>
  )
}
