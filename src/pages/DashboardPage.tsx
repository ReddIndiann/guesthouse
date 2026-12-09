import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookingReceiptDialog } from '../components/bookings/BookingReceiptDialog'
import { Panel } from '../components/ui/Panel'
import { PageHeader } from '../components/ui/PageHeader'
import { StatCard } from '../components/dashboard/StatCard'
import { SetupChecklist } from '../components/dashboard/SetupChecklist'
import { CheckoutSettlementModal } from '../components/bookings/CheckoutSettlementModal'
import { useRbac } from '../context/RbacContext'
import { useGuestplace } from '../context/GuestplaceContext'
import type { SettlementInput } from '../lib/firestore'
import { bookingStatusConfig } from '../utils/roomStatus'
import { isToday } from '../utils/dates'
import { formatMoney } from '../utils/currency'
import { isBookingEndingSoon, formatBookingSchedule } from '../utils/datetime'
import { buildTodayCashReport, rateTypeReportLabel } from '../utils/reports'
import type { Booking, BookingRateType } from '../types'

export function DashboardPage() {
  const { can } = useRbac()
  const {
    rooms,
    bookings,
    matchingWaitlistOpenings,
    getGuest,
    getRoom,
    markRoomReady,
    checkIn,
    checkOut,
    markWaitlistNotified,
    settings,
  } = useGuestplace()
  const [checkingInId, setCheckingInId] = useState<string | null>(null)
  const [receiptBooking, setReceiptBooking] = useState<Booking | null>(null)
  const [checkoutBooking, setCheckoutBooking] = useState<Booking | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const isAirbnb = settings.propertyType === 'airbnb'
  const unitLabel = isAirbnb ? 'unit' : 'room'
  const unitsLabel = isAirbnb ? 'units' : 'rooms'
  const UnitLabel = isAirbnb ? 'Unit' : 'Room'

  const occupied = rooms.filter((r) => r.status === 'occupied').length
  const available = rooms.filter((r) => r.status === 'available').length
  const cleaningRooms = rooms.filter((r) => r.status === 'cleaning')
  const occupancyRate = rooms.length > 0 ? Math.round((occupied / rooms.length) * 100) : 0

  const todayCheckIns = bookings.filter(
    (b) => isToday(b.checkIn) && (b.status === 'confirmed' || b.status === 'checked_in'),
  )
  const todayCheckOuts = bookings.filter(
    (b) => isToday(b.checkOut) && b.status === 'checked_in',
  )
  const todayISOStr = new Date().toISOString().split('T')[0]
  const upcomingReservations = bookings
    .filter((b) => b.checkIn > todayISOStr && b.status === 'confirmed')
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
    .slice(0, 5)
  const endingSoon = bookings.filter(
    (b) => b.status === 'checked_in' && isBookingEndingSoon(b, 45),
  )

  const cashReport = useMemo(
    () =>
      buildTodayCashReport(
        bookings,
        (id) => getGuest(id)?.name ?? '—',
        (id) => getRoom(id)?.number ?? '—',
      ),
    [bookings, getGuest, getRoom],
  )

  const rateTypes: BookingRateType[] = ['nightly', 'full_day', 'two_hours', 'per_hour']

  const handleQuickCheckIn = async (bookingId: string) => {
    setActionError(null)
    setCheckingInId(bookingId)
    try {
      await checkIn(bookingId)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to check in guest')
    } finally {
      setCheckingInId(null)
    }
  }

  const handleConfirmCheckout = async (settlement?: SettlementInput) => {
    if (!checkoutBooking) return
    setActionError(null)
    try {
      await checkOut(checkoutBooking.id, settlement)
      setCheckoutBooking(null)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to check out guest')
    }
  }

  return (
    <div>
      <PageHeader
        title="Today"
        subtitle={settings.name || 'A quick look at today’s front desk'}
      />

      {actionError && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </div>
      )}

      <SetupChecklist />

      <div className="mb-6 grid grid-cols-2 gap-2 sm:mb-8 sm:gap-3 md:grid-cols-4 lg:mb-10">
        <StatCard label="Occupancy" value={`${occupancyRate}%`} hint={`${occupied} of ${rooms.length} ${unitsLabel}`} />
        <StatCard label="Free" value={available} hint="Ready now" />
        <StatCard label="Arriving" value={todayCheckIns.length} hint="Check-ins today" />
        <StatCard
          label="Today's cash"
          value={formatMoney(cashReport.totalCollected)}
          hint={`${formatMoney(cashReport.outstanding)} still due`}
        />
      </div>

      {matchingWaitlistOpenings.length > 0 && can('bookings.view') && (
        <Panel className="mb-6 border-emerald-200 bg-emerald-50/80">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-emerald-950">
              Waitlist opening alert ({matchingWaitlistOpenings.length})
            </h2>
            <Link to="/bookings" className="text-xs font-semibold text-emerald-800 hover:underline">
              Manage waitlist →
            </Link>
          </div>
          <ul className="space-y-2">
            {matchingWaitlistOpenings.slice(0, 3).map(({ entry, openRooms }) => {
              const handleAlert = () => {
                let phone = (entry.guestPhone || '').replace(/[^0-9]/g, '')
                if (phone.startsWith('0')) phone = '233' + phone.slice(1)
                const dateText =
                  entry.checkIn === entry.checkOut
                    ? entry.checkIn
                    : `${entry.checkIn} to ${entry.checkOut}`
                const msg = `Hello ${entry.guestName}! Good news from ${settings.name || 'our front desk'} — a room just opened up for ${dateText}. Would you still like us to reserve it for you?`
                const url = phone
                  ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
                  : `https://wa.me/?text=${encodeURIComponent(msg)}`
                window.open(url, '_blank')
                markWaitlistNotified(entry.id).catch(console.error)
              }
              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm text-emerald-950"
                >
                  <span>
                    <strong>{entry.guestName}</strong> · {entry.checkIn} → {entry.checkOut} ·{' '}
                    {openRooms.length} {openRooms.length === 1 ? unitLabel : unitsLabel} now free
                  </span>
                  <button
                    type="button"
                    onClick={handleAlert}
                    className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 transition"
                  >
                    Alert via WhatsApp
                  </button>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      {endingSoon.length > 0 && (
        <Panel className="mb-6 border-amber-200 bg-amber-50/80">
          <h2 className="mb-2 text-sm font-medium text-amber-900">Ending soon</h2>
          <ul className="space-y-2">
            {endingSoon.map((booking) => {
              const guest = getGuest(booking.guestId)
              const room = getRoom(booking.roomId)
              return (
                <li
                  key={booking.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm text-amber-900"
                >
                  <span>
                    {UnitLabel} {room?.number} · {guest?.name} · {formatBookingSchedule(booking)}
                  </span>
                  {can('bookings.checkout') && (
                    <button
                      type="button"
                      onClick={() => setCheckoutBooking(booking)}
                      className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100 transition"
                    >
                      Check out
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      <Panel className="mb-6">
        <h2 className="mb-3 text-sm font-medium text-[var(--color-ink)]">Today's cash report</h2>
        <div className="mb-4 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-lg bg-[var(--color-cream)] px-2 py-3">
            <p className="text-xs text-[var(--color-muted)]">Billed</p>
            <p className="text-sm font-semibold">{formatMoney(cashReport.totalBilled)}</p>
          </div>
          <div className="rounded-lg bg-emerald-50 px-2 py-3">
            <p className="text-xs text-emerald-800">Collected</p>
            <p className="text-sm font-semibold text-emerald-900">
              {formatMoney(cashReport.totalCollected)}
            </p>
          </div>
          <div className="rounded-lg bg-rose-50 px-2 py-3">
            <p className="text-xs text-rose-800">Due</p>
            <p className="text-sm font-semibold text-rose-900">
              {formatMoney(cashReport.outstanding)}
            </p>
          </div>
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {rateTypes.map((type) => {
            const row = cashReport.byRateType[type]
            if (row.count === 0) return null
            return (
              <span
                key={type}
                className="rounded-full bg-[var(--color-cream)] px-3 py-1 text-xs text-[var(--color-muted)]"
              >
                {rateTypeReportLabel(type)}: {row.count} · {formatMoney(row.collected)} collected
              </span>
            )
          })}
        </div>

      </Panel>

      {cleaningRooms.length > 0 && can('rooms.updateStatus') && (
        <Panel className="mb-6">
          <h2 className="mb-3 text-sm font-medium text-[var(--color-ink)]">Housekeeping</h2>
          <p className="mb-3 text-sm text-[var(--color-muted)]">
            {cleaningRooms.length} {cleaningRooms.length !== 1 ? unitsLabel : unitLabel} need to be marked ready.
          </p>
          <ul className="flex flex-wrap gap-2">
            {cleaningRooms.map((room) => (
              <li key={room.id}>
                <button
                  type="button"
                  onClick={() => markRoomReady(room.id)}
                  className="rounded-lg border border-[var(--color-line)] bg-white px-4 py-2 text-sm font-medium hover:bg-[var(--color-cream)] transition"
                >
                  {UnitLabel} {room.number} · Mark ready
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <Panel>
          <div className="mb-3 flex items-start justify-between sm:mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--color-ink)]">Today's Arrivals</h2>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 border border-emerald-200">
                  Today Only
                </span>
              </div>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">
                Check-ins arriving or in-house today
              </p>
            </div>
            <span className="text-xs font-semibold text-[var(--color-muted)] bg-[var(--color-cream)] px-2 py-0.5 rounded-md">
              {todayCheckIns.length}
            </span>
          </div>

          {todayCheckIns.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)] py-2">No arrivals scheduled for today.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-line)]">
              {todayCheckIns.map((booking) => {
                const guest = getGuest(booking.guestId)
                const room = getRoom(booking.roomId)
                const status = bookingStatusConfig[booking.status]
                return (
                  <li
                    key={booking.id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 min-[400px]:flex-row min-[400px]:items-center min-[400px]:justify-between min-[400px]:gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--color-ink)]">{guest?.name}</p>
                      <p className="text-xs text-[var(--color-muted)] sm:text-sm">
                        {UnitLabel} {room?.number} · {formatBookingSchedule(booking)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {booking.status === 'confirmed' && can('bookings.checkin') ? (
                        <button
                          type="button"
                          disabled={checkingInId === booking.id}
                          onClick={() => handleQuickCheckIn(booking.id)}
                          className="rounded-lg bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 transition"
                        >
                          {checkingInId === booking.id ? 'Checking in…' : 'Check in'}
                        </button>
                      ) : (
                        <span
                          className={`w-fit shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`}
                        >
                          {status.label}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setReceiptBooking(booking)}
                        className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-cream)] transition"
                      >
                        Receipt
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        <Panel>
          <div className="mb-3 flex items-start justify-between sm:mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--color-ink)]">Today's Departures</h2>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
                  Today Only
                </span>
              </div>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">
                Check-outs and room turnovers due today
              </p>
            </div>
            <span className="text-xs font-semibold text-[var(--color-muted)] bg-[var(--color-cream)] px-2 py-0.5 rounded-md">
              {todayCheckOuts.length}
            </span>
          </div>

          {todayCheckOuts.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)] py-2">No departures scheduled for today.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-line)]">
              {todayCheckOuts.map((booking) => {
                const guest = getGuest(booking.guestId)
                const room = getRoom(booking.roomId)
                const balance = Math.max(0, booking.totalAmount - (booking.amountPaid || 0))
                return (
                  <li
                    key={booking.id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 min-[400px]:flex-row min-[400px]:items-center min-[400px]:justify-between min-[400px]:gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--color-ink)]">{guest?.name}</p>
                      <p className="text-xs text-[var(--color-muted)] sm:text-sm">
                        {UnitLabel} {room?.number} · {formatBookingSchedule(booking)}
                        {balance > 0 && (
                          <span className="ml-1.5 font-medium text-rose-700">
                            · {formatMoney(balance)} due
                          </span>
                        )}
                      </p>
                    </div>
                    {can('bookings.checkout') && (
                      <button
                        type="button"
                        onClick={() => setCheckoutBooking(booking)}
                        className="w-fit shrink-0 rounded-lg border border-[var(--color-line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-cream)] transition"
                      >
                        Check out
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>

      {/* Helpful navigation hint */}
      <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-[var(--color-muted)] px-1">
        <span>Arrivals & Departures reflect today's front-desk schedule only.</span>
        <Link to="/bookings" className="font-medium text-[var(--color-accent)] hover:underline flex items-center gap-1">
          <span>View Tomorrow & Upcoming Calendar</span>
          <span>→</span>
        </Link>
      </div>

      {upcomingReservations.length > 0 && (
        <Panel className="mt-4 sm:mt-6">
          <div className="mb-3 flex items-center justify-between sm:mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-ink)]">Upcoming Reservations (Tomorrow & Later)</h2>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">Advance bookings scheduled for future dates</p>
            </div>
            <Link to="/bookings" className="text-xs font-semibold text-[var(--color-accent)] hover:underline">
              View All Calendar →
            </Link>
          </div>
          <ul className="divide-y divide-[var(--color-line)]">
            {upcomingReservations.map((booking) => {
              const guest = getGuest(booking.guestId)
              const room = getRoom(booking.roomId)
              return (
                <li key={booking.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="truncate font-medium text-[var(--color-ink)]">{guest?.name}</p>
                  <p className="text-xs text-[var(--color-muted)] sm:text-sm">
                    {UnitLabel} {room?.number} · {formatBookingSchedule(booking)}
                  </p>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      <CheckoutSettlementModal
        open={Boolean(checkoutBooking)}
        onClose={() => setCheckoutBooking(null)}
        booking={checkoutBooking}
        room={checkoutBooking ? getRoom(checkoutBooking.roomId) ?? null : null}
        guestName={checkoutBooking ? getGuest(checkoutBooking.guestId)?.name : undefined}
        onConfirmCheckout={handleConfirmCheckout}
      />
      <BookingReceiptDialog
        booking={receiptBooking}
        open={Boolean(receiptBooking)}
        onClose={() => setReceiptBooking(null)}
      />
    </div>
  )
}
