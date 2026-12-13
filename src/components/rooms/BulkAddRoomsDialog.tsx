import { useMemo, useState, type FormEvent } from 'react'
import { useGuestplace } from '../../context/GuestplaceContext'
import type { Room, RoomType } from '../../types'

interface BulkAddRoomsDialogProps {
  open: boolean
  onClose: () => void
  existingRooms: Room[]
  onAddRoom: (input: Omit<Room, 'id'>) => Promise<void>
}

const AMENITY_CHIPS = [
  'WiFi',
  'TV',
  'Fridge',
  'Hot Water',
  'Balcony',
  'Desk',
  'Kettle',
  'Wardrobe',
  'Mini-bar',
  'Kitchen',
]

interface DraftRoom {
  id: string
  number: string
  floor: number
  capacity: number
  type: RoomType
  hasAirConditioning: boolean
  amenities: string
}

export function BulkAddRoomsDialog({
  open,
  onClose,
  existingRooms,
  onAddRoom,
}: BulkAddRoomsDialogProps) {
  const { settings } = useGuestplace()
  const isAirbnb = settings.propertyType === 'airbnb'
  const isResort = settings.propertyType === 'resort'
  const unitLabel = isAirbnb ? 'Unit' : 'Room'
  const [mode, setMode] = useState<'range' | 'list'>('range')
  const [rangeStart, setRangeStart] = useState('101')
  const [rangeEnd, setRangeEnd] = useState('105')
  const [listInput, setListInput] = useState('101, 102, 103')

  const [defaultFloor, setDefaultFloor] = useState(1)
  const [defaultCapacity, setDefaultCapacity] = useState(2)
  const [defaultType, setDefaultType] = useState<RoomType>('double')
  const [defaultAc, setDefaultAc] = useState(true)
  const [amenitiesText, setAmenitiesText] = useState('WiFi, TV')

  const [drafts, setDrafts] = useState<DraftRoom[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const existingSet = useMemo(
    () => new Set(existingRooms.map((r) => r.number.trim().toLowerCase())),
    [existingRooms],
  )

  const handleGenerate = () => {
    setError(null)
    const numbers: string[] = []
    if (mode === 'range') {
      const start = parseInt(rangeStart, 10)
      const end = parseInt(rangeEnd, 10)
      if (isNaN(start) || isNaN(end) || end < start || end - start > 100) {
        setError('Enter a valid range (e.g. 101 to 110, max 100 rooms).')
        return
      }
      for (let n = start; n <= end; n++) numbers.push(String(n))
    } else {
      const tokens = listInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      for (const t of tokens) {
        if (!numbers.includes(t)) numbers.push(t)
      }
    }

    const filtered = numbers.filter((n) => !existingSet.has(n.toLowerCase()))
    if (filtered.length === 0) {
      setError('All entered room numbers already exist.')
      return
    }

    setDrafts(
      filtered.map((num, idx) => ({
        id: `${Date.now()}-${idx}`,
        number: num,
        floor: defaultFloor,
        capacity: defaultCapacity,
        type: defaultType,
        hasAirConditioning: defaultAc,
        amenities: amenitiesText,
      })),
    )
  }

  const updateDraft = (id: string, patch: Partial<DraftRoom>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)))
  }

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (drafts.length === 0) {
      setError('Click Generate to preview rooms first.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      for (const d of drafts) {
        const roomAmenities = d.amenities
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
        await onAddRoom({
          number: d.number.trim(),
          floor: d.floor,
          capacity: d.capacity,
          type: d.type,
          hasAirConditioning: d.hasAirConditioning,
          status: 'available',
          amenities: roomAmenities,
        })
      }
      setDrafts([])
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create rooms')
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--color-line)] bg-white p-6 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--color-ink)]">
              Bulk add {isAirbnb ? 'units' : 'rooms'}
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Generate {isAirbnb ? 'units' : 'rooms'} by range or list, then tweak individual{' '}
              {isAirbnb ? 'units' : 'rooms'} before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-[var(--color-muted)] hover:bg-[var(--color-cream)]"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Mode Switcher */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode('range')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                mode === 'range'
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                  : 'border-[var(--color-line)] text-[var(--color-muted)]'
              }`}
            >
              Range (e.g. 101–110)
            </button>
            <button
              type="button"
              onClick={() => setMode('list')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                mode === 'list'
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                  : 'border-[var(--color-line)] text-[var(--color-muted)]'
              }`}
            >
              Custom List (101, 102…)
            </button>
          </div>

          {/* Generator Inputs */}
          <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)]/50 p-3.5 space-y-3">
            {mode === 'range' ? (
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">From room #</span>
                  <input
                    type="number"
                    value={rangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                    className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">To room #</span>
                  <input
                    type="number"
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                    className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
                  />
                </label>
              </div>
            ) : (
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Room numbers (comma-separated)</span>
                <input
                  type="text"
                  value={listInput}
                  onChange={(e) => setListInput(e.target.value)}
                  placeholder="101, 102, 103, VIP-1"
                  className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
                />
              </label>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Default Floor</span>
                <input
                  type="number"
                  min={0}
                  value={defaultFloor}
                  onChange={(e) => setDefaultFloor(Number(e.target.value) || 0)}
                  className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Default Type</span>
                <select
                  value={defaultType}
                  onChange={(e) => setDefaultType(e.target.value as RoomType)}
                  className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="single">{isAirbnb ? 'Studio' : isResort ? 'Chalet' : 'Single'}</option>
                  <option value="double">{isAirbnb ? '1-Bed Unit' : isResort ? 'Villa' : 'Double'}</option>
                  <option value="deluxe">{isAirbnb ? '2-Bed Unit' : 'Deluxe'}</option>
                  <option value="suite">{isAirbnb ? 'Penthouse' : 'Suite'}</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Default AC</span>
                <select
                  value={defaultAc ? 'yes' : 'no'}
                  onChange={(e) => setDefaultAc(e.target.value === 'yes')}
                  className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="yes">AC</option>
                  <option value="no">Non-AC</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Capacity</span>
                <input
                  type="number"
                  min={1}
                  value={defaultCapacity}
                  onChange={(e) => setDefaultCapacity(Number(e.target.value) || 1)}
                  className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs"
                />
              </label>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {AMENITY_CHIPS.map((chip) => {
                  const list = amenitiesText
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                  const active = list.some((a) => a.toLowerCase() === chip.toLowerCase())
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        const next = active
                          ? list.filter((a) => a.toLowerCase() !== chip.toLowerCase())
                          : [...list, chip]
                        setAmenitiesText(next.join(', '))
                      }}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        active
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                          : 'border-[var(--color-line)] bg-white text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {chip}
                    </button>
                  )
                })}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <input
                  type="text"
                  value={amenitiesText}
                  onChange={(e) => setAmenitiesText(e.target.value)}
                  placeholder="Amenities: WiFi, TV, Fridge"
                  className="w-full sm:flex-1 rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="w-full sm:w-auto rounded-lg bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 transition shrink-0"
                >
                  Generate Preview
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Card Preview */}
          {drafts.length > 0 && (
            <div className="space-y-2.5 sm:hidden">
              {drafts.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)]/40 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--color-ink)]">
                      Room {d.number}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeDraft(d.id)}
                      className="text-xs font-medium text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[11px] text-[var(--color-muted)]">Floor</span>
                      <input
                        type="number"
                        min={0}
                        value={d.floor}
                        onChange={(e) => updateDraft(d.id, { floor: Number(e.target.value) || 0 })}
                        className="rounded-lg border border-[var(--color-line)] bg-white px-2 py-1.5 text-xs"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[11px] text-[var(--color-muted)]">Capacity</span>
                      <input
                        type="number"
                        min={1}
                        value={d.capacity}
                        onChange={(e) =>
                          updateDraft(d.id, { capacity: Number(e.target.value) || 1 })
                        }
                        className="rounded-lg border border-[var(--color-line)] bg-white px-2 py-1.5 text-xs"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[11px] text-[var(--color-muted)]">Type</span>
                      <select
                        value={d.type}
                        onChange={(e) => updateDraft(d.id, { type: e.target.value as RoomType })}
                        className="rounded-lg border border-[var(--color-line)] bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="single">Single</option>
                        <option value="double">Double</option>
                        <option value="deluxe">Deluxe</option>
                        <option value="suite">Suite</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[11px] text-[var(--color-muted)]">AC</span>
                      <select
                        value={d.hasAirConditioning ? 'yes' : 'no'}
                        onChange={(e) =>
                          updateDraft(d.id, { hasAirConditioning: e.target.value === 'yes' })
                        }
                        className="rounded-lg border border-[var(--color-line)] bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="yes">AC</option>
                        <option value="no">Non-AC</option>
                      </select>
                    </label>
                  </div>
                  <label className="flex flex-col gap-0.5 text-xs">
                    <span className="text-[11px] text-[var(--color-muted)]">Amenities</span>
                    <input
                      type="text"
                      value={d.amenities}
                      onChange={(e) => updateDraft(d.id, { amenities: e.target.value })}
                      className="w-full rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs"
                    />
                  </label>
                </div>
              ))}
            </div>
          )}

          {/* Desktop Editable Preview Table */}
          {drafts.length > 0 && (
            <div className="hidden sm:block rounded-xl border border-[var(--color-line)] overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--color-cream)] text-[var(--color-muted)]">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Room #</th>
                    <th className="px-2 py-2 text-left font-medium">Floor</th>
                    <th className="px-2 py-2 text-left font-medium">Type</th>
                    <th className="px-2 py-2 text-left font-medium">AC</th>
                    <th className="px-2 py-2 text-left font-medium">Cap</th>
                    <th className="px-2 py-2 text-left font-medium">Amenities</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {drafts.map((d) => (
                    <tr key={d.id}>
                      <td className="px-3 py-1.5 font-semibold">{d.number}</td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={0}
                          value={d.floor}
                          onChange={(e) => updateDraft(d.id, { floor: Number(e.target.value) || 0 })}
                          className="w-12 rounded border border-[var(--color-line)] px-1.5 py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          value={d.type}
                          onChange={(e) => updateDraft(d.id, { type: e.target.value as RoomType })}
                          className="rounded border border-[var(--color-line)] px-1.5 py-1 text-xs"
                        >
                          <option value="single">Single</option>
                          <option value="double">Double</option>
                          <option value="deluxe">Deluxe</option>
                          <option value="suite">Suite</option>
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          value={d.hasAirConditioning ? 'yes' : 'no'}
                          onChange={(e) =>
                            updateDraft(d.id, { hasAirConditioning: e.target.value === 'yes' })
                          }
                          className="rounded border border-[var(--color-line)] px-1.5 py-1 text-xs"
                        >
                          <option value="yes">AC</option>
                          <option value="no">Non-AC</option>
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={1}
                          value={d.capacity}
                          onChange={(e) =>
                            updateDraft(d.id, { capacity: Number(e.target.value) || 1 })
                          }
                          className="w-12 rounded border border-[var(--color-line)] px-1.5 py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={d.amenities}
                          onChange={(e) => updateDraft(d.id, { amenities: e.target.value })}
                          className="w-36 rounded border border-[var(--color-line)] px-1.5 py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeDraft(d.id)}
                          className="text-rose-600 hover:underline"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm text-[var(--color-muted)] hover:bg-[var(--color-cream)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || drafts.length === 0}
              className="rounded-xl bg-[var(--color-accent)] px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? 'Adding…' : `Add ${drafts.length} ${drafts.length === 1 ? unitLabel : `${unitLabel}s`}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
