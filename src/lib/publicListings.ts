import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore'
import {
  DEFAULT_AIRBNB_RATES,
  DEFAULT_HOTEL_RATES,
  DEFAULT_PROPERTY_SETTINGS,
  type PropertyCategory,
  type PropertySettings,
  type Room,
} from '../types'
import type { PublicPropertyListing, PublicPropertyUnit } from '../types/tenant'
import { mergePropertyRates } from '../utils/pricing'
import { db } from './firebase'

const PUBLIC_PROPERTIES_COLLECTION = 'publicProperties'

function sanitizePropertyCategory(value?: string): PropertyCategory {
  if (value === 'hotel' || value === 'airbnb' || value === 'resort' || value === 'guesthouse') {
    return value
  }
  return 'guesthouse'
}

export function buildAvailableUnits(rooms: Room[]): PublicPropertyUnit[] {
  return rooms
    .filter((r) => r.status === 'available')
    .map((r) => ({
      id: r.id,
      number: r.number,
      capacity: r.capacity,
      amenities: Array.isArray(r.amenities) ? r.amenities : [],
      type: r.type,
      ...(typeof r.nightlyPrice === 'number' && r.nightlyPrice > 0
        ? { nightlyPrice: r.nightlyPrice }
        : {}),
    }))
}

export interface SyncPublicPropertyInput {
  name?: string
  code?: string
  address?: string
  phone?: string
  imageUrl?: string
  latitude?: number | null
  longitude?: number | null
  settings?: Partial<PropertySettings>
  rooms?: Room[]
}

/**
 * Syncs ONLY safe public-facing fields to `publicProperties/{propertyId}`.
 * Private fields (wifiPassword, door codes, check-in instructions, suggestionToken)
 * are intentionally excluded.
 */
export async function syncPublicPropertyListing(
  propertyId: string,
  input: SyncPublicPropertyInput,
): Promise<void> {
  const settings = input.settings
  const payload: Record<string, unknown> = {
    propertyId,
    updatedAt: new Date().toISOString(),
  }

  const name = input.name || settings?.name
  if (name !== undefined) payload.name = name
  if (input.code !== undefined) payload.code = input.code
  const address = input.address !== undefined ? input.address : settings?.address
  if (address !== undefined) payload.address = address
  const phone = input.phone !== undefined ? input.phone : settings?.phone
  if (phone !== undefined) payload.phone = phone
  if (input.imageUrl !== undefined) payload.imageUrl = input.imageUrl
  if (input.latitude !== undefined) payload.latitude = input.latitude
  if (input.longitude !== undefined) payload.longitude = input.longitude

  if (settings) {
    payload.propertyType = sanitizePropertyCategory(settings.propertyType)
    payload.checkInTime = settings.checkInTime || DEFAULT_PROPERTY_SETTINGS.checkInTime
    payload.checkOutTime = settings.checkOutTime || DEFAULT_PROPERTY_SETTINGS.checkOutTime
    payload.rates = mergePropertyRates(settings.rates)
    payload.hotelRates = { ...DEFAULT_HOTEL_RATES, ...settings.hotelRates }
    payload.airbnbRates = { ...DEFAULT_AIRBNB_RATES, ...settings.airbnbRates }
  }

  if (input.rooms) {
    const availableUnits = buildAvailableUnits(input.rooms)
    payload.totalRoomCount = input.rooms.length
    payload.availableRoomCount = availableUnits.length
    payload.availableUnits = availableUnits
  }

  await setDoc(doc(db, PUBLIC_PROPERTIES_COLLECTION, propertyId), payload, { merge: true })
}

export async function loadPublicPropertyListing(
  identifier: string,
): Promise<PublicPropertyListing | null> {
  const directSnap = await getDoc(doc(db, PUBLIC_PROPERTIES_COLLECTION, identifier))
  let raw: Partial<PublicPropertyListing> | null = null
  let id = identifier

  if (directSnap.exists()) {
    raw = directSnap.data() as Partial<PublicPropertyListing>
    id = directSnap.id
  } else {
    const q = query(collection(db, PUBLIC_PROPERTIES_COLLECTION), where('code', '==', identifier))
    const snap = await getDocs(q)
    if (!snap.empty) {
      raw = snap.docs[0].data() as Partial<PublicPropertyListing>
      id = snap.docs[0].id
    }
  }

  if (!raw) return null

  return {
    propertyId: raw.propertyId || id,
    name: raw.name || 'Guest House',
    code: raw.code,
    address: raw.address,
    phone: raw.phone,
    imageUrl: raw.imageUrl,
    latitude: raw.latitude ?? null,
    longitude: raw.longitude ?? null,
    propertyType: sanitizePropertyCategory(raw.propertyType),
    checkInTime: raw.checkInTime || DEFAULT_PROPERTY_SETTINGS.checkInTime,
    checkOutTime: raw.checkOutTime || DEFAULT_PROPERTY_SETTINGS.checkOutTime,
    rates: mergePropertyRates(raw.rates),
    hotelRates: { ...DEFAULT_HOTEL_RATES, ...raw.hotelRates },
    airbnbRates: { ...DEFAULT_AIRBNB_RATES, ...raw.airbnbRates },
    availableRoomCount: raw.availableRoomCount ?? 0,
    totalRoomCount: raw.totalRoomCount ?? 0,
    availableUnits: Array.isArray(raw.availableUnits) ? raw.availableUnits : [],
    updatedAt: raw.updatedAt || '',
  }
}
