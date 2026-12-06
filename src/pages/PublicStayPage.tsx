import { useEffect, useState, type FormEvent } from 'react'
import { useParams, Link } from 'react-router-dom'
import { createBookingRequestRecord } from '../lib/firestore'
import { loadPublicPropertyListing } from '../lib/publicListings'
import type { PublicPropertyListing } from '../types/tenant'
import { addDaysISO, todayISO } from '../utils/dates'
import { formatMoney } from '../utils/currency'
import { formatBranchLocation } from '../utils/location'
import { getHourlyTiers } from '../utils/pricing'

export function PublicStayPage() {
  const { identifier } = useParams<{ identifier: string }>()
  const [listing, setListing] = useState<PublicPropertyListing | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Direct booking request modal state
  const [requestOpen, setRequestOpen] = useState(false)
  const [reqCategory, setReqCategory] = useState('')
  const [reqUnitId, setReqUnitId] = useState('')
  const [reqCheckIn, setReqCheckIn] = useState(todayISO())
  const [reqCheckOut, setReqCheckOut] = useState(addDaysISO(todayISO(), 1))
  const [reqGuests, setReqGuests] = useState(1)
  const [reqName, setReqName] = useState('')
  const [reqPhone, setReqPhone] = useState('')
  const [reqEmail, setReqEmail] = useState('')
  const [reqNotes, setReqNotes] = useState('')
  const [reqSubmitting, setReqSubmitting] = useState(false)
  const [reqError, setReqError] = useState<string | null>(null)
  const [reqSuccess, setReqSuccess] = useState(false)

  useEffect(() => {
    if (!identifier) {
      setError('Invalid property link')
      setLoading(false)
      return
    }

    let cancelled = false

    async function loadData() {
      try {
        const data = await loadPublicPropertyListing(identifier!)
        if (cancelled) return
        if (!data) {
          setError('Property not found')
          return
        }
        setListing(data)
      } catch (err) {
        console.error(err)
        if (!cancelled) setError('Failed to load property details')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadData()
    return () => {
      cancelled = true
    }
  }, [identifier])

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#FAF8F5]">
        <div className="text-center space-y-2">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-800 border-t-transparent mx-auto" />
          <p className="text-xs text-stone-500 font-medium tracking-wide">Loading property details…</p>
        </div>
      </div>
    )
  }

  if (error || !listing) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#FAF8F5] p-6 text-center">
        <h1 className="text-xl font-bold text-stone-900">Property Not Found</h1>
        <p className="mt-2 text-sm text-stone-500 max-w-sm">
          {error || 'The requested property could not be located.'}
        </p>
        <Link to="/" className="mt-6 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white">
          Go to Haven Canyon Home
        </Link>
      </div>
    )
  }

  const propName = listing.name || 'Guest House'
  const branchLocation = formatBranchLocation(listing)
  const propertyType = listing.propertyType
  const isHotel = propertyType === 'hotel'
  const isResort = propertyType === 'resort'
  const isHotelOrResort = isHotel || isResort
  const isAirbnb = propertyType === 'airbnb'
  const ratesReady = listing.ratesConfigured && listing.showPublicRates
  const hasRoomsConfigured = listing.totalRoomCount > 0
  const present = listing.roomCategoriesPresent

  const rates = listing.rates
  const hotelRates = listing.hotelRates
  const airbnbRates = listing.airbnbRates
  const availableCount = listing.availableRoomCount
  const availableUnits = listing.availableUnits

  // Build visible Hotel / Resort cards (built-in tiers filtered by enabled + presence, plus all enabled custom tiers)
  const builtInHotelCards = [
    {
      key: 'standard' as const,
      badge: isResort ? 'Chalet' : 'Standard',
      badgeClass: 'bg-stone-100 text-stone-700',
      capacityLabel: '1-2 Guests',
      featured: false,
      title:
        hotelRates.standard?.name?.trim() ||
        (isResort ? 'Standard Chalet / Room' : 'Standard Room'),
      description:
        hotelRates.standard?.description?.trim() ||
        (isResort
          ? 'Peaceful retreat accommodation with private bath and resort access.'
          : 'Comfortable air-conditioned hotel room with en-suite bath and workspace.'),
      price: hotelRates.standardNightly,
      enabled: hotelRates.standard?.enabled !== false,
    },
    {
      key: 'deluxe' as const,
      badge: isResort ? 'Deluxe Villa' : 'Deluxe',
      badgeClass: 'bg-blue-50 text-blue-800 border border-blue-200',
      capacityLabel: '2 Guests',
      featured: true,
      title:
        hotelRates.deluxe?.name?.trim() ||
        (isResort ? 'Deluxe Villa / Oceanfront' : 'Deluxe Room'),
      description:
        hotelRates.deluxe?.description?.trim() ||
        (isResort
          ? 'Upgraded private villa with scenic views and spacious living space.'
          : 'Spacious upgraded room with plush bedding and seating nook.'),
      price: hotelRates.deluxeNightly,
      enabled: hotelRates.deluxe?.enabled !== false,
    },
    {
      key: 'suite' as const,
      badge: isResort ? 'Luxury Suite' : 'Suite / King Size',
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
      capacityLabel: 'King Bed',
      featured: false,
      title:
        hotelRates.suite?.name?.trim() ||
        (isResort ? 'Executive Suite / Presidential Villa' : 'Executive Suite'),
      description:
        hotelRates.suite?.description?.trim() ||
        (isResort
          ? 'Signature luxury accommodation with private lounge and king bed.'
          : 'Expansive king-size executive suite with separate lounge area.'),
      price: hotelRates.suiteNightly,
      enabled: hotelRates.suite?.enabled !== false,
    },
  ].filter((c) => c.enabled && (!hasRoomsConfigured || present[c.key]))

  const customHotelCards = (hotelRates.custom ?? [])
    .filter((c) => c.enabled !== false)
    .map((c) => ({
      key: c.id,
      badge: 'Featured',
      badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
      capacityLabel: c.capacityLabel || 'Nightly Stay',
      featured: false,
      title: c.name.trim() || 'Custom Room',
      description: c.description?.trim() || 'Contact front desk for room details and availability.',
      price: c.nightlyRate,
      enabled: true,
    }))

  const hotelCards = [...builtInHotelCards, ...customHotelCards]

  // Build visible Guest House cards (built-in bands filtered by enabled + presence, plus all enabled custom categories)
  const builtInGuesthouseCards = [
    {
      key: 'ac' as const,
      badge: 'Air Conditioned',
      badgeClass: 'bg-blue-50 text-blue-800 border border-blue-200',
      capacityLabel: '1-2 Guests',
      featured: false,
      title: rates.ac.name?.trim() || 'Deluxe AC Room',
      description:
        rates.ac.description?.trim() ||
        'Comfortable air-conditioned room with private bath, desk, and TV.',
      band: rates.ac,
      tiers: getHourlyTiers(rates.ac),
      enabled: rates.ac.enabled !== false,
    },
    {
      key: 'acKing' as const,
      badge: 'Suite / King Size',
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
      capacityLabel: 'King Bed',
      featured: true,
      title: rates.acKing.name?.trim() || 'Executive AC Suite',
      description:
        rates.acKing.description?.trim() ||
        'Spacious king-size room with cooling and lounge area.',
      band: rates.acKing,
      tiers: getHourlyTiers(rates.acKing),
      enabled: rates.acKing.enabled !== false,
    },
    {
      key: 'nonAc' as const,
      badge: 'Fan Cooled',
      badgeClass: 'bg-stone-100 text-stone-700',
      capacityLabel: 'Budget Friendly',
      featured: false,
      title: rates.nonAc.name?.trim() || 'Standard Non-AC',
      description:
        rates.nonAc.description?.trim() ||
        'Clean, airy room equipped with ceiling fan and private bathroom.',
      band: rates.nonAc,
      tiers: getHourlyTiers(rates.nonAc),
      enabled: rates.nonAc.enabled !== false,
    },
  ].filter((c) => c.enabled && (!hasRoomsConfigured || present[c.key]))

  const customGuesthouseCards = (rates.custom ?? [])
    .filter((c) => c.enabled !== false)
    .map((c) => ({
      key: c.id,
      badge: 'Special Category',
      badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
      capacityLabel: c.capacityLabel || 'Short & Full Stay',
      featured: false,
      title: c.name.trim() || 'Custom Room',
      description: c.description?.trim() || 'Contact front desk for room details and availability.',
      band: c,
      tiers: getHourlyTiers(c),
      enabled: true,
    }))

  const guesthouseCards = [...builtInGuesthouseCards, ...customGuesthouseCards]

  // Hero starting-price calculations strictly from visible categories
  const lowestHotelRate =
    hotelCards.length > 0 ? Math.min(...hotelCards.map((c) => c.price)) : null
  const highestHotelRate =
    hotelCards.length > 1 ? Math.max(...hotelCards.map((c) => c.price)) : null

  const lowestGuesthouseDaily =
    guesthouseCards.length > 0 ? Math.min(...guesthouseCards.map((c) => c.band.fullDay)) : null
  const visibleShortStayPrices = guesthouseCards
    .flatMap((c) => c.tiers.map((t) => t.price))
    .filter((p) => p > 0)
  const lowestShortStayRate =
    visibleShortStayPrices.length > 0 ? Math.min(...visibleShortStayPrices) : null

  const airbnbUnitRates = availableUnits
    .map((u) => u.nightlyPrice)
    .filter((p): p is number => typeof p === 'number' && p > 0)
  const lowestAirbnbRate =
    airbnbUnitRates.length > 0
      ? Math.min(airbnbRates.nightlyRate, ...airbnbUnitRates)
      : airbnbRates.nightlyRate

  const gridColsClass = (count: number) =>
    count <= 1 ? 'sm:grid-cols-1 max-w-md' : count === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'

  const openBookingRequest = (categoryLabel?: string, unitId?: string) => {
    setReqCategory(categoryLabel || '')
    setReqUnitId(unitId || '')
    setReqError(null)
    setReqSuccess(false)
    setRequestOpen(true)
  }

  const handleBookingRequestSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!listing || !reqName.trim() || !reqPhone.trim() || !reqCheckIn) return
    if (reqCheckOut < reqCheckIn) {
      setReqError('Check-out date must be on or after check-in date.')
      return
    }
    setReqSubmitting(true)
    setReqError(null)
    try {
      const unit = availableUnits.find((u) => u.id === reqUnitId)
      await createBookingRequestRecord({
        propertyId: listing.propertyId,
        guestName: reqName.trim(),
        guestPhone: reqPhone.trim(),
        guestEmail: reqEmail.trim() || undefined,
        roomId: unit?.id,
        roomNumber: unit?.number,
        categoryName: reqCategory || undefined,
        rateType: isHotelOrResort || isAirbnb ? 'nightly' : 'full_day',
        checkIn: reqCheckIn,
        checkOut: reqCheckOut > reqCheckIn ? reqCheckOut : addDaysISO(reqCheckIn, 1),
        guestsCount: reqGuests,
        notes: reqNotes.trim() || undefined,
      })
      setReqSuccess(true)
    } catch (err) {
      setReqError(err instanceof Error ? err.message : 'Failed to submit booking request.')
    } finally {
      setReqSubmitting(false)
    }
  }

  const handleWhatsAppBooking = (roomTypeLabel?: string) => {
    let phone = (listing.phone || '').replace(/[^0-9]/g, '')
    if (phone.startsWith('0')) {
      phone = '233' + phone.slice(1)
    }
    const msg = `Hello ${propName}! I would like to inquire about reserving a room${
      roomTypeLabel ? ` (${roomTypeLabel})` : ''
    }. Are you available today?`
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`
    window.open(url, '_blank')
  }

  return (
    <div className="min-h-dvh bg-[#FAF8F5] text-stone-900 selection:bg-amber-100 font-sans">
      {/* Top Banner */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 px-4 py-3.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            {listing.imageUrl ? (
              <img
                src={listing.imageUrl}
                alt={propName}
                className="h-8 w-8 rounded-lg object-cover border border-stone-200"
              />
            ) : (
              <div className="h-8 w-8 rounded-lg bg-stone-900 flex items-center justify-center text-white font-bold text-sm">
                {propName.charAt(0)}
              </div>
            )}
            <div>
              <p className="font-bold text-sm text-stone-900 leading-tight">{propName}</p>
              {listing.code && (
                <span className="font-mono text-[10px] text-stone-500 uppercase tracking-wider">
                  {listing.code}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {listing.phone && (
              <a
                href={`tel:${listing.phone}`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 transition"
              >
                <svg className="w-3.5 h-3.5 text-stone-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
                <span>Call Front Desk</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => openBookingRequest()}
              className="rounded-lg bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-stone-800 transition"
            >
              Request Booking
            </button>
            <button
              type="button"
              onClick={() => handleWhatsAppBooking()}
              className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 transition flex items-center gap-1.5"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              <span className="hidden sm:inline">WhatsApp</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-4xl px-4 py-8 space-y-8">
        <div className="relative overflow-hidden rounded-3xl border border-stone-200 bg-white p-6 sm:p-10 shadow-sm">
          {listing.imageUrl && (
            <div className="mb-6 -mx-6 sm:-mx-10 -mt-6 sm:-mt-10 h-48 sm:h-64 overflow-hidden border-b border-stone-100">
              <img src={listing.imageUrl} alt={propName} className="h-full w-full object-cover" />
            </div>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200">
                  ●{' '}
                  {availableCount > 0
                    ? `${availableCount} ${isAirbnb ? 'Units' : 'Rooms'} Available Today`
                    : 'Open for Reservations'}
                </span>
                {listing.code && (
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-mono text-stone-600">
                    Branch {listing.code}
                  </span>
                )}
              </div>
              <h1 className="mt-3 text-2xl sm:text-4xl font-extrabold tracking-tight text-stone-900">
                {propName}
              </h1>
              {branchLocation && (
                <p className="mt-2 text-sm text-stone-600 flex items-center gap-1.5">
                  <svg className="w-4 h-4 text-stone-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span>{branchLocation}</span>
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 sm:text-right shrink-0">
              {!ratesReady ? (
                <>
                  <p className="text-xs text-stone-500 font-medium">Room Rates</p>
                  <p className="text-lg font-extrabold text-stone-900 mt-0.5">Available on Request</p>
                  <p className="text-[11px] text-stone-500 mt-1">Contact front desk for today’s rates</p>
                </>
              ) : isHotelOrResort && lowestHotelRate !== null ? (
                <>
                  <p className="text-xs text-stone-500 font-medium">Nightly Stays From</p>
                  <p className="text-2xl font-black text-stone-900 mt-0.5">
                    {formatMoney(lowestHotelRate)}
                    <span className="text-xs font-medium text-stone-500"> / night</span>
                  </p>
                  {highestHotelRate !== null && highestHotelRate > lowestHotelRate && (
                    <p className="text-[11px] text-stone-500 mt-1">
                      Up to {formatMoney(highestHotelRate)} / night
                    </p>
                  )}
                </>
              ) : isAirbnb ? (
                <>
                  <p className="text-xs text-stone-500 font-medium">Nightly Rate From</p>
                  <p className="text-2xl font-black text-stone-900 mt-0.5">
                    {formatMoney(lowestAirbnbRate)}
                    <span className="text-xs font-medium text-stone-500"> / night</span>
                  </p>
                  <p className="text-[11px] text-stone-500 mt-1">
                    {airbnbRates.cleaningFee > 0
                      ? `+ ${formatMoney(airbnbRates.cleaningFee)} turnover cleaning fee`
                      : `Self check-in from ${listing.checkInTime || '14:00'}`}
                  </p>
                </>
              ) : lowestGuesthouseDaily !== null ? (
                <>
                  <p className="text-xs text-stone-500 font-medium">Standard Overnight From</p>
                  <p className="text-2xl font-black text-stone-900 mt-0.5">
                    {formatMoney(lowestGuesthouseDaily)}
                  </p>
                  {lowestShortStayRate !== null && (
                    <p className="text-[11px] text-stone-500 mt-1">
                      Short stays starting from {formatMoney(lowestShortStayRate)}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-xs text-stone-500 font-medium">Room Rates</p>
                  <p className="text-lg font-extrabold text-stone-900 mt-0.5">Available on Request</p>
                </>
              )}
            </div>
          </div>

          {/* Real Amenities derived from configured rooms */}
          {listing.amenities.length > 0 && (
            <div className="mt-8 border-t border-stone-100 pt-6">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3">
                Property Amenities & Highlights
              </h3>
              <div className="flex flex-wrap gap-2 text-xs">
                {listing.amenities.map((amenity) => (
                  <div
                    key={amenity}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-stone-50 px-3 py-2 border border-stone-100 font-medium text-stone-800"
                  >
                    <svg className="w-3.5 h-3.5 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    <span>{amenity}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Rates Section */}
        {!ratesReady ? (
          <section className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-sm text-center space-y-3">
            <h2 className="text-lg font-bold text-stone-900">Rates Available Upon Inquiry</h2>
            <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto">
              Reach out to our front desk on WhatsApp or phone for current room availability and
              today’s rates.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleWhatsAppBooking()}
                className="rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 transition"
              >
                Inquire via WhatsApp
              </button>
              {listing.phone && (
                <a
                  href={`tel:${listing.phone}`}
                  className="rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 transition"
                >
                  Call {listing.phone}
                </a>
              )}
            </div>
          </section>
        ) : isHotelOrResort ? (
          hotelCards.length > 0 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-stone-900">
                  {isResort ? 'Villas, Chalets & Nightly Rates' : 'Room Tiers & Nightly Rates'}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Overnight reservations with full hospitality service. Standard check-in{' '}
                  {listing.checkInTime || '14:00'} · Check-out {listing.checkOutTime || '11:00'}.
                </p>
              </div>

              <div className={`grid gap-4 ${gridColsClass(hotelCards.length)}`}>
                {hotelCards.map((card) => (
                  <div
                    key={card.key}
                    className={`rounded-2xl bg-white p-5 shadow-sm flex flex-col justify-between space-y-4 relative ${
                      card.featured && hotelCards.length > 1
                        ? 'border-2 border-amber-300'
                        : 'border border-stone-200'
                    }`}
                  >
                    {card.featured && hotelCards.length > 1 && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-950 shadow-sm">
                        Most Popular
                      </div>
                    )}
                    <div>
                      <div className="flex items-center justify-between pt-1">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${card.badgeClass}`}
                        >
                          {card.badge}
                        </span>
                        <span className="text-xs text-stone-500">{card.capacityLabel}</span>
                      </div>
                      <h3 className="text-base font-bold text-stone-900 mt-2">{card.title}</h3>
                      <p className="text-xs text-stone-500 mt-1">{card.description}</p>

                      <div className="mt-4 border-t border-stone-100 pt-3">
                        <p className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">
                          Nightly Rate
                        </p>
                        <p className="text-2xl font-black text-emerald-800 mt-0.5">
                          {formatMoney(card.price)}
                          <span className="text-xs font-medium text-stone-500"> / night</span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleWhatsAppBooking(card.title)}
                      className={`w-full rounded-xl py-2.5 text-xs font-semibold text-white transition ${
                        card.featured && hotelCards.length > 1
                          ? 'bg-amber-900 hover:bg-amber-950'
                          : 'bg-stone-900 hover:bg-stone-800'
                      }`}
                    >
                      Inquire & Book
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )
        ) : isAirbnb ? (
          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-stone-900">Apartment & Nightly Rates</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Flexible short-stay apartments with self check-in. Check-in{' '}
                {listing.checkInTime || '14:00'} · Check-out {listing.checkOutTime || '11:00'}.
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-stone-100 bg-stone-50 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    Standard Nightly
                  </p>
                  <p className="text-2xl font-black text-emerald-800 mt-1">
                    {formatMoney(airbnbRates.nightlyRate)}
                    <span className="text-xs font-medium text-stone-500"> / night</span>
                  </p>
                  <p className="text-[11px] text-stone-500 mt-1">Weekday base rate</p>
                </div>

                {airbnbRates.weekendRate ? (
                  <div className="rounded-xl border border-stone-100 bg-stone-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Weekend Rate
                    </p>
                    <p className="text-2xl font-black text-stone-900 mt-1">
                      {formatMoney(airbnbRates.weekendRate)}
                      <span className="text-xs font-medium text-stone-500"> / night</span>
                    </p>
                    <p className="text-[11px] text-stone-500 mt-1">Fri – Sun stays</p>
                  </div>
                ) : null}

                {airbnbRates.cleaningFee > 0 ? (
                  <div className="rounded-xl border border-stone-100 bg-stone-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Cleaning Fee
                    </p>
                    <p className="text-2xl font-black text-stone-900 mt-1">
                      {formatMoney(airbnbRates.cleaningFee)}
                    </p>
                    <p className="text-[11px] text-stone-500 mt-1">One-time per stay</p>
                  </div>
                ) : null}

                {airbnbRates.securityDeposit ? (
                  <div className="rounded-xl border border-stone-100 bg-stone-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Security Deposit
                    </p>
                    <p className="text-2xl font-black text-stone-900 mt-1">
                      {formatMoney(airbnbRates.securityDeposit)}
                    </p>
                    <p className="text-[11px] text-stone-500 mt-1">Refundable on check-out</p>
                  </div>
                ) : null}
              </div>

              {availableUnits.length > 0 && (
                <div className="border-t border-stone-100 pt-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Available Units ({availableUnits.length})
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {availableUnits.map((unit) => {
                      const unitRate =
                        unit.nightlyPrice && unit.nightlyPrice > 0
                          ? unit.nightlyPrice
                          : airbnbRates.nightlyRate
                      return (
                        <div
                          key={unit.id}
                          className="rounded-xl border border-stone-200 bg-stone-50/50 overflow-hidden flex flex-col justify-between"
                        >
                          {unit.imageUrl && (
                            <div className="h-36 w-full overflow-hidden border-b border-stone-200">
                              <img
                                src={unit.imageUrl}
                                alt={unit.number}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          )}
                          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-sm text-stone-900">{unit.number}</span>
                                <span className="text-xs text-stone-500">Up to {unit.capacity} guests</span>
                              </div>
                              {unit.amenities?.length > 0 && (
                                <p className="text-xs text-stone-500 mt-1 line-clamp-2">
                                  {unit.amenities.join(' · ')}
                                </p>
                              )}
                              <p className="text-base font-extrabold text-emerald-800 mt-2">
                                {formatMoney(unitRate)}
                                <span className="text-xs font-medium text-stone-500"> / night</span>
                              </p>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => openBookingRequest(unit.number, unit.id)}
                                className="rounded-lg bg-stone-900 py-2 text-xs font-semibold text-white hover:bg-stone-800 transition"
                              >
                                Request
                              </button>
                              <button
                                type="button"
                                onClick={() => handleWhatsAppBooking(unit.number)}
                                className="rounded-lg border border-stone-300 bg-white py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 transition"
                              >
                                WhatsApp
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {availableUnits.length === 0 && (
                <button
                  type="button"
                  onClick={() => handleWhatsAppBooking('Apartment Stay')}
                  className="w-full sm:w-auto rounded-xl bg-stone-900 px-6 py-2.5 text-xs font-semibold text-white hover:bg-stone-800 transition"
                >
                  Inquire & Book via WhatsApp
                </button>
              )}
            </div>
          </section>
        ) : (
          guesthouseCards.length > 0 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-stone-900">Room Types & Hourly Rates</h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Instant short stays or full-day overnight reservations. Standard check-in{' '}
                  {listing.checkInTime || '14:00'}.
                </p>
              </div>

              <div className={`grid gap-4 ${gridColsClass(guesthouseCards.length)}`}>
                {guesthouseCards.map((card) => (
                  <div
                    key={card.key}
                    className={`rounded-2xl bg-white p-5 shadow-sm flex flex-col justify-between space-y-4 relative ${
                      card.featured && guesthouseCards.length > 1
                        ? 'border-2 border-amber-300'
                        : 'border border-stone-200'
                    }`}
                  >
                    {card.featured && guesthouseCards.length > 1 && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-950 shadow-sm">
                        Most Popular
                      </div>
                    )}
                    <div>
                      <div className="flex items-center justify-between pt-1">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${card.badgeClass}`}
                        >
                          {card.badge}
                        </span>
                        <span className="text-xs text-stone-500">{card.capacityLabel}</span>
                      </div>
                      <h3 className="text-base font-bold text-stone-900 mt-2">{card.title}</h3>
                      <p className="text-xs text-stone-500 mt-1">{card.description}</p>

                      <div className="mt-4 space-y-1.5 border-t border-stone-100 pt-3 text-xs">
                        {card.tiers.map((tier) => (
                          <div
                            key={tier.hours}
                            className="flex justify-between py-1 border-b border-stone-50"
                          >
                            <span className="text-stone-500">
                              {tier.hours} {tier.hours === 1 ? 'Hour' : 'Hours'}
                              {tier.label ? ` (${tier.label})` : ''}:
                            </span>
                            <span className="font-semibold text-stone-900">
                              {formatMoney(tier.price)}
                            </span>
                          </div>
                        ))}
                        <div className="flex justify-between pt-1 text-sm font-bold text-emerald-800">
                          <span>Full Day / Night:</span>
                          <span>{formatMoney(card.band.fullDay)}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleWhatsAppBooking(card.title)}
                      className={`w-full rounded-xl py-2.5 text-xs font-semibold text-white transition ${
                        card.featured && guesthouseCards.length > 1
                          ? 'bg-amber-900 hover:bg-amber-950'
                          : 'bg-stone-900 hover:bg-stone-800'
                      }`}
                    >
                      Inquire & Book
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )
        )}

        {/* House Rules */}
        {listing.houseRules && (
          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-stone-900 mb-2">House Rules &amp; Policies</h2>
            <p className="text-sm text-stone-600 whitespace-pre-line">{listing.houseRules}</p>
          </section>
        )}

        {/* Location & Contact Information */}
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-stone-900 mb-4">Location & Front Desk Contact</h2>
          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div>
              <p className="text-xs text-stone-500 font-semibold uppercase">Address</p>
              <p className="font-medium text-stone-800 mt-0.5">
                {branchLocation || 'Contact front desk for directions'}
              </p>

              {listing.latitude && listing.longitude ? (
                <a
                  href={`https://www.google.com/maps?q=${listing.latitude},${listing.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
                    <line x1="8" y1="2" x2="8" y2="18" />
                    <line x1="16" y1="6" x2="16" y2="22" />
                  </svg>
                  <span>Open in Google Maps</span>
                </a>
              ) : null}
            </div>

            <div>
              <p className="text-xs text-stone-500 font-semibold uppercase">Front Desk Phone / WhatsApp</p>
              <p className="font-medium text-stone-800 mt-0.5">
                {listing.phone || 'Available upon request'}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                Check-in: {listing.checkInTime || '14:00'} · Check-out: {listing.checkOutTime || '11:00'}
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-12 border-t border-stone-200 bg-white py-6 text-center text-xs text-stone-500 space-y-1.5">
        <p>© {new Date().getFullYear()} {propName}. Powered by Haven Canyon.</p>
        <p className="text-[11px]">
          <Link to="/terms" className="hover:text-stone-800 hover:underline">
            Terms of Service
          </Link>
          <span className="mx-2">·</span>
          <Link to="/privacy" className="hover:text-stone-800 hover:underline">
            Privacy Policy
          </Link>
        </p>
      </footer>

      {/* Direct Booking Request Modal */}
      {requestOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !reqSubmitting) setRequestOpen(false)
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-stone-900">Request a Reservation</h2>
                <p className="text-xs text-stone-500">
                  {propName}
                  {reqCategory ? ` · ${reqCategory}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRequestOpen(false)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                ✕
              </button>
            </div>

            {reqSuccess ? (
              <div className="space-y-4 py-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 font-bold text-lg">
                  ✓
                </div>
                <div>
                  <h3 className="text-base font-bold text-stone-900">Request Received!</h3>
                  <p className="mt-1 text-xs text-stone-600">
                    Our front desk has received your reservation request for {reqCheckIn} →{' '}
                    {reqCheckOut} and will confirm with you shortly on {reqPhone}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRequestOpen(false)}
                  className="w-full rounded-xl bg-stone-900 py-2.5 text-xs font-semibold text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleBookingRequestSubmit} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium text-stone-700">Check-in *</span>
                    <input
                      type="date"
                      required
                      min={todayISO()}
                      value={reqCheckIn}
                      onChange={(e) => {
                        setReqCheckIn(e.target.value)
                        if (reqCheckOut <= e.target.value) {
                          setReqCheckOut(addDaysISO(e.target.value, 1))
                        }
                      }}
                      className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium text-stone-700">Check-out *</span>
                    <input
                      type="date"
                      required
                      min={reqCheckIn}
                      value={reqCheckOut}
                      onChange={(e) => setReqCheckOut(e.target.value)}
                      className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium text-stone-700">Guests</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={reqGuests}
                      onChange={(e) => setReqGuests(Math.max(1, Number(e.target.value) || 1))}
                      className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium text-stone-700">Room / Category</span>
                    <input
                      type="text"
                      value={reqCategory}
                      onChange={(e) => setReqCategory(e.target.value)}
                      placeholder="Any available"
                      className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium text-stone-700">Your Full Name *</span>
                  <input
                    type="text"
                    required
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}
                    placeholder="e.g. Kwame Mensah"
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium text-stone-700">Phone / WhatsApp *</span>
                  <input
                    type="tel"
                    required
                    value={reqPhone}
                    onChange={(e) => setReqPhone(e.target.value)}
                    placeholder="e.g. 024 123 4567"
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium text-stone-700">Email (Optional)</span>
                  <input
                    type="email"
                    value={reqEmail}
                    onChange={(e) => setReqEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium text-stone-700">Special Requests (Optional)</span>
                  <textarea
                    rows={2}
                    value={reqNotes}
                    onChange={(e) => setReqNotes(e.target.value)}
                    placeholder="Arrival time, airport pickup, etc."
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </label>

                {reqError && (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{reqError}</p>
                )}

                <button
                  type="submit"
                  disabled={reqSubmitting}
                  className="w-full rounded-xl bg-emerald-700 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 transition"
                >
                  {reqSubmitting ? 'Sending Request…' : 'Send Reservation Request'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
