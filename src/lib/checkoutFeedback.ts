import type { Booking, Guest, PropertySettings, Room } from '../types'
import { ensureSuggestionToken } from './suggestions'
import { syncPublicFolio } from './operations'

export async function preparePostCheckoutFeedback(
  propertyId: string,
  booking: Booking,
  guest: Guest,
  room: Room,
  settings: PropertySettings,
): Promise<void> {
  const suggestionToken = await ensureSuggestionToken(propertyId, settings)

  // Always run full syncPublicFolio so existing folios also receive final checkout totals/payments
  // without resetting feedbackSubmitted.
  await syncPublicFolio(propertyId, { ...booking, status: 'checked_out' }, guest, room, {
    ...settings,
    suggestionToken,
  })
}
