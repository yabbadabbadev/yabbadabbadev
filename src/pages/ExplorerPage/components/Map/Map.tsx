import L from 'leaflet'
import { setWorkerCount, setWorkerUrl } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, type ReactElement } from 'react'
import '@maplibre/maplibre-gl-leaflet'

import { useRouteAnimation } from '@/hooks/useRouteAnimation'
import rawMetadata from '@/photos-metadata.json'
import type { PhotoMetadata } from '@/types'
import {
  canFitBoundsInViewport,
  computeMinCoverZoom,
} from '@/utils/mapViewport'

import { useExplorer } from '../ExplorerProvider'
import { buildPinElement } from './pinElement'
import { mountResilientMapLibreLayer } from './resilientGlLayer'

import './Map.css'

// DEC-004: Explicit worker URL required for Vite 8 dev/prod bundling
setWorkerUrl(maplibreWorkerUrl)
// DEC-008: Limit MapLibre GL worker pool to 1 to avoid 3x worker downloads/heap on iOS Safari
setWorkerCount(1)

const photos: PhotoMetadata[] = rawMetadata as PhotoMetadata[]
const MAP_ATTRIBUTION =
  '&copy; <a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const MAX_MAP_ZOOM = 18
const INITIAL_BOUNDS_PADDING: [number, number] = [50, 50]
const INITIAL_BOUNDS_PADDING_TOTALS = {
  horizontal: INITIAL_BOUNDS_PADDING[0] * 2,
  vertical: INITIAL_BOUNDS_PADDING[1] * 2,
}

export const Map = (): ReactElement => {
  const { state, actions, meta } = useExplorer()
  useRouteAnimation(photos)

  // Setup Leaflet Map
  useEffect(() => {
    const mapInstanceRef = meta.mapInstance
    const pendingFitRef = meta.pendingFitRef
    if (!meta.mapRef.current || mapInstanceRef.current) return

    const container = meta.mapRef.current
    const initialMinZoom = computeMinCoverZoom(
      container.clientHeight || window.innerHeight,
    )
    const verticalWorldBounds = L.latLngBounds(
      L.latLng(-85, -Infinity),
      L.latLng(85, Infinity),
    )

    // DEC-007: Continuous fractional zoom (zoomSnap: 0) for smooth flight-mode altitude curve
    const map = L.map(container, {
      zoomControl: false,
      zoomSnap: 0,
      zoomDelta: 0.5,
      minZoom: initialMinZoom,
      maxZoom: MAX_MAP_ZOOM,
      maxBounds: verticalWorldBounds,
      maxBoundsViscosity: 1.0,
      worldCopyJump: true,
    }).setView([25, 10], initialMinZoom)
    mapInstanceRef.current = map

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        const nextHeight =
          entries[0]?.contentRect.height || container.clientHeight
        if (!nextHeight) return
        map.invalidateSize({
          animate: false,
          pan: !meta.pendingFitRef.current,
        })
        const nextMinZoom = computeMinCoverZoom(nextHeight)
        // Adjust zoom before setMinZoom so Leaflet does not queue an animated zoom.
        if (map.getZoom() < nextMinZoom) {
          map.setZoom(nextMinZoom, { animate: false })
        }
        map.setMinZoom(nextMinZoom)
        const pendingFit = meta.pendingFitRef.current
        if (pendingFit) {
          const size = map.getSize()
          if (
            canFitBoundsInViewport(size.x, size.y, pendingFit.paddingTotals)
          ) {
            meta.pendingFitRef.current = null
            map.fitBounds(pendingFit.bounds, pendingFit.options)
          }
        }
      })
      resizeObserver.observe(container)
    }

    L.control.zoom({ position: 'bottomright' }).addTo(map)

    // DEC-008: Cap WebGL pixelRatio at 2 on @3x iPhones to cut GPU memory ~55%
    const cleanupGlLayer = mountResilientMapLibreLayer(map, {
      attribution: MAP_ATTRIBUTION,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      updateInterval: 16,
    })

    const markerGroup = L.featureGroup()
    photos.forEach((photo, index) => {
      const markerIcon = L.divIcon({
        html: buildPinElement(photo, index),
        className: 'custom-photo-pin',
        iconSize: [48, 58],
        iconAnchor: [24, 8],
      })
      const marker = L.marker([photo.lat, photo.lon], { icon: markerIcon })
        .on('click', () => {
          actions.setSelectedPhoto(photo)
        })
        .addTo(map)
      meta.markersRef.current[photo.id] = marker
      markerGroup.addLayer(marker)
    })

    if (photos.length > 0) {
      const bounds = markerGroup.getBounds()
      meta.boundsRef.current = bounds
      const size = map.getSize()
      const options: L.FitBoundsOptions = {
        padding: INITIAL_BOUNDS_PADDING,
        animate: false,
      }
      // Leaflet yields zoom=Infinity -> NaN LatLng when viewport <= total padding.
      if (
        canFitBoundsInViewport(size.x, size.y, INITIAL_BOUNDS_PADDING_TOTALS)
      ) {
        meta.pendingFitRef.current = null
        map.fitBounds(bounds, options)
      } else {
        meta.pendingFitRef.current = {
          bounds,
          options,
          paddingTotals: INITIAL_BOUNDS_PADDING_TOTALS,
        }
      }
    }

    return () => {
      pendingFitRef.current = null
      cleanupGlLayer()
      resizeObserver?.disconnect()
      // DEC-007: Clear any active fractional-zoom animation state before map.remove()
      const mapWithZoomState = map as L.Map & { _animatingZoom?: boolean }
      mapWithZoomState._animatingZoom = false
      map.remove()
      mapInstanceRef.current = null
    }
  }, [actions, meta])

  // Center map on selected photo
  useEffect(() => {
    if (!state.selectedPhoto) return

    if (state.photoModalSource === 'manual' && meta.mapInstance.current) {
      meta.pendingFitRef.current = null
      meta.lastMapStateRef.current = {
        center: meta.mapInstance.current.getCenter(),
        zoom: meta.mapInstance.current.getZoom(),
      }
      meta.mapInstance.current.setView(
        [state.selectedPhoto.lat, state.selectedPhoto.lon],
        10,
        { animate: true },
      )
    }

    const dialog = meta.dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
    }
  }, [state.selectedPhoto, state.photoModalSource, meta])

  return (
    <div className="explorer-map-shell">
      <div
        ref={meta.mapRef}
        className="explorer-map-container"
        role="region"
        aria-label="Mapa de viajes"
      />
      <div className="map-parchment-overlay" aria-hidden="true" />
    </div>
  )
}
