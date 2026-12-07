import type { Booking, Room } from '../types'

function formatIcalDate(isoDate: string): string {
  return isoDate.replace(/-/g, '')
}

function escapeIcalText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
}

/**
 * Generates an RFC 5545 `.ics` calendar string for a single room's active bookings.
 * Compatible with Airbnb, Booking.com, and Google Calendar.
 */
export function generateRoomIcal(
  propertyName: string,
  room: Room,
  bookings: Booking[],
): string {
  const active = bookings.filter(
    (b) => b.roomId === room.id && b.status !== 'cancelled' && b.status !== 'no_show',
  )
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'

  const events = active.map((b) => {
    const dtStart = formatIcalDate(b.checkIn)
    const dtEnd = formatIcalDate(b.checkOut >= b.checkIn ? b.checkOut : b.checkIn)
    return [
      'BEGIN:VEVENT',
      `UID:${b.id}@havencanyon.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcalText(`Reserved - ${room.number} (${propertyName})`)}`,
      'STATUS:CONFIRMED',
      'END:VEVENT',
    ].join('\r\n')
  })

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Haven Canyon//Hospitality OS//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcalText(`${propertyName} - ${room.number}`)}`,
    ...events,
    'END:VCALENDAR',
  ].join('\r\n')
}

export function downloadRoomIcal(
  propertyName: string,
  room: Room,
  bookings: Booking[],
): void {
  const content = generateRoomIcal(propertyName, room, bookings)
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `havencanyon-${room.number.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export interface ParsedIcalEvent {
  summary: string
  checkIn: string
  checkOut: string
}

function parseIcalDateToken(raw: string): string | null {
  const digits = raw.replace(/[^0-9]/g, '')
  if (digits.length < 8) return null
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`
}

/**
 * Parses an `.ics` calendar file (e.g. exported from Airbnb or Booking.com) into date ranges.
 */
export function parseIcalEvents(icsText: string): ParsedIcalEvent[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '')
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1)
  const results: ParsedIcalEvent[] = []

  for (const block of blocks) {
    const endIdx = block.search(/END:VEVENT/i)
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block
    const lines = body.split(/\r?\n/)
    let dtStart = ''
    let dtEnd = ''
    let summary = 'External Reservation'

    for (const line of lines) {
      if (/^DTSTART/i.test(line)) {
        const val = line.split(':').slice(1).join(':').trim()
        dtStart = parseIcalDateToken(val) ?? ''
      } else if (/^DTEND/i.test(line)) {
        const val = line.split(':').slice(1).join(':').trim()
        dtEnd = parseIcalDateToken(val) ?? ''
      } else if (/^SUMMARY/i.test(line)) {
        const val = line.split(':').slice(1).join(':').trim()
        if (val) summary = val.replace(/\\n/g, ' ').replace(/\\,/g, ',')
      }
    }

    if (dtStart && dtEnd && dtEnd > dtStart) {
      results.push({ summary, checkIn: dtStart, checkOut: dtEnd })
    }
  }

  return results
}
