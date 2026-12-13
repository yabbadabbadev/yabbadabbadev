import L from 'leaflet'
import { setWorkerCount, setWorkerUrl } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, type FC } from 'react'
import '@maplibre/maplibre-gl-leaflet'

import { useRouteAnimation } from '../../../../hooks/useRouteAnimation'
import rawMetadata from '../../../../photos-metadata.json'
import type { PhotoMetadata } from '../../../../types'
import { computeMinCoverZoom } from '../../../../utils/mapViewport'
import { useExplorer } from '../ExplorerProvider'
import { mountResilientMapLibreLayer } from './resilientGlLayer'

import './Map.css'

// DEC-004: Explicit worker URL required for Vite 8 dev/prod bundling
setWorkerUrl(maplibreWorkerUrl)
// DEC-008: Limit MapLibre GL worker pool to 1 to avoid 3x worker downloads/heap on iOS Safari
setWorkerCount(1)

const photos: PhotoMetadata[] = rawMetadata as PhotoMetadata[]
const MAP_ATTRIBUTION =
  '&copy; <a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

const buildPinHtml = (photo: PhotoMetadata, index: number): string => {
  const tiltClass = index % 2 === 0 ? 'pin-tilt-left' : 'pin-tilt-right'
  return `
    <div class="pin-wrapper pin-polaroid ${tiltClass}" id="pin-${photo.id}">
      <span class="pin-pushpin" aria-hidden="true"></span>
      <div class="pin-polaroid-frame">
        <img src="${photo.thumbnail}" class="pin-image" alt="Thumbnail" decoding="async" width="40" height="38" />
      </div>
    </div>
  `
}

export const Map: FC = () => {
  const { state, actions, meta } = useExplorer()
  useRouteAnimation(photos)

  // Setup Leaflet Map
  useEffect(() => {
    if (!meta.mapRef.current || meta.mapInstance.current) return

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
      maxBounds: verticalWorldBounds,
      maxBoundsViscosity: 1.0,
      worldCopyJump: true,
    }).setView([25, 10], initialMinZoom)
    meta.mapInstance.current = map

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        const nextHeight =
          entries[0]?.contentRect.height || container.clientHeight
        if (!nextHeight) return
        map.invalidateSize({ animate: false })
        const nextMinZoom = computeMinCoverZoom(nextHeight)
        map.setMinZoom(nextMinZoom)
        if (map.getZoom() < nextMinZoom) {
          map.setZoom(nextMinZoom, { animate: false })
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
        html: buildPinHtml(photo, index),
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
      map.fitBounds(bounds, { padding: [50, 50], animate: false })
    }

    return () => {
      cleanupGlLayer()
      resizeObserver?.disconnect()
      // DEC-007: Clear any active fractional-zoom animation state before map.remove()
      const mapWithZoomState = map as L.Map & { _animatingZoom?: boolean }
      mapWithZoomState._animatingZoom = false
      map.remove()
      meta.mapInstance.current = null
    }
  }, [actions, meta])

  // Center map on selected photo
  useEffect(() => {
    if (!state.selectedPhoto || !meta.mapInstance.current) return
    meta.lastMapStateRef.current = {
      center: meta.mapInstance.current.getCenter(),
      zoom: meta.mapInstance.current.getZoom(),
    }
    meta.mapInstance.current.setView(
      [state.selectedPhoto.lat, state.selectedPhoto.lon],
      10,
      { animate: true },
    )
    meta.dialogRef.current?.showModal()
  }, [state.selectedPhoto, meta])

  return (
    <div className="explorer-map-shell">
      <div ref={meta.mapRef} className="explorer-map-container" />
      <div className="map-parchment-overlay" aria-hidden="true" />
    </div>
  )
}
