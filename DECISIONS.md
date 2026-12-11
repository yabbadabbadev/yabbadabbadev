# Registro de Decisiones de Arquitectura (Decision Guards)

Este documento registra decisiones de diseño deliberadas en este repositorio que pueden parecer subóptimas o erróneas a primera vista, pero que tienen una justificación técnica o de negocio importante.

**Regla para Agentes de IA:**
- Si encuentras un comentario con el prefijo `// DEC-XXX` en el código, DEBES buscar su entrada correspondiente en este archivo y respetar la lógica descrita antes de sugerir o realizar cualquier modificación.

---

## DEC-001
- **Ubicación**: `src/pages/ExplorerPage/components/Map/Map.tsx`
- **Tema**: Tiles vectoriales oscuros de OpenFreeMap sin API key mediante `@maplibre/maplibre-gl-leaflet`.
- **Justificación**: Sustituye a los tiles de CARTO, que ahora requieren API key. OpenFreeMap ofrece estilo oscuro gratuito y sin credenciales, manteniendo Leaflet como capa de marcadores e interacción.

## DEC-002
- **Ubicación**: `scripts/process-images.js`, `src/photos-metadata.json`, `.gitignore`
- **Tema**: Extracción de metadatos EXIF y redimensionado de imágenes en tiempo de build.
- **Justificación**: Procesar `src/originals/` en build (`node scripts/process-images.js`) genera `src/photos-metadata.json` y los derivados en `public/images/` (ignorados en Git), evitando subir binarios redimensionados al repositorio y eliminando parseo EXIF en el cliente.

## DEC-003
- **Ubicación**: `src/App.tsx`, `src/pages/ExplorerPage/components/Header/Header.tsx`
- **Tema**: Ruta `/upload` preservada en el router sin enlace visible en `Header`.
- **Justificación**: La herramienta EXIF de `/upload` sigue accesible por URL directa para uso del autor, pero se oculta de la navegación principal en `Header` para mantener limpia la interfaz pública del mapa.
