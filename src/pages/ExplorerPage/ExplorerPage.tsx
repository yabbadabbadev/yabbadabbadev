import type React from 'react'
import { ExplorerProvider } from './components/ExplorerProvider'
import { Map } from './components/Map'
import { Header } from './components/Header'
import { RouteControls } from './components/RouteControls'
import { Lightbox } from './components/Lightbox'
import './ExplorerPage.css'

export const ExplorerPage: React.FC = () => {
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
