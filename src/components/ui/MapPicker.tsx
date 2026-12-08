import { useEffect, useRef, useState } from 'react'

interface MapPickerProps {
  latitude?: number
  longitude?: number
  onChange: (lat: number, lng: number) => void
}

declare global {
  interface Window {
    L?: any
  }
}

function loadLeaflet(): Promise<any> {
  if (window.L) return Promise.resolve(window.L)
  return new Promise((resolve, reject) => {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link')
      link.id = 'leaflet-css'
      link.rel = 'stylesheet'
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
      document.head.appendChild(link)
    }
    const existing = document.getElementById('leaflet-js') as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve(window.L))
      return
    }
    const script = document.createElement('script')
    script.id = 'leaflet-js'
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
    script.async = true
    script.onload = () => resolve(window.L)
    script.onerror = () => reject(new Error('Failed to load map library'))
    document.head.appendChild(script)
  })
}

export function MapPicker({ latitude, longitude, onChange }: MapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<any>(null)
  const markerRef = useRef<any>(null)
  const [error, setError] = useState<string | null>(null)

  const defaultLat = latitude ?? 5.6037
  const defaultLng = longitude ?? -0.187

  useEffect(() => {
    let cancelled = false
    loadLeaflet()
      .then((L) => {
        if (cancelled || !containerRef.current || mapRef.current) return
        const map = L.map(containerRef.current).setView([defaultLat, defaultLng], 13)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap',
        }).addTo(map)

        const marker = L.marker([defaultLat, defaultLng], { draggable: true }).addTo(map)
        marker.on('dragend', () => {
          const pos = marker.getLatLng()
          onChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)))
        })

        map.on('click', (e: any) => {
          const { lat, lng } = e.latlng
          marker.setLatLng([lat, lng])
          onChange(Number(lat.toFixed(6)), Number(lng.toFixed(6)))
        })

        mapRef.current = map
        markerRef.current = marker
      })
      .catch(() => {
        if (!cancelled) setError('Unable to load map. You can still enter coordinates or use GPS.')
      })

    return () => {
      cancelled = true
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
        markerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (mapRef.current && markerRef.current && latitude != null && longitude != null) {
      markerRef.current.setLatLng([latitude, longitude])
      mapRef.current.setView([latitude, longitude])
    }
  }, [latitude, longitude])

  if (error) {
    return <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{error}</p>
  }

  return (
    <div className="space-y-1.5">
      <div
        ref={containerRef}
        className="h-52 w-full rounded-xl border border-[var(--color-line)] overflow-hidden z-0"
      />
      <p className="text-[11px] text-[var(--color-muted)]">
        Click anywhere on the map or drag the pin to set your property location.
      </p>
    </div>
  )
}
