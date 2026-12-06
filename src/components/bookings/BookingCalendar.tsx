import { useMemo, useState } from 'react'
import { useGuestplace } from '../../context/GuestplaceContext'
import {
  addDaysISO,
  formatShortDate,
  formatWeekday,
  getWeekDates,
  isDateInRange,
  todayISO,
} from '../../utils/dates'
import { formatTime12 } from '../../utils/datetime'
import type { Booking } from '../../types'

interface BookingCalendarProps {
  weekStart?: string
  onWeekChange?: (start: string) => void
  onSelectBooking?: (booking: Booking) => void
  onCreateAtCell?: (roomId: string, date: string) => void
}

type CalendarSpan = 7 | 14 | 30

function bookingsForCell(bookings: Booking[], roomId: string, date: string): Booking[] {
  return bookings.filter((b) => {
    if (b.roomId !== roomId) return false
    if (b.status !== 'confirmed' && b.status !== 'checked_in') return false
    if (b.checkIn === b.checkOut) {
      return b.checkIn === date
    }
    return isDateInRange(date, b.checkIn, b.checkOut)
  })
}

export function BookingCalendar({
  weekStart,
  onWeekChange,
  onSelectBooking,
  onCreateAtCell,
}: BookingCalendarProps) {
  const { rooms, bookings, settings, getGuest } = useGuestplace()
  const [span, setSpan] = useState<CalendarSpan>(7)
  const start = weekStart ?? todayISO()
  const today = todayISO()
  const dates = useMemo(() => getWeekDates(start, span), [start, span])
  const isAirbnb = settings.propertyType === 'airbnb'

  const sortedRooms = useMemo(
    () => [...rooms].sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true })),
    [rooms],
  )

  if (rooms.length === 0) {
    return (
      <p className="rounded-2xl bg-white p-8 text-center text-sm text-[var(--color-muted)] shadow-[0_1px_2px_rgba(26,24,20,0.04)]">
        Add {isAirbnb ? 'units' : 'rooms'} to see the calendar.
      </p>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-white shadow-[0_1px_2px_rgba(26,24,20,0.04)]">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-[var(--color-line)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onWeekChange?.(addDaysISO(start, -span))}
            className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-cream)]"
          >
            ← Prev
          </button>
          <button
            type="button"
            onClick={() => onWeekChange?.(today)}
            className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => onWeekChange?.(addDaysISO(start, span))}
            className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-cream)]"
          >
            Next →
          </button>
          <span className="ml-2 text-xs font-semibold text-[var(--color-ink)] sm:text-sm">
            {formatShortDate(dates[0])} – {formatShortDate(dates[dates.length - 1])}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={start}
            onChange={(e) => {
              if (e.target.value) onWeekChange?.(e.target.value)
            }}
            aria-label="Jump to date"
            className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-2.5 py-1 text-xs text-[var(--color-ink)]"
          />
          <div className="inline-flex rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] p-0.5">
            {([7, 14, 30] as CalendarSpan[]).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setSpan(days)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  span === days
                    ? 'bg-white text-[var(--color-ink)] shadow-2xs'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {days}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 border-b border-[var(--color-line)] bg-[var(--color-cream)]/50 px-4 py-2 text-[11px] text-[var(--color-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-200 border border-emerald-400" />
          In house
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-200 border border-amber-400" />
          Confirmed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-sky-200 border border-sky-400" />
          Short stay / Hourly
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-stone-200 border border-stone-300" />
          Maintenance
        </span>
        <span className="ml-auto hidden sm:inline">
          Click any booking to edit, or click an empty cell to book
        </span>
      </div>

      {/* Tape Chart */}
      <div className="overflow-x-auto">
        <table className="min-w-[680px] w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--color-line)] bg-[var(--color-cream)]">
              <th className="sticky left-0 z-10 min-w-[100px] border-r border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-left text-xs font-semibold text-[var(--color-muted)]">
                {isAirbnb ? 'Unit' : 'Room'}
              </th>
              {dates.map((date) => {
                const isTodayCol = date === today
                return (
                  <th
                    key={date}
                    className={`min-w-[84px] border-r border-[var(--color-line)]/60 px-2 py-2 text-center text-xs font-medium last:border-r-0 ${
                      isTodayCol
                        ? 'bg-[var(--color-accent-soft)]/60 text-[var(--color-accent)] font-semibold'
                        : 'text-[var(--color-muted)]'
                    }`}
                  >
                    <div>{formatWeekday(date)}</div>
                    <div>{formatShortDate(date)}</div>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {sortedRooms.map((room) => {
              const isMaintenance = room.status === 'maintenance'
              return (
                <tr key={room.id} className="border-b border-[var(--color-line)] last:border-0">
                  <td className="sticky left-0 z-10 border-r border-[var(--color-line)] bg-white px-3 py-2.5 align-top">
                    <p className="font-semibold text-xs text-[var(--color-ink)]">{room.number}</p>
                    <p className="text-[10px] capitalize text-[var(--color-muted)]">
                      {isMaintenance ? 'Maintenance' : room.type}
                    </p>
                  </td>
                  {dates.map((date) => {
                    const cellBookings = bookingsForCell(bookings, room.id, date)
                    const isTodayCol = date === today

                    return (
                      <td
                        key={date}
                        className={`border-r border-[var(--color-line)]/50 px-1 py-1 align-top last:border-r-0 ${
                          isMaintenance
                            ? 'bg-stone-100/80'
                            : isTodayCol
                              ? 'bg-[var(--color-accent-soft)]/20'
                              : ''
                        }`}
                      >
                        {cellBookings.length > 0 ? (
                          <div className="space-y-1">
                            {cellBookings.map((booking) => {
                              const guest = getGuest(booking.guestId)
                              const isStart = booking.checkIn === date
                              const isHourly =
                                booking.rateType === 'per_hour' || booking.rateType === 'two_hours'
                              const pillClass = isHourly
                                ? 'bg-sky-100 text-sky-900 border-sky-300 hover:bg-sky-200/80'
                                : booking.status === 'checked_in'
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300 hover:bg-emerald-200/80'
                                  : 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200/80'

                              return (
                                <button
                                  key={booking.id}
                                  type="button"
                                  onClick={() => onSelectBooking?.(booking)}
                                  title={`${guest?.name ?? 'Guest'} (${booking.checkIn} → ${booking.checkOut})`}
                                  className={`block w-full rounded-md border px-1.5 py-1 text-left text-[11px] font-medium transition ${pillClass}`}
                                >
                                  <span className="block truncate">
                                    {isStart ? (guest?.name ?? 'Guest') : '↳ cont.'}
                                  </span>
                                  {isStart && booking.checkInTime && (
                                    <span className="block text-[9px] opacity-75">
                                      {formatTime12(booking.checkInTime)}
                                      {isHourly && booking.checkOutTime
                                        ? `–${formatTime12(booking.checkOutTime)}`
                                        : ''}
                                    </span>
                                  )}
                                </button>
                              )
                            })}
                          </div>
                        ) : !isMaintenance && onCreateAtCell ? (
                          <button
                            type="button"
                            onClick={() => onCreateAtCell(room.id, date)}
                            aria-label={`Book ${room.number} on ${date}`}
                            className="group flex h-9 w-full items-center justify-center rounded-md text-transparent transition hover:bg-[var(--color-accent-soft)]/70 hover:text-[var(--color-accent)]"
                          >
                            <span className="text-xs font-semibold">+</span>
                          </button>
                        ) : (
                          <div className="h-9" />
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
