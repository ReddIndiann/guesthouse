import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, getDocs, limit, query } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import type { PublicPropertyListing } from '../../types/tenant'

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function ExploreStaysSection() {
  const [listings, setListings] = useState<PublicPropertyListing[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string>('all')
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [locating, setLocating] = useState(false)

  useEffect(() => {
    getDocs(query(collection(db, 'publicProperties'), limit(24)))
      .then((snap) => {
        setListings(
          snap.docs.map((d) => ({
            propertyId: d.id,
            ...(d.data() as Omit<PublicPropertyListing, 'propertyId'>),
          })),
        )
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const handleNearMe = () => {
    if (!navigator.geolocation) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setLocating(false)
      },
      () => setLocating(false),
      { timeout: 8000 },
    )
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const items = listings
      .filter((p) => (category === 'all' ? true : p.propertyType === category))
      .filter((p) => {
        if (!q) return true
        return (
          p.name?.toLowerCase().includes(q) ||
          p.region?.toLowerCase().includes(q) ||
          p.address?.toLowerCase().includes(q)
        )
      })
      .map((p) => ({
        ...p,
        distanceKm:
          userCoords && p.latitude != null && p.longitude != null
            ? haversineKm(userCoords.lat, userCoords.lng, p.latitude, p.longitude)
            : null,
      }))

    if (userCoords) {
      items.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999))
    }
    return items.slice(0, 6)
  }, [listings, category, search, userCoords])

  return (
    <section id="explore" className="bg-[#FAF8F5] py-16 sm:py-24 px-4 border-t border-stone-200">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center mb-10">
          <span className="text-xs font-semibold uppercase tracking-widest text-[#3d6b4f]">
            Explore Stays
          </span>
          <h2
            className="mt-2 text-2xl sm:text-4xl font-medium tracking-tight text-[#1A1814]"
            style={{ fontFamily: "'Fraunces', serif" }}
          >
            Find a verified stay near you
          </h2>
          <p className="mt-2 text-sm text-[#6b6358]">
            Browse hotels, guesthouses, and short-stay apartments powered by Haven Canyon.
          </p>
        </div>

        {/* Search & Filters */}
        <div className="mb-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-1 gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, city, or region…"
              className="w-full rounded-xl border border-[#ebe6de] bg-white px-4 py-2.5 text-sm text-[#1A1814] outline-none focus:border-[#3d6b4f]"
            />
            <button
              type="button"
              onClick={handleNearMe}
              disabled={locating}
              className={`shrink-0 rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${
                userCoords
                  ? 'border-[#3d6b4f] bg-[#3d6b4f] text-white'
                  : 'border-[#ebe6de] bg-white text-[#1A1814] hover:border-[#3d6b4f]'
              }`}
            >
              {locating ? 'Locating…' : userCoords ? 'Sorted by Distance' : 'Near Me'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'hotel', label: 'Hotels' },
                { id: 'guesthouse', label: 'Guest Houses' },
                { id: 'airbnb', label: 'Apartments' },
                { id: 'resort', label: 'Resorts' },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  category === c.id
                    ? 'bg-[#1A1814] text-white'
                    : 'bg-white border border-[#ebe6de] text-[#6b6358] hover:text-[#1A1814]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        {loading ? (
          <p className="py-10 text-center text-sm text-[#8a8478]">Loading properties…</p>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#8a8478]">
            No matching properties found.
          </p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((prop) => (
              <Link
                key={prop.propertyId}
                to={`/stay/${prop.propertyId}`}
                className="group overflow-hidden rounded-2xl border border-[#ebe6de] bg-white transition hover:border-[#3d6b4f]/50 hover:shadow-md"
              >
                <div className="h-44 overflow-hidden bg-stone-100">
                  {prop.imageUrl ? (
                    <img
                      src={prop.imageUrl}
                      alt={prop.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#0B191C] text-2xl font-semibold text-white">
                      {prop.name?.charAt(0) || 'H'}
                    </div>
                  )}
                </div>
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-[#1A1814] line-clamp-1">{prop.name}</h3>
                    {prop.distanceKm != null && (
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        {prop.distanceKm < 1
                          ? `${Math.round(prop.distanceKm * 1000)}m`
                          : `${prop.distanceKm.toFixed(1)} km`}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#6b6358] line-clamp-1">
                    {[prop.address, prop.region].filter(Boolean).join(', ') || 'View property details'}
                  </p>
                  <p className="mt-3 text-xs font-medium text-[#3d6b4f]">View availability &amp; book</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
