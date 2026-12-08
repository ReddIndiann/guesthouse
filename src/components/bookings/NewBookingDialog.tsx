import { useEffect, useMemo, useState } from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import { useGuestplace } from '../../context/GuestplaceContext'
import type { BookingRateType, BookingRequest, WaitlistEntry } from '../../types'
import { hasRoomConflict } from '../../utils/bookings'
import { addDaysISO, nightsBetween, todayISO } from '../../utils/dates'
import { computeBookingSlot, nowTimeString } from '../../utils/datetime'
import { formatMoney } from '../../utils/currency'
import {
  calculateBookingTotal,
  formatPropertyRateSummary,
  getHourlyTiers,
  getRateBand,
  RATE_TYPE_LABELS,
  roomHasAirConditioning,
} from '../../utils/pricing'

interface NewBookingDialogProps {
  open: boolean
  onClose: () => void
  preselectedRoomId?: string
  initialCheckIn?: string
  initialWaitlistEntry?: WaitlistEntry | null
  initialBookingRequest?: BookingRequest | null
}

type AcPreference = 'any' | 'ac' | 'non_ac'

export function NewBookingDialog({
  open,
  onClose,
  preselectedRoomId,
  initialCheckIn,
  initialWaitlistEntry,
  initialBookingRequest,
}: NewBookingDialogProps) {
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const {
    rooms,
    bookings,
    settings,
    createBooking,
    addToWaitlist,
    markWaitlistBooked,
    approveBookingRequest,
  } = useGuestplace()

  const isAirbnb = settings.propertyType === 'airbnb'
  const isHotel = settings.propertyType === 'hotel' || settings.propertyType === 'resort'
  const isNightlyModel = isAirbnb || isHotel
  const unitNoun = isAirbnb ? 'unit' : 'room'
  const unitsNoun = isAirbnb ? 'units' : 'rooms'

  const activeRooms = useMemo(
    () => rooms.filter((r) => r.status !== 'maintenance'),
    [rooms],
  )

  const [roomId, setRoomId] = useState(preselectedRoomId ?? '')
  const [floorFilter, setFloorFilter] = useState<number | 'all'>('all')

  const floors = useMemo(
    () => [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b),
    [rooms],
  )
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [idNumber, setIdNumber] = useState('')
  const [rateType, setRateType] = useState<BookingRateType>(isNightlyModel ? 'nightly' : 'full_day')
  const [hours, setHours] = useState(2)
  const [checkIn, setCheckIn] = useState(todayISO())
  const [checkOut, setCheckOut] = useState(addDaysISO(todayISO(), 1))
  const [checkInTime, setCheckInTime] = useState(nowTimeString())
  const [doorCode, setDoorCode] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'momo' | 'card' | 'bank_transfer'>('cash')
  const [momoProvider, setMomoProvider] = useState<'mtn' | 'telecel' | 'at'>('mtn')
  const [paymentReference, setPaymentReference] = useState('')
  const [amountPaid, setAmountPaid] = useState('')
  const [useCustomPrice, setUseCustomPrice] = useState(false)
  const [customPriceText, setCustomPriceText] = useState('')
  const [customPriceReason, setCustomPriceReason] = useState('')
  const [notes, setNotes] = useState('')
  const [manualWaitlist, setManualWaitlist] = useState(false)
  const [acPreference, setAcPreference] = useState<AcPreference>('any')
  const [preferredRoomId, setPreferredRoomId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const isShortStay = rateType === 'two_hours' || rateType === 'per_hour'

  // Reset / hydrate when dialog opens
  useEffect(() => {
    if (!open) return
    setSubmitError(null)
    setManualWaitlist(false)
    setUseCustomPrice(false)
    setCustomPriceText('')
    setCustomPriceReason('')
    setAmountPaid('')
    setPaymentReference('')

    if (initialWaitlistEntry) {
      setName(initialWaitlistEntry.guestName)
      setPhone(initialWaitlistEntry.guestPhone)
      setEmail(initialWaitlistEntry.guestEmail ?? '')
      setIdNumber(initialWaitlistEntry.guestIdNumber ?? '')
      setRateType(initialWaitlistEntry.rateType)
      setHours(initialWaitlistEntry.hours ?? 2)
      setCheckIn(initialWaitlistEntry.checkIn)
      setCheckOut(initialWaitlistEntry.checkOut)
      setCheckInTime(initialWaitlistEntry.checkInTime || nowTimeString())
      setNotes(initialWaitlistEntry.notes ?? '')
      setPreferredRoomId(initialWaitlistEntry.preferredRoomId ?? '')
      setAcPreference(
        initialWaitlistEntry.preferAirConditioning === true
          ? 'ac'
          : initialWaitlistEntry.preferAirConditioning === false
            ? 'non_ac'
            : 'any',
      )
      setRoomId(initialWaitlistEntry.preferredRoomId ?? '')
      return
    }

    if (initialBookingRequest) {
      setName(initialBookingRequest.guestName)
      setPhone(initialBookingRequest.guestPhone)
      setEmail(initialBookingRequest.guestEmail ?? '')
      setIdNumber('')
      setRateType(initialBookingRequest.rateType)
      setCheckIn(initialBookingRequest.checkIn)
      setCheckOut(initialBookingRequest.checkOut)
      setNotes(
        [
          initialBookingRequest.categoryName
            ? `Requested: ${initialBookingRequest.categoryName}`
            : '',
          initialBookingRequest.notes ?? '',
        ]
          .filter(Boolean)
          .join(' · '),
      )
      setRoomId(initialBookingRequest.roomId ?? '')
      return
    }

    const startDate = initialCheckIn || todayISO()
    setRoomId(preselectedRoomId ?? '')
    setRateType(isNightlyModel ? 'nightly' : 'full_day')
    setCheckIn(startDate)
    setCheckOut(addDaysISO(startDate, 1))
    setCheckInTime(nowTimeString())
    setHours(2)
    setAcPreference('any')
    setPreferredRoomId('')
  }, [open, preselectedRoomId, initialCheckIn, initialWaitlistEntry, initialBookingRequest, isNightlyModel])

  useEffect(() => {
    if (isShortStay) {
      setCheckOut(addDaysISO(checkIn, 1))
    } else if (!checkOut || checkOut <= checkIn) {
      setCheckOut(addDaysISO(checkIn, 1))
    }
  }, [rateType, checkIn, isShortStay, checkOut])

  // Compute exact slot for live conflict checking
  const liveSlot = useMemo(() => {
    if (!checkIn) return null
    if (isShortStay) {
      return computeBookingSlot(
        rateType,
        checkIn,
        checkInTime || settings.checkInTime,
        settings,
        rateType === 'per_hour' ? hours : undefined,
      )
    }
    const effectiveOut = checkOut && checkOut > checkIn ? checkOut : addDaysISO(checkIn, 1)
    return {
      checkIn,
      checkOut: effectiveOut,
      checkInTime: settings.checkInTime,
      checkOutTime: settings.checkOutTime,
    }
  }, [checkIn, checkOut, checkInTime, isShortStay, rateType, hours, settings])

  const { freeRooms, bookedRooms } = useMemo(() => {
    if (!liveSlot) return { freeRooms: activeRooms, bookedRooms: [] as typeof activeRooms }
    const free: typeof activeRooms = []
    const booked: typeof activeRooms = []
    for (const r of activeRooms) {
      const conflict = hasRoomConflict(
        bookings,
        r.id,
        liveSlot.checkIn,
        liveSlot.checkOut,
        liveSlot.checkInTime,
        liveSlot.checkOutTime,
      )
      if (conflict) {
        booked.push(r)
      } else {
        free.push(r)
      }
    }
    return { freeRooms: free, bookedRooms: booked }
  }, [activeRooms, bookings, liveSlot])

  const isFullyBooked = activeRooms.length > 0 && freeRooms.length === 0
  const inWaitlistMode = isFullyBooked || manualWaitlist

  // Auto-clear selected room if it becomes booked when dates change, or auto-pick when converting waitlist
  useEffect(() => {
    if (!open || inWaitlistMode) return
    if (roomId && !freeRooms.some((r) => r.id === roomId)) {
      setRoomId('')
    } else if (!roomId && initialWaitlistEntry && freeRooms.length > 0) {
      const preferredMatch = freeRooms.find((r) => {
        if (initialWaitlistEntry.preferredRoomId && r.id !== initialWaitlistEntry.preferredRoomId) {
          return false
        }
        if (
          initialWaitlistEntry.preferAirConditioning !== undefined &&
          roomHasAirConditioning(r) !== initialWaitlistEntry.preferAirConditioning
        ) {
          return false
        }
        return true
      })
      if (preferredMatch) setRoomId(preferredMatch.id)
    }
  }, [open, inWaitlistMode, roomId, freeRooms, initialWaitlistEntry])

  const selectedRoom = activeRooms.find((r) => r.id === roomId)

  useEffect(() => {
    if (selectedRoom) {
      setDoorCode(selectedRoom.doorCode || settings.defaultDoorCode || '')
    }
  }, [selectedRoom, settings.defaultDoorCode])

  const nights = useMemo(() => {
    const effectiveCheckOut = isShortStay ? addDaysISO(checkIn, 1) : checkOut || addDaysISO(checkIn, 1)
    return Math.max(1, nightsBetween(checkIn, effectiveCheckOut))
  }, [checkIn, checkOut, isShortStay])

  const standardTotal = useMemo(() => {
    if (!selectedRoom) return null
    const effectiveCheckOut = isShortStay ? addDaysISO(checkIn, 1) : checkOut || addDaysISO(checkIn, 1)
    return calculateBookingTotal(settings.rates, selectedRoom, rateType, {
      hours: rateType === 'per_hour' ? hours : undefined,
      checkIn,
      checkOut: effectiveCheckOut,
      nights,
      cleaningFee: isAirbnb ? settings.airbnbRates?.cleaningFee : undefined,
      propertySettings: settings,
    })
  }, [selectedRoom, settings, rateType, hours, checkIn, checkOut, nights, isShortStay, isAirbnb])

  const parsedCustomPrice =
    useCustomPrice && customPriceText.trim() !== '' ? Number(customPriceText) : undefined
  const hasValidCustomPrice =
    parsedCustomPrice !== undefined && !Number.isNaN(parsedCustomPrice) && parsedCustomPrice >= 0
  const estimatedTotal = hasValidCustomPrice ? parsedCustomPrice : standardTotal

  const activeHourlyTiers = useMemo(() => {
    const targetRoom = selectedRoom ?? activeRooms[0]
    if (!targetRoom) return []
    return getHourlyTiers(getRateBand(settings.rates, targetRoom))
  }, [selectedRoom, activeRooms, settings.rates])

  const reset = () => {
    setRoomId(preselectedRoomId ?? '')
    setName('')
    setEmail('')
    setPhone('')
    setIdNumber('')
    setPaymentMethod('cash')
    setMomoProvider('mtn')
    setPaymentReference('')
    setAmountPaid('')
    setUseCustomPrice(false)
    setCustomPriceText('')
    setCustomPriceReason('')
    setRateType(isNightlyModel ? 'nightly' : 'full_day')
    setHours(2)
    setDoorCode('')
    setCheckIn(todayISO())
    setCheckOut(addDaysISO(todayISO(), 1))
    setNotes('')
    setManualWaitlist(false)
    setAcPreference('any')
    setPreferredRoomId('')
    setSubmitError(null)
  }

  const handleSubmit = async () => {
    if (!name.trim() || !checkIn || !liveSlot) return

    if (rateType === 'per_hour' && (hours < 1 || hours > 23)) {
      setSubmitError('Enter between 1 and 23 hours')
      return
    }

    if (inWaitlistMode) {
      if (!phone.trim() && !email.trim()) {
        setSubmitError('Please enter a phone number or email so you can alert this guest if a room opens up')
        return
      }

      setSubmitting(true)
      setSubmitError(null)
      try {
        const preferredRoom = preferredRoomId
          ? activeRooms.find((r) => r.id === preferredRoomId)
          : undefined
        await addToWaitlist({
          guestName: name.trim(),
          guestPhone: phone.trim(),
          guestEmail: email.trim() || undefined,
          guestIdNumber: idNumber.trim() || undefined,
          checkIn: liveSlot.checkIn,
          checkOut: liveSlot.checkOut,
          checkInTime: liveSlot.checkInTime,
          checkOutTime: liveSlot.checkOutTime,
          rateType,
          hours: rateType === 'per_hour' ? hours : undefined,
          preferredRoomId: preferredRoom?.id,
          preferredRoomNumber: preferredRoom?.number,
          preferAirConditioning:
            acPreference === 'ac' ? true : acPreference === 'non_ac' ? false : undefined,
          notes: notes.trim() || undefined,
        })
        reset()
        onClose()
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : 'Failed to save to waitlist')
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (!roomId) return
    const effectiveCheckOut = isShortStay ? addDaysISO(checkIn, 1) : checkOut
    if (!effectiveCheckOut || effectiveCheckOut <= checkIn) {
      setSubmitError('Check-out must be after check-in')
      return
    }
    if (useCustomPrice) {
      if (!hasValidCustomPrice) {
        setSubmitError('Enter a valid adjusted price')
        return
      }
      if (parsedCustomPrice !== standardTotal && !customPriceReason.trim()) {
        setSubmitError('Please add a short reason for the adjusted price')
        return
      }
    }

    const paidNum = amountPaid ? Number(amountPaid) : 0
    if (Number.isNaN(paidNum) || paidNum < 0) {
      setSubmitError('Invalid advance payment amount')
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    try {
      const bookingId = await createBooking({
        roomId,
        checkIn: liveSlot.checkIn,
        checkOut: liveSlot.checkOut,
        checkInTime: liveSlot.checkInTime,
        checkOutTime: liveSlot.checkOutTime,
        rateType,
        hours: rateType === 'per_hour' ? hours : undefined,
        nights: (rateType === 'nightly' || rateType === 'full_day') ? nights : undefined,
        cleaningFee: isAirbnb ? (settings.airbnbRates?.cleaningFee ?? 0) : undefined,
        doorCode: doorCode.trim() || undefined,
        customPriceOverride:
          useCustomPrice && hasValidCustomPrice && parsedCustomPrice !== standardTotal
            ? parsedCustomPrice
            : undefined,
        customPriceReason:
          useCustomPrice && hasValidCustomPrice && parsedCustomPrice !== standardTotal
            ? customPriceReason.trim()
            : undefined,
        amountPaid: paidNum,
        paymentMethod: paidNum > 0 ? paymentMethod : undefined,
        momoProvider: paidNum > 0 && paymentMethod === 'momo' ? momoProvider : undefined,
        paymentReference: paymentReference.trim() || undefined,
        notes: notes || undefined,
        guest: {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          idNumber: idNumber.trim() || undefined,
        },
      })

      if (initialWaitlistEntry) {
        await markWaitlistBooked(initialWaitlistEntry.id, bookingId).catch(console.error)
      }
      if (initialBookingRequest) {
        await approveBookingRequest(initialBookingRequest.id, bookingId).catch(console.error)
      }

      reset()
      onClose()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create booking')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} fullScreen={fullScreen} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, pb: 0 }}>
        {inWaitlistMode
          ? 'Add Guest to Waitlist'
          : initialWaitlistEntry
            ? 'Convert Waitlist to Booking'
            : isAirbnb
              ? 'New Apartment / Unit Booking'
              : isHotel
                ? 'New Hotel Room Reservation'
                : 'New booking'}
      </DialogTitle>
      <DialogContent className="flex flex-col gap-4 pt-4">
        {/* Step 1: Stay type & dates FIRST so availability is checked live */}
        {isNightlyModel ? (
          <FormControl fullWidth required size="small">
            <InputLabel>Stay type</InputLabel>
            <Select
              label="Stay type"
              value={rateType}
              onChange={(e) => setRateType(e.target.value as BookingRateType)}
            >
              {(['nightly', 'full_day'] as BookingRateType[]).map((type) => (
                <MenuItem key={type} value={type}>
                  {RATE_TYPE_LABELS[type]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        ) : (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--color-muted)]">
              Stay duration *
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setRateType('full_day')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  rateType === 'full_day'
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
                    : 'border-[var(--color-line)] bg-white text-[var(--color-ink)] hover:border-[var(--color-accent)]'
                }`}
              >
                Full day / Overnight
              </button>
              {activeHourlyTiers.map((tier) => {
                const selected = rateType === 'per_hour' && hours === tier.hours
                return (
                  <button
                    key={tier.hours}
                    type="button"
                    onClick={() => {
                      setRateType('per_hour')
                      setHours(tier.hours)
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      selected
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
                        : 'border-[var(--color-line)] bg-white text-[var(--color-ink)] hover:border-[var(--color-accent)]'
                    }`}
                  >
                    {tier.hours}h{tier.label ? ` (${tier.label})` : ''}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {rateType === 'per_hour' && (
          <div className="space-y-2">
            {activeHourlyTiers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {activeHourlyTiers.map((tier) => (
                  <button
                    key={tier.hours}
                    type="button"
                    onClick={() => setHours(tier.hours)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      hours === tier.hours
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
                        : 'border-[var(--color-line)] bg-white text-[var(--color-ink)] hover:border-[var(--color-accent)]'
                    }`}
                  >
                    {tier.hours}h{tier.label ? ` · ${tier.label}` : ''} ({formatMoney(tier.price)})
                  </button>
                ))}
              </div>
            )}
            <TextField
              label="Hours (1–23)"
              type="number"
              value={hours}
              onChange={(e) => setHours(Math.max(1, Math.min(23, Number(e.target.value) || 1)))}
              slotProps={{ htmlInput: { min: 1, max: 23 } }}
              required
              fullWidth
              size="small"
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
          <TextField
            label={isShortStay ? 'Date' : 'Check-in'}
            type="date"
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            required
            fullWidth
            size="small"
          />
          {isShortStay ? (
            <TextField
              label="Start time"
              type="time"
              value={checkInTime}
              onChange={(e) => setCheckInTime(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              required
              fullWidth
              size="small"
            />
          ) : (
            <TextField
              label="Check-out"
              type="date"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              required
              fullWidth
              size="small"
            />
          )}
        </div>

        {/* Live Availability Indicator */}
        {activeRooms.length > 0 && (
          <div
            className={`rounded-xl border px-3 py-2.5 text-xs ${
              isFullyBooked
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                {isFullyBooked
                  ? `Fully booked for these dates (0 of ${activeRooms.length} ${unitsNoun} free)`
                  : `✓ ${freeRooms.length} of ${activeRooms.length} ${unitsNoun} available for this slot`}
              </span>
              {!isFullyBooked && (
                <button
                  type="button"
                  onClick={() => setManualWaitlist((v) => !v)}
                  className="shrink-0 font-semibold underline"
                >
                  {manualWaitlist ? 'Book open room' : 'Join waitlist'}
                </button>
              )}
            </div>
            {inWaitlistMode && (
              <p className="mt-1 text-[11px] opacity-90">
                Save the guest’s details below. You’ll get an alert with 1-click WhatsApp outreach
                if a room opens up or someone cancels.
              </p>
            )}
          </div>
        )}

        {/* Room Picker OR Waitlist Preferences */}
        {inWaitlistMode ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormControl fullWidth size="small">
              <InputLabel>AC Preference</InputLabel>
              <Select
                label="AC Preference"
                value={acPreference}
                onChange={(e) => setAcPreference(e.target.value as AcPreference)}
              >
                <MenuItem value="any">Any {unitNoun}</MenuItem>
                <MenuItem value="ac">Air conditioned (AC)</MenuItem>
                <MenuItem value="non_ac">Non-AC (Fan)</MenuItem>
              </Select>
            </FormControl>

            <FormControl fullWidth size="small">
              <InputLabel>Specific {unitNoun} (optional)</InputLabel>
              <Select
                label={`Specific ${unitNoun} (optional)`}
                value={preferredRoomId}
                onChange={(e) => setPreferredRoomId(e.target.value)}
              >
                <MenuItem value="">Any available {unitNoun}</MenuItem>
                {activeRooms.map((room) => (
                  <MenuItem key={room.id} value={room.id}>
                    {isAirbnb ? `Unit ${room.number}` : `Room ${room.number}`} —{' '}
                    {roomHasAirConditioning(room) ? 'AC' : 'Non-AC'}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </div>
        ) : (
          <>
            {floors.length > 1 && (
              <FormControl fullWidth size="small">
                <InputLabel>Floor</InputLabel>
                <Select
                  label="Floor"
                  value={floorFilter}
                  onChange={(e) => {
                    const val = e.target.value as number | 'all'
                    setFloorFilter(val)
                    setRoomId('')
                  }}
                >
                  <MenuItem value="all">All floors</MenuItem>
                  {floors.map((f) => (
                    <MenuItem key={f} value={f}>
                      Floor {f}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <FormControl fullWidth required size="small">
              <InputLabel>{isAirbnb ? 'Unit / Apartment' : 'Room'}</InputLabel>
              <Select
                label={isAirbnb ? 'Unit / Apartment' : 'Room'}
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
              >
                {freeRooms
                  .filter((r) => floorFilter === 'all' || r.floor === floorFilter)
                  .map((room) => (
                  <MenuItem key={room.id} value={room.id}>
                    {isAirbnb ? `Unit ${room.number}` : `Room ${room.number}`} —{' '}
                    {roomHasAirConditioning(room) ? 'AC' : 'Non-AC'} ({room.type})
                  </MenuItem>
                ))}
                {bookedRooms
                  .filter((r) => floorFilter === 'all' || r.floor === floorFilter)
                  .map((room) => (
                  <MenuItem key={room.id} value={room.id} disabled>
                    {isAirbnb ? `Unit ${room.number}` : `Room ${room.number}`} — Booked for these
                    dates
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {selectedRoom && (
              <div className="rounded-lg bg-[var(--color-cream)] px-3 py-2 text-xs text-[var(--color-muted)] space-y-0.5">
                <p className="font-medium text-[var(--color-ink)]">
                  {formatPropertyRateSummary(settings, selectedRoom)}
                </p>
                {selectedRoom.conditionNotes && (
                  <p className="text-[11px] text-amber-800">{selectedRoom.conditionNotes}</p>
                )}
              </div>
            )}
          </>
        )}

        {/* Guest Details */}
        <TextField
          label="Guest name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          fullWidth
          size="small"
        />
        <TextField
          label={inWaitlistMode ? 'Phone (WhatsApp — for opening alert)' : 'Phone (WhatsApp enabled)'}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required={inWaitlistMode && !email.trim()}
          fullWidth
          size="small"
        />
        <TextField
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          fullWidth
          size="small"
        />

        {!inWaitlistMode && isAirbnb && (
          <TextField
            label="Self Check-in Door / Keybox PIN"
            value={doorCode}
            onChange={(e) => setDoorCode(e.target.value)}
            placeholder="e.g. 4829# or Lockbox 1234"
            fullWidth
            size="small"
            helperText="Included on guest folio & receipt for keyless check-in"
          />
        )}

        <TextField
          label="Ghana Card / National ID (Optional)"
          value={idNumber}
          onChange={(e) => setIdNumber(e.target.value)}
          fullWidth
          size="small"
        />

        {/* Pricing & Deposit (only when booking an open room) */}
        {!inWaitlistMode && selectedRoom && (
          <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-3 space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between items-center text-sm font-semibold text-[var(--color-ink)]">
                <span>Total:</span>
                <span>{formatMoney(estimatedTotal ?? 0)}</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                {useCustomPrice && hasValidCustomPrice && parsedCustomPrice !== standardTotal ? (
                  <span className="font-medium text-amber-800">
                    Adjusted from {formatMoney(standardTotal ?? 0)} · logged
                  </span>
                ) : (
                  <span className="text-[var(--color-muted)]">Standard rate</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const next = !useCustomPrice
                    setUseCustomPrice(next)
                    if (next && !customPriceText && standardTotal !== null) {
                      setCustomPriceText(String(standardTotal))
                    }
                  }}
                  className="font-medium text-[var(--color-accent)] hover:underline"
                >
                  {useCustomPrice ? 'Reset rate' : 'Adjust price'}
                </button>
              </div>
            </div>

            {useCustomPrice && (
              <div className="space-y-2 border-t border-[var(--color-line)] pt-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[var(--color-muted)]">₵</span>
                  <input
                    type="number"
                    min={0}
                    value={customPriceText}
                    onChange={(e) => setCustomPriceText(e.target.value)}
                    placeholder={String(standardTotal ?? 0)}
                    className="w-full rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-sm font-semibold"
                  />
                </div>
                <input
                  type="text"
                  value={customPriceReason}
                  onChange={(e) => setCustomPriceReason(e.target.value)}
                  placeholder="Reason (e.g. Regular guest, Corporate rate)"
                  className="w-full rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="flex flex-wrap gap-1">
                  {['Regular guest', 'Negotiated rate', 'Room condition', 'Manager discount'].map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCustomPriceReason(preset)}
                        className="rounded-full border border-[var(--color-line)] bg-white px-2 py-0.5 text-[10px] text-[var(--color-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-ink)]"
                      >
                        {preset}
                      </button>
                    ),
                  )}
                </div>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-[var(--color-line)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-muted)]">
                  Payment Timing
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAmountPaid(String(estimatedTotal ?? ''))}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      estimatedTotal != null &&
                      estimatedTotal > 0 &&
                      Number(amountPaid) >= estimatedTotal
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-[var(--color-line)] bg-white text-[var(--color-muted)]'
                    }`}
                  >
                    Pay Now (Full)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmountPaid('')}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      !amountPaid || Number(amountPaid) === 0
                        ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
                        : 'border-[var(--color-line)] bg-white text-[var(--color-muted)]'
                    }`}
                  >
                    Pay Later
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-[var(--color-muted)]">
                Payment timing depends on your property’s policy (upfront before check-in, partial deposit, or pay at check-out).
              </p>
              <span className="block text-xs font-medium text-[var(--color-muted)]">
                Advance Deposit / Amount Paid Now (Optional)
              </span>
              <div className="flex items-center gap-2">
                <span className="text-sm text-[var(--color-muted)]">₵</span>
                <input
                  type="number"
                  min={0}
                  max={estimatedTotal ?? undefined}
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-[var(--color-line)] bg-white px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            {Number(amountPaid) > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--color-line)]">
                <span className="text-xs font-semibold uppercase text-[var(--color-muted)]">
                  Payment Method
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'cash', label: 'Cash' },
                    { id: 'momo', label: 'MoMo' },
                    { id: 'card', label: 'Card' },
                    { id: 'bank_transfer', label: 'Bank' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as 'cash' | 'momo' | 'card' | 'bank_transfer')}
                      className={`rounded-lg border py-1.5 text-xs font-medium ${
                        paymentMethod === m.id
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                          : 'border-[var(--color-line)] bg-white text-[var(--color-ink)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'momo' && (
                  <div className="space-y-2 rounded-lg bg-white p-2 border border-[var(--color-line)]">
                    <div className="flex gap-1.5">
                      {[
                        { id: 'mtn', label: 'MTN' },
                        { id: 'telecel', label: 'Telecel' },
                        { id: 'at', label: 'AT' },
                      ].map((prov) => (
                        <button
                          key={prov.id}
                          type="button"
                          onClick={() => setMomoProvider(prov.id as 'mtn' | 'telecel' | 'at')}
                          className={`flex-1 rounded py-1 text-xs font-medium border ${
                            momoProvider === prov.id
                              ? 'border-amber-500 bg-amber-50 text-amber-900'
                              : 'border-[var(--color-line)] text-[var(--color-muted)]'
                          }`}
                        >
                          {prov.label}
                        </button>
                      ))}
                    </div>
                    <input
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="MoMo Transaction Reference"
                      className="w-full rounded border border-[var(--color-line)] bg-[var(--color-cream)] px-2.5 py-1 text-xs"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <TextField
          label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          multiline
          rows={2}
          fullWidth
          size="small"
        />
        {submitError && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{submitError}</p>
        )}
      </DialogContent>
      <DialogActions
        sx={{
          px: { xs: 2, sm: 3 },
          pb: { xs: 2, sm: 3 },
          flexDirection: { xs: 'column-reverse', sm: 'row' },
          gap: 1,
          '& > button': { width: { xs: '100%', sm: 'auto' }, m: '0 !important' },
        }}
      >
        <Button onClick={onClose} color="inherit" size="large">
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={
            !name.trim() ||
            !checkIn ||
            (!inWaitlistMode && (!roomId || (!isShortStay && !checkOut) || freeRooms.length === 0)) ||
            submitting
          }
          size="large"
        >
          {submitting
            ? inWaitlistMode
              ? 'Saving…'
              : 'Booking…'
            : inWaitlistMode
              ? 'Save to Waitlist'
              : 'Book'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
