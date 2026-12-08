import { useState, type ChangeEvent, type FormEvent } from 'react'
import { registerOrganization } from '../../lib/tenants'
import { trackEvent } from '../../lib/firebase'
import { GHANA_REGIONS } from '../../utils/location'
import { compressImageFile } from '../../utils/image'
import { PropertyTypeIcon } from '../ui/PropertyTypeIcon'
import { MapPicker } from '../ui/MapPicker'

interface RegisterOrgModalProps {
  open: boolean
  onClose: () => void
  onSuccess?: () => void
  standalone?: boolean
}

type PropertyType = 'hotel' | 'guesthouse' | 'airbnb' | 'resort'

const PROPERTY_TYPES: { id: PropertyType; label: string; desc: string }[] = [
  { id: 'hotel', label: 'Hotel / Boutique', desc: 'Front desk, rooms & amenities' },
  { id: 'guesthouse', label: 'Guest House / Lodge', desc: 'Walk-ins, shifts & room rates' },
  { id: 'airbnb', label: 'Airbnb / Apartments', desc: 'Short-stays, units & key handoff' },
  { id: 'resort', label: 'Resort / Retreat', desc: 'Villas, leisure & grounds' },
]

export function RegisterOrgModal({ open, onClose, onSuccess, standalone = false }: RegisterOrgModalProps) {
  const [orgName, setOrgName] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [location, setLocation] = useState('')
  const [region, setRegion] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [locatingGps, setLocatingGps] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [propertyType, setPropertyType] = useState<PropertyType>('guesthouse')
  const [unitsRange, setUnitsRange] = useState('6 - 15 rooms / units')
  const [estimatedProperties, setEstimatedProperties] = useState<number>(1)
  const [notes, setNotes] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [uploadingImage, setUploadingImage] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  if (!open) return null

  const handleReset = () => {
    setOrgName('')
    setOwnerName('')
    setEmail('')
    setPhone('')
    setLocation('')
    setRegion('')
    setLatitude('')
    setLongitude('')
    setPropertyType('guesthouse')
    setUnitsRange('6 - 15 rooms / units')
    setEstimatedProperties(1)
    setNotes('')
    setError(null)
    setSubmitted(false)
  }

  const handleClose = () => {
    handleReset()
    onClose()
  }

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser')
      return
    }
    setLocatingGps(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6))
        setLongitude(pos.coords.longitude.toFixed(6))
        setLocatingGps(false)
      },
      (err) => {
        setLocatingGps(false)
        setError(err.message || 'Unable to retrieve your current GPS coordinates')
      },
      { timeout: 10000, enableHighAccuracy: true },
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    const parsedLat = latitude.trim() !== '' ? parseFloat(latitude.trim()) : undefined
    const parsedLng = longitude.trim() !== '' ? parseFloat(longitude.trim()) : undefined

    try {
      await registerOrganization({
        organizationName: orgName.trim(),
        ownerName: ownerName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        location: location.trim() || undefined,
        region: region.trim() || undefined,
        latitude: typeof parsedLat === 'number' && !isNaN(parsedLat) ? parsedLat : undefined,
        longitude: typeof parsedLng === 'number' && !isNaN(parsedLng) ? parsedLng : undefined,
        propertyType,
        unitsRange,
        estimatedProperties,
        imageUrl: imageUrl || undefined,
        notes: notes.trim() || undefined,
      })

      setSubmitted(true)
      trackEvent('org_registration_submitted', { propertyType })
      onSuccess?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit property details. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className={
        standalone
          ? 'mx-auto w-full max-w-2xl px-4 py-8 sm:py-12'
          : 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150'
      }
    >
      <div
        className={
          standalone
            ? 'w-full rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[var(--color-line)]'
            : 'w-full max-w-xl rounded-2xl bg-white p-6 sm:p-7 shadow-2xl border border-[var(--color-line)] max-h-[94vh] overflow-y-auto'
        }
      >
        {submitted ? (
          <div className="text-center py-6 space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-7 w-7"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-serif font-bold text-[var(--color-ink)]">
                Property Details Received!
              </h2>
              <p className="text-xs text-[var(--color-muted)] max-w-md mx-auto">
                Thank you for connecting with us! We have received the details for{' '}
                <strong className="text-[var(--color-ink)]">{orgName}</strong>.
              </p>
            </div>

            <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-4 text-left text-xs text-[var(--color-muted)] space-y-2.5">
              <div className="flex items-start gap-2.5">
                <span className="text-[var(--color-accent)] font-bold text-sm leading-none mt-0.5">✓</span>
                <div>
                  <span className="font-semibold text-[var(--color-ink)]">Custom Setup:</span> We are
                  configuring your workspace tailored for your{' '}
                  <span className="capitalize font-semibold text-[var(--color-ink)]">
                    {PROPERTY_TYPES.find((p) => p.id === propertyType)?.label || propertyType}
                  </span>{' '}
                  ({unitsRange}).
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="text-[var(--color-accent)] font-bold text-sm leading-none mt-0.5">✓</span>
                <div>
                  <span className="font-semibold text-[var(--color-ink)]">Onboarding Access:</span>{' '}
                  We will contact you at{' '}
                  <strong className="text-[var(--color-ink)]">{email}</strong> with your setup link
                  so you can begin managing reservations, guest folios, and daily operations.
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="w-full rounded-xl bg-[var(--color-accent)] py-2.5 text-sm font-medium text-white hover:opacity-90 transition shadow-xs"
            >
              Back to sign in
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between pb-4 border-b border-[var(--color-line)]">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent)]/10 px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-accent)] mb-1">
                  Hotels · Guest Houses · Airbnbs
                </div>
                <h2 className="text-lg font-serif font-bold text-[var(--color-ink)]">
                  Get your property on Haven Canyon
                </h2>
                <p className="text-xs text-[var(--color-muted)] mt-0.5">
                  Built for hotel managers, guest house owners, and short-stay Airbnb hosts.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-cream)] hover:text-[var(--color-ink)] transition"
              >
                ✕
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Property Category Selection */}
              <div>
                <label className="block text-xs font-medium text-[var(--color-muted)] mb-1.5">
                  Property Category *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PROPERTY_TYPES.map((type) => {
                    const isSelected = propertyType === type.id
                    return (
                      <button
                        key={type.id}
                        type="button"
                        onClick={() => setPropertyType(type.id)}
                        className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition ${
                          isSelected
                            ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-ink)] font-semibold shadow-xs'
                            : 'border-[var(--color-line)] bg-[var(--color-cream)]/70 text-[var(--color-muted)] hover:border-[var(--color-muted)]/50'
                        }`}
                      >
                        <div className={`mb-1.5 flex h-7 w-7 items-center justify-center rounded-lg ${isSelected ? 'text-[var(--color-accent)]' : 'text-[var(--color-muted)]'}`}>
                          <PropertyTypeIcon type={type.id} className="w-5 h-5" />
                        </div>
                        <span className="text-xs leading-tight font-medium">{type.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Names */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">
                    Property / Business name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      propertyType === 'airbnb'
                        ? 'e.g. Cantonments Luxury Suites'
                        : propertyType === 'hotel'
                          ? 'e.g. Royal Crown Hotel'
                          : 'e.g. Palm Grove Guest House'
                    }
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] focus:bg-white transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">
                    Contact person / Host *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sarah Jenkins"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] focus:bg-white transition"
                  />
                </div>
              </div>

              {/* Contacts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">
                    Contact email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="manager@myproperty.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] focus:bg-white transition"
                  />
                  <p className="mt-1 text-[10px] text-[var(--color-muted)]">
                    Setup instructions & access details will be sent here
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">
                    Phone / WhatsApp number
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +233 24 123 4567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] focus:bg-white transition"
                  />
                </div>
              </div>

              {/* Region, City / Location, Units & Branches */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">
                    Region
                  </label>
                  <input
                    type="text"
                    list="register-org-regions"
                    placeholder="e.g. Greater Accra"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] focus:bg-white transition"
                  />
                  <datalist id="register-org-regions">
                    {GHANA_REGIONS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">
                    City / Town / Area
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. East Legon, Accra"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] focus:bg-white transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

                <div>
                  <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">
                    Rooms / Units count
                  </label>
                  <select
                    value={unitsRange}
                    onChange={(e) => setUnitsRange(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] focus:bg-white transition"
                  >
                    <option value="1 - 5 units (e.g. Airbnb / compact)">1 – 5 rooms / units</option>
                    <option value="6 - 15 rooms / units">6 – 15 rooms / units</option>
                    <option value="16 - 30 rooms / units">16 – 30 rooms / units</option>
                    <option value="31 - 60 rooms / units">31 – 60 rooms / units</option>
                    <option value="60+ rooms / units">60+ rooms / units</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">
                    Locations / Branches
                  </label>
                  <select
                    value={estimatedProperties}
                    onChange={(e) => setEstimatedProperties(Number(e.target.value))}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] focus:bg-white transition"
                  >
                    <option value={1}>Single location</option>
                    <option value={2}>2 – 3 locations</option>
                    <option value={5}>4 – 10 locations</option>
                    <option value={15}>10+ locations</option>
                  </select>
                </div>
              </div>

              {/* Optional GPS Coordinates */}
              <div className="rounded-xl border border-[var(--color-line)] p-3 bg-[var(--color-cream)]/50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[var(--color-muted)]">
                    GPS Coordinates (Optional — helps guests find you on Google Maps)
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowMap((v) => !v)}
                      className="text-[11px] font-medium text-[var(--color-ink)] hover:underline"
                    >
                      {showMap ? 'Hide Map' : 'Pick on Map'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDetectLocation}
                      disabled={locatingGps}
                      className="text-[11px] font-medium text-[var(--color-accent)] hover:underline disabled:opacity-50"
                    >
                      {locatingGps ? 'Detecting…' : 'Use my GPS'}
                    </button>
                  </div>
                </div>
                {showMap && (
                  <MapPicker
                    latitude={latitude.trim() ? parseFloat(latitude) : undefined}
                    longitude={longitude.trim() ? parseFloat(longitude) : undefined}
                    onChange={(lat, lng) => {
                      setLatitude(String(lat))
                      setLongitude(String(lng))
                    }}
                  />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="any"
                    placeholder="Latitude (e.g. 5.6037)"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs text-[var(--color-ink)]"
                  />
                  <input
                    type="number"
                    step="any"
                    placeholder="Longitude (e.g. -0.1870)"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs text-[var(--color-ink)]"
                  />
                </div>
              </div>

              {/* Optional Logo / Property Image */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[var(--color-muted)]">
                    Property Logo or Photo (Optional)
                  </label>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="text-[11px] font-medium text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-dashed border-[var(--color-line)] bg-[var(--color-cream)]/60 p-3">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt="Property preview"
                      className="h-12 w-12 rounded-lg object-cover border border-[var(--color-line)] shrink-0"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white border border-[var(--color-line)] text-xs font-semibold text-[var(--color-muted)] shrink-0">
                      Logo
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingImage}
                      onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        setUploadingImage(true)
                        setError(null)
                        try {
                          const dataUrl = await compressImageFile(file, 800, 800, 0.8)
                          setImageUrl(dataUrl)
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Failed to process image')
                        } finally {
                          setUploadingImage(false)
                        }
                      }}
                      className="block w-full text-xs text-[var(--color-muted)] file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[var(--color-ink)] hover:file:bg-stone-100 cursor-pointer"
                    />
                    <p className="mt-1 text-[10px] text-[var(--color-muted)]">
                      {uploadingImage ? 'Compressing image…' : 'PNG, JPG, or WebP. Shown on your public stay page.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Operational Needs */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[var(--color-muted)]">
                    Tell us about your properties & workflow needs
                  </label>
                  <span className="text-[10px] text-[var(--color-muted)]">Front desk, payments, cleaning</span>
                </div>
                <textarea
                  rows={4}
                  placeholder={
                    propertyType === 'airbnb'
                      ? 'e.g. 3 furnished apartments in Cantonments, looking for calendar sync, check-in code delivery, MoMo payments, and housekeeping turnover tracking…'
                      : propertyType === 'hotel'
                        ? 'e.g. 25 hotel rooms (executive suites & standard), 24/7 front desk shifts, MoMo / card POS receipts, and guest dining folios…'
                        : 'e.g. 14 guest rooms (AC & Non-AC hourly/daily rates), front-desk receipt printing, daily cash drawer reconciliation, and shift handovers…'
                  }
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[105px] rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] p-3 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] focus:bg-white transition resize-y leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-line)]">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg px-4 py-2 text-sm text-[var(--color-muted)] hover:bg-[var(--color-cream)] transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !orgName || !ownerName || !email}
                  className="rounded-lg bg-[var(--color-accent)] px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 transition shadow-xs"
                >
                  {submitting ? 'Submitting details…' : 'Submit property details'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
