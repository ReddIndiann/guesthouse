import { useMemo, useState } from 'react'
import { BookingCalendar } from '../components/bookings/BookingCalendar'
import { BookingReceiptDialog } from '../components/bookings/BookingReceiptDialog'
import { EditBookingDialog } from '../components/bookings/EditBookingDialog'
import { NewBookingDialog } from '../components/bookings/NewBookingDialog'
import { CheckoutSettlementModal } from '../components/bookings/CheckoutSettlementModal'
import type { SettlementInput } from '../lib/firestore'
import { Panel } from '../components/ui/Panel'
import { PageHeader } from '../components/ui/PageHeader'
import { useRbac } from '../context/RbacContext'
import { useGuestplace } from '../context/GuestplaceContext'
import { bookingStatusConfig } from '../utils/roomStatus'
import { paymentStatusConfig } from '../utils/bookings'
import { todayISO } from '../utils/dates'
import { formatBookingSchedule } from '../utils/datetime'
import { formatMoney } from '../utils/currency'
import { formatBookingRateLabel } from '../utils/pricing'
import type { Booking, BookingRequest, BookingStatus, WaitlistEntry } from '../types'

type BookingsView = 'list' | 'calendar' | 'waitlist' | 'requests'
type StatusFilter = BookingStatus | 'all'

function openWhatsAppWaitlistAlert(entry: WaitlistEntry, propertyName: string) {
  let phone = (entry.guestPhone || '').replace(/[^0-9]/g, '')
  if (phone.startsWith('0')) {
    phone = '233' + phone.slice(1)
  }
  const dateText =
    entry.checkIn === entry.checkOut ? entry.checkIn : `${entry.checkIn} to ${entry.checkOut}`
  const msg = `Hello ${entry.guestName}! Good news from ${propertyName || 'our front desk'} — a room just opened up for ${dateText}. Would you still like us to reserve it for you?`
  const url = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`
  window.open(url, '_blank')
}

export function BookingsPage() {
  const { can } = useRbac()
  const {
    bookings,
    waitlist,
    bookingRequests,
    matchingWaitlistOpenings,
    settings,
    getGuest,
    getRoom,
    checkIn,
    checkOut,
    cancelBooking,
    markBookingNoShow,
    updatePayment,
    markWaitlistNotified,
    removeWaitlistEntry,
    declineBookingRequest,
  } = useGuestplace()
  const [view, setView] = useState<BookingsView>('list')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [weekStart, setWeekStart] = useState(todayISO())
  const [paymentEdits, setPaymentEdits] = useState<Record<string, string>>({})
  const [receiptBooking, setReceiptBooking] = useState<Booking | null>(null)
  const [editBookingId, setEditBookingId] = useState<string | null>(null)
  const [checkoutBooking, setCheckoutBooking] = useState<Booking | null>(null)
  const [convertingWaitlist, setConvertingWaitlist] = useState<WaitlistEntry | null>(null)
  const [convertingRequest, setConvertingRequest] = useState<BookingRequest | null>(null)
  const [calendarNewCell, setCalendarNewCell] = useState<{ roomId: string; date: string } | null>(null)
  const [newBookingOpen, setNewBookingOpen] = useState(false)

  const inHouseCount = useMemo(
    () => bookings.filter((b) => b.status === 'checked_in').length,
    [bookings],
  )
  const confirmedCount = useMemo(
    () => bookings.filter((b) => b.status === 'confirmed').length,
    [bookings],
  )

  const pendingRequests = useMemo(
    () => bookingRequests.filter((r) => r.status === 'pending'),
    [bookingRequests],
  )

  const activeWaitlist = useMemo(
    () => waitlist.filter((w) => w.status === 'waiting' || w.status === 'notified'),
    [waitlist],
  )

  const openingsByEntryId = useMemo(() => {
    const map = new Map<string, number>()
    for (const match of matchingWaitlistOpenings) {
      map.set(match.entry.id, match.openRooms.length)
    }
    return map
  }, [matchingWaitlistOpenings])

  const handleAlertWaitlistGuest = async (entry: WaitlistEntry) => {
    openWhatsAppWaitlistAlert(entry, settings.name)
    await markWaitlistNotified(entry.id).catch(console.error)
  }

  const editBooking = useMemo(
    () => (editBookingId ? bookings.find((b) => b.id === editBookingId) ?? null : null),
    [bookings, editBookingId],
  )

  const handleConfirmCheckout = async (settlement?: SettlementInput) => {
    if (checkoutBooking) {
      await checkOut(checkoutBooking.id, settlement)
      setCheckoutBooking(null)
    }
  }

  const sorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return [...bookings]
      .filter((b) => statusFilter === 'all' || b.status === statusFilter)
      .filter((b) => {
        if (!q) return true
        const guest = getGuest(b.guestId)
        const room = getRoom(b.roomId)
        return (
          (guest?.name?.toLowerCase().includes(q) ?? false) ||
          (guest?.phone?.toLowerCase().includes(q) ?? false) ||
          (guest?.email?.toLowerCase().includes(q) ?? false) ||
          (room?.number?.toLowerCase().includes(q) ?? false)
        )
      })
      .sort((a, b) => new Date(b.checkIn).getTime() - new Date(a.checkIn).getTime())
  }, [bookings, statusFilter, searchQuery, getGuest, getRoom])

  const handlePaymentSave = async (bookingId: string, totalAmount: number) => {
    const raw = paymentEdits[bookingId]
    const amountPaid = raw === undefined ? undefined : Number(raw)
    if (amountPaid === undefined || Number.isNaN(amountPaid) || amountPaid < 0) return
    if (amountPaid > totalAmount) return
    await updatePayment(bookingId, amountPaid)
    setPaymentEdits((prev) => {
      const next = { ...prev }
      delete next[bookingId]
      return next
    })
  }

  const statusFilters: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'checked_in', label: 'In house' },
    { value: 'checked_out', label: 'Departed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'no_show', label: 'No-show' },
  ]

  return (
    <div>
      <PageHeader title="Reservations" subtitle="Front desk stays, room tape chart, requests, and waitlist" />

      {/* Quick Front-Desk Summary Strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setView('list')
            setStatusFilter('checked_in')
          }}
          className="rounded-xl border border-[var(--color-line)] bg-white p-3.5 text-left hover:border-emerald-300 transition"
        >
          <p className="text-[11px] font-medium text-[var(--color-muted)]">In House</p>
          <p className="mt-1 text-xl font-semibold text-emerald-700">{inHouseCount}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setView('list')
            setStatusFilter('confirmed')
          }}
          className="rounded-xl border border-[var(--color-line)] bg-white p-3.5 text-left hover:border-sky-300 transition"
        >
          <p className="text-[11px] font-medium text-[var(--color-muted)]">Confirmed</p>
          <p className="mt-1 text-xl font-semibold text-sky-700">{confirmedCount}</p>
        </button>
        <button
          type="button"
          onClick={() => setView('requests')}
          className="rounded-xl border border-[var(--color-line)] bg-white p-3.5 text-left hover:border-amber-300 transition"
        >
          <p className="text-[11px] font-medium text-[var(--color-muted)]">Pending Requests</p>
          <p className="mt-1 text-xl font-semibold text-amber-700">{pendingRequests.length}</p>
        </button>
        <button
          type="button"
          onClick={() => setView('waitlist')}
          className="rounded-xl border border-[var(--color-line)] bg-white p-3.5 text-left hover:border-stone-400 transition"
        >
          <p className="text-[11px] font-medium text-[var(--color-muted)]">Waitlist</p>
          <p className="mt-1 text-xl font-semibold text-[var(--color-ink)]">{activeWaitlist.length}</p>
        </button>
      </div>

      {matchingWaitlistOpenings.length > 0 && (
        <Panel className="mb-6 border-emerald-200 bg-emerald-50/80">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-emerald-950">
              Room opening available for {matchingWaitlistOpenings.length} waitlisted{' '}
              {matchingWaitlistOpenings.length === 1 ? 'guest' : 'guests'}
            </h2>
            {view !== 'waitlist' && (
              <button
                type="button"
                onClick={() => setView('waitlist')}
                className="text-xs font-semibold text-emerald-800 hover:underline"
              >
                Open Waitlist →
              </button>
            )}
          </div>
          <ul className="space-y-2">
            {matchingWaitlistOpenings.map(({ entry, openRooms }) => (
              <li
                key={entry.id}
                className="flex flex-col gap-2 rounded-xl border border-emerald-200/80 bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 text-xs sm:text-sm">
                  <p className="font-semibold text-[var(--color-ink)]">
                    {entry.guestName}
                    {entry.status === 'notified' && (
                      <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700 border border-blue-200">
                        Notified
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {entry.checkIn} → {entry.checkOut} · {openRooms.length}{' '}
                    {openRooms.length === 1 ? 'room' : 'rooms'} now free
                    {entry.guestPhone ? ` · ${entry.guestPhone}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAlertWaitlistGuest(entry)}
                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition"
                  >
                    Alert via WhatsApp
                  </button>
                  {can('bookings.create') && (
                    <button
                      type="button"
                      onClick={() => setConvertingWaitlist(entry)}
                      className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-cream)] transition"
                    >
                      Book now
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
        {(['list', 'calendar', 'requests', 'waitlist'] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              view === v
                ? 'bg-[var(--color-accent)] text-white'
                : 'bg-white text-[var(--color-muted)]'
            }`}
          >
            <span>
              {v === 'list'
                ? 'List'
                : v === 'calendar'
                  ? 'Calendar'
                  : v === 'requests'
                    ? 'Requests'
                    : 'Waitlist'}
            </span>
            {v === 'requests' && pendingRequests.length > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  view === 'requests'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {pendingRequests.length}
              </span>
            )}
            {v === 'waitlist' && activeWaitlist.length > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  view === 'waitlist'
                    ? 'bg-white/20 text-white'
                    : matchingWaitlistOpenings.length > 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[var(--color-cream)] text-[var(--color-ink)]'
                }`}
              >
                {activeWaitlist.length}
              </span>
            )}
          </button>
        ))}
        </div>
        {can('bookings.create') && (
          <button
            type="button"
            onClick={() => setNewBookingOpen(true)}
            className="rounded-xl bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 transition shadow-xs"
          >
            + New Booking
          </button>
        )}
      </div>

      {view === 'calendar' ? (
        <BookingCalendar
          weekStart={weekStart}
          onWeekChange={setWeekStart}
          onSelectBooking={(b) => setEditBookingId(b.id)}
          onCreateAtCell={
            can('bookings.create')
              ? (roomId, date) => setCalendarNewCell({ roomId, date })
              : undefined
          }
        />
      ) : view === 'requests' ? (
        pendingRequests.length === 0 ? (
          <Panel className="py-12 text-center">
            <p className="text-lg font-medium text-[var(--color-ink)]">No pending booking requests</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-muted)]">
              Direct reservation requests submitted by guests on your Public Stay Page will appear
              here for front-desk approval.
            </p>
          </Panel>
        ) : (
          <div className="space-y-3 sm:space-y-4">
            {pendingRequests.map((req) => (
              <Panel key={req.id} className="!p-4 sm:!p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-[var(--color-ink)]">{req.guestName}</p>
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        Pending approval
                      </span>
                    </div>
                    <p className="text-sm text-[var(--color-muted)]">
                      {req.checkIn} → {req.checkOut}
                      {req.categoryName ? ` · ${req.categoryName}` : ''}
                      {req.roomNumber ? ` · Unit ${req.roomNumber}` : ''}
                      {req.guestsCount ? ` · ${req.guestsCount} guests` : ''}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">
                      Phone: {req.guestPhone}
                      {req.guestEmail ? ` · Email: ${req.guestEmail}` : ''}
                    </p>
                    {req.notes && (
                      <p className="text-xs text-[var(--color-muted)] italic">“{req.notes}”</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {can('bookings.create') && (
                      <button
                        type="button"
                        onClick={() => setConvertingRequest(req)}
                        className="rounded-lg bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 transition"
                      >
                        Approve &amp; Book
                      </button>
                    )}
                    {can('bookings.cancel') && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Decline booking request from ${req.guestName}?`)) {
                            declineBookingRequest(req.id)
                          }
                        }}
                        className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-rose-700 hover:border-rose-200 transition"
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </div>
              </Panel>
            ))}
          </div>
        )
      ) : view === 'waitlist' ? (
        activeWaitlist.length === 0 ? (
          <Panel className="py-12 text-center">
            <p className="text-lg font-medium text-[var(--color-ink)]">No guests on the waitlist</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-muted)]">
              When dates are fully booked in <strong>+ Book ahead</strong>, you can save the guest’s
              details to the waitlist and alert them automatically if a room opens up or someone
              cancels.
            </p>
          </Panel>
        ) : (
          <div className="space-y-3 sm:space-y-4">
            {activeWaitlist.map((entry) => {
              const openCount = openingsByEntryId.get(entry.id) ?? 0
              return (
                <Panel key={entry.id} className="!p-4 sm:!p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-[var(--color-ink)]">{entry.guestName}</p>
                        {openCount > 0 ? (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            ● {openCount} {openCount === 1 ? 'room' : 'rooms'} now available
                          </span>
                        ) : (
                          <span className="rounded-full bg-[var(--color-cream)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-muted)]">
                            Still full
                          </span>
                        )}
                        {entry.status === 'notified' && (
                          <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                            Alerted
                          </span>
                        )}
                      </div>

                      <p className="text-sm text-[var(--color-muted)]">
                        {entry.checkIn} → {entry.checkOut} ·{' '}
                        {formatBookingRateLabel(entry.rateType, entry.hours)}
                        {entry.preferredRoomNumber ? ` · Prefers Room ${entry.preferredRoomNumber}` : ''}
                        {entry.preferAirConditioning === true
                          ? ' · AC preferred'
                          : entry.preferAirConditioning === false
                            ? ' · Non-AC preferred'
                            : ''}
                      </p>

                      <p className="text-xs text-[var(--color-muted)]">
                        {entry.guestPhone && <span>Phone: {entry.guestPhone}</span>}
                        {entry.guestPhone && entry.guestEmail && <span> · </span>}
                        {entry.guestEmail && <span>Email: {entry.guestEmail}</span>}
                      </p>

                      {entry.notes && (
                        <p className="text-xs text-[var(--color-muted)] italic">“{entry.notes}”</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAlertWaitlistGuest(entry)}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition"
                      >
                        Alert via WhatsApp
                      </button>
                      {openCount > 0 && can('bookings.create') && (
                        <button
                          type="button"
                          onClick={() => setConvertingWaitlist(entry)}
                          className="rounded-lg bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 transition"
                        >
                          Book now
                        </button>
                      )}
                      {(can('bookings.cancel') || can('bookings.create')) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Remove ${entry.guestName} from the waitlist?`)) {
                              removeWaitlistEntry(entry.id)
                            }
                          }}
                          className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-rose-700 hover:border-rose-200 transition"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </Panel>
              )
            })}
          </div>
        )
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <svg
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path strokeLinecap="round" d="M21 21l-4.35-4.35" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search guest name, phone, or room…"
                aria-label="Search reservations"
                className="w-full rounded-xl border border-[var(--color-line)] bg-white py-2 pl-9 pr-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:outline-none"
              />
            </div>

            <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              {statusFilters.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setStatusFilter(f.value)}
                  className={`shrink-0 rounded-full px-3.5 py-2 text-sm transition-colors ${
                    statusFilter === f.value
                      ? 'bg-[var(--color-accent)] text-white'
                      : 'bg-white text-[var(--color-muted)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {sorted.length === 0 ? (
            <Panel className="py-12 text-center">
              <p className="text-lg font-medium text-[var(--color-ink)]">
                {searchQuery.trim() ? 'No matching reservations' : 'No bookings yet'}
              </p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--color-muted)]">
                {searchQuery.trim() ? (
                  <>Try a different guest name, phone number, or room number.</>
                ) : (
                  <>
                    Use <strong>+ Walk-in</strong> or <strong>+ Book ahead</strong> in the menu to
                    create your first reservation.
                  </>
                )}
              </p>
            </Panel>
          ) : (
            <div className="space-y-3 sm:space-y-4">
              {sorted.map((booking) => {
                const guest = getGuest(booking.guestId)
                const room = getRoom(booking.roomId)
                const status = bookingStatusConfig[booking.status]
                const payment = paymentStatusConfig[booking.paymentStatus]
                const paymentValue =
                  paymentEdits[booking.id] ?? String(booking.amountPaid ?? 0)

                return (
                  <Panel key={booking.id} className="!p-4 sm:!p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          <p className="truncate font-medium text-[var(--color-ink)]">
                            {guest?.name ?? '—'}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`}
                          >
                            {status.label}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${payment.className}`}
                          >
                            {payment.label}
                          </span>
                          {booking.isOverstay && (
                            <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800">
                              Overstay
                            </span>
                          )}
                        </div>
                        <p className="mt-1 break-words text-sm text-[var(--color-muted)]">
                          Room {room?.number} · {formatBookingRateLabel(booking.rateType, booking.hours)}{' '}
                          · {formatBookingSchedule(booking)}
                        </p>
                        <p className="mt-1 text-sm font-medium text-[var(--color-ink)]">
                          {formatMoney(booking.totalAmount)}
                          {booking.amountPaid > 0 && booking.paymentStatus !== 'paid' && (
                            <span className="ml-2 font-normal text-[var(--color-muted)]">
                              ({formatMoney(booking.amountPaid)} paid)
                            </span>
                          )}
                        </p>

                        {can('bookings.create') &&
                          (booking.status === 'confirmed' || booking.status === 'checked_in') && (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <label className="text-xs text-[var(--color-muted)]">
                                Paid (₵)
                                <input
                                  type="number"
                                  min={0}
                                  max={booking.totalAmount}
                                  value={paymentValue}
                                  onChange={(e) =>
                                    setPaymentEdits((prev) => ({
                                      ...prev,
                                      [booking.id]: e.target.value,
                                    }))
                                  }
                                  className="ml-2 w-24 rounded-lg border border-[var(--color-line)] px-2 py-1 text-sm"
                                />
                              </label>
                              {paymentEdits[booking.id] !== undefined && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePaymentSave(booking.id, booking.totalAmount)
                                  }
                                  className="rounded-lg bg-[var(--color-accent)] px-3 py-1 text-xs font-medium text-white"
                                >
                                  Save payment
                                </button>
                              )}
                            </div>
                          )}
                      </div>

                      {(can('bookings.checkin') ||
                        can('bookings.cancel') ||
                        can('bookings.checkout') ||
                        can('bookings.update')) && (
                        <div className="flex flex-col gap-2 sm:flex-row sm:shrink-0 md:flex-col lg:flex-row">
                          <button
                            type="button"
                            onClick={() => setReceiptBooking(booking)}
                            className="w-full rounded-lg border border-[var(--color-line)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] active:scale-[0.98] sm:w-auto sm:py-1.5"
                          >
                            Receipt
                          </button>
                          {can('bookings.update') &&
                            (booking.status === 'confirmed' || booking.status === 'checked_in') && (
                              <button
                                type="button"
                                onClick={() => setEditBookingId(booking.id)}
                                className="w-full rounded-lg border border-[var(--color-line)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] active:scale-[0.98] sm:w-auto sm:py-1.5"
                              >
                                Amend
                              </button>
                            )}
                          {booking.status === 'confirmed' && can('bookings.checkin') && (
                            <button
                              type="button"
                              onClick={() => checkIn(booking.id)}
                              className="w-full rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white active:scale-[0.98] sm:w-auto sm:py-1.5"
                            >
                              Check in
                            </button>
                          )}
                          {booking.status === 'confirmed' && can('bookings.cancel') && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm('Mark this booking as a No-Show?')) {
                                    markBookingNoShow(booking.id)
                                  }
                                }}
                                className="w-full rounded-lg px-3 py-2.5 text-sm text-rose-700 hover:bg-rose-50 active:scale-[0.98] sm:w-auto sm:py-1.5"
                              >
                                No-show
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm('Cancel this booking? This cannot be undone.')) {
                                    cancelBooking(booking.id)
                                  }
                                }}
                                className="w-full rounded-lg px-4 py-2.5 text-sm text-[var(--color-muted)] active:scale-[0.98] sm:w-auto sm:py-1.5"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {booking.status === 'checked_in' && can('bookings.checkout') && (
                            <button
                              type="button"
                              onClick={() => setCheckoutBooking(booking)}
                              className="w-full rounded-lg border border-[var(--color-line)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] active:scale-[0.98] sm:w-auto sm:py-1.5"
                            >
                              Check out
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </Panel>
                )
              })}
            </div>
          )}
        </>
      )}

      <BookingReceiptDialog
        booking={receiptBooking}
        open={!!receiptBooking}
        onClose={() => setReceiptBooking(null)}
      />
      <EditBookingDialog
        booking={editBooking}
        open={!!editBooking}
        onClose={() => setEditBookingId(null)}
      />
      <CheckoutSettlementModal
        open={!!checkoutBooking}
        onClose={() => setCheckoutBooking(null)}
        booking={checkoutBooking}
        room={checkoutBooking ? getRoom(checkoutBooking.roomId) || null : null}
        guestName={checkoutBooking ? getGuest(checkoutBooking.guestId)?.name : undefined}
        onConfirmCheckout={handleConfirmCheckout}
      />
      <NewBookingDialog
        open={newBookingOpen || !!convertingWaitlist || !!convertingRequest || !!calendarNewCell}
        onClose={() => {
          setNewBookingOpen(false)
          setConvertingWaitlist(null)
          setConvertingRequest(null)
          setCalendarNewCell(null)
        }}
        preselectedRoomId={calendarNewCell?.roomId}
        initialCheckIn={calendarNewCell?.date}
        initialWaitlistEntry={convertingWaitlist}
        initialBookingRequest={convertingRequest}
      />
    </div>
  )
}
