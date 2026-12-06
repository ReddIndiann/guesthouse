import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore'
import {
  DEFAULT_AIRBNB_RATES,
  DEFAULT_HOTEL_RATES,
  DEFAULT_PROPERTY_SETTINGS,
  type PropertyCategory,
  type PropertySettings,
  type Room,
} from '../types'
import type {
  PublicPropertyListing,
  PublicPropertyUnit,
  PublicRoomCategoriesPresent,
} from '../types/tenant'
import { mergePropertyRates, resolveHotelTier, roomHasAirConditioning } from '../utils/pricing'
import { db } from './firebase'

const PUBLIC_PROPERTIES_COLLECTION = 'publicProperties'

const EMPTY_CATEGORIES_PRESENT: PublicRoomCategoriesPresent = {
  ac: false,
  acKing: false,
  nonAc: false,
  standard: false,
  deluxe: false,
  suite: false,
}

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
      ...(r.imageUrl?.trim() ? { imageUrl: r.imageUrl.trim() } : {}),
    }))
}

export function extractPropertyAmenities(rooms: Room[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  let anyAc = false

  for (const room of rooms) {
    if (roomHasAirConditioning(room)) {
      anyAc = true
    }
    if (!Array.isArray(room.amenities)) continue
    for (const raw of room.amenities) {
      const cleaned = raw.trim()
      if (!cleaned) continue
      const key = cleaned.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        result.push(cleaned)
      }
    }
  }

  if (anyAc && !seen.has('ac') && !seen.has('air conditioning')) {
    result.unshift('Air Conditioning')
  }

  return result
}

export function computeRoomCategoriesPresent(rooms: Room[]): PublicRoomCategoriesPresent {
  const present: PublicRoomCategoriesPresent = { ...EMPTY_CATEGORIES_PRESENT }
  for (const room of rooms) {
    if (room.rateCategoryId) {
      // Room is explicitly assigned to a custom category rather than a built-in default
      continue
    }
    const hasAc = roomHasAirConditioning(room)
    if (hasAc && room.type === 'suite') {
      present.acKing = true
    } else if (hasAc) {
      present.ac = true
    } else {
      present.nonAc = true
    }

    const hotelTier = resolveHotelTier(room)
    present[hotelTier] = true
  }
  return present
}

export interface SyncPublicPropertyInput {
  name?: string
  code?: string
  address?: string
  region?: string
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
  const region = input.region !== undefined ? input.region : settings?.region
  if (region !== undefined) payload.region = region
  const phone = input.phone !== undefined ? input.phone : settings?.phone
  if (phone !== undefined) payload.phone = phone
  if (input.imageUrl !== undefined) payload.imageUrl = input.imageUrl
  if (input.latitude !== undefined) payload.latitude = input.latitude
  if (input.longitude !== undefined) payload.longitude = input.longitude

  if (settings) {
    payload.propertyType = sanitizePropertyCategory(settings.propertyType)
    payload.checkInTime = settings.checkInTime || DEFAULT_PROPERTY_SETTINGS.checkInTime
    payload.checkOutTime = settings.checkOutTime || DEFAULT_PROPERTY_SETTINGS.checkOutTime
    payload.ratesConfigured = Boolean(settings.ratesConfigured)
    payload.showPublicRates =
      settings.showPublicRates !== undefined
        ? Boolean(settings.showPublicRates)
        : Boolean(settings.ratesConfigured)
    payload.rates = mergePropertyRates(settings.rates)
    payload.hotelRates = { ...DEFAULT_HOTEL_RATES, ...settings.hotelRates }
    payload.airbnbRates = { ...DEFAULT_AIRBNB_RATES, ...settings.airbnbRates }
    if (settings.houseRules !== undefined) {
      payload.houseRules = settings.houseRules
    }
  }

  if (input.rooms) {
    const availableUnits = buildAvailableUnits(input.rooms)
    payload.totalRoomCount = input.rooms.length
    payload.availableRoomCount = availableUnits.length
    payload.availableUnits = availableUnits
    payload.amenities = extractPropertyAmenities(input.rooms)
    payload.roomCategoriesPresent = computeRoomCategoriesPresent(input.rooms)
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
    region: raw.region,
    phone: raw.phone,
    imageUrl: raw.imageUrl,
    latitude: raw.latitude ?? null,
    longitude: raw.longitude ?? null,
    propertyType: sanitizePropertyCategory(raw.propertyType),
    checkInTime: raw.checkInTime || DEFAULT_PROPERTY_SETTINGS.checkInTime,
    checkOutTime: raw.checkOutTime || DEFAULT_PROPERTY_SETTINGS.checkOutTime,
    ratesConfigured: Boolean(raw.ratesConfigured),
    showPublicRates:
      raw.showPublicRates !== undefined
        ? Boolean(raw.showPublicRates)
        : Boolean(raw.ratesConfigured),
    rates: mergePropertyRates(raw.rates),
    hotelRates: { ...DEFAULT_HOTEL_RATES, ...raw.hotelRates },
    airbnbRates: { ...DEFAULT_AIRBNB_RATES, ...raw.airbnbRates },
    amenities: Array.isArray(raw.amenities) ? raw.amenities : [],
    roomCategoriesPresent: {
      ...EMPTY_CATEGORIES_PRESENT,
      ...raw.roomCategoriesPresent,
    },
    availableRoomCount: raw.availableRoomCount ?? 0,
    totalRoomCount: raw.totalRoomCount ?? 0,
    availableUnits: Array.isArray(raw.availableUnits) ? raw.availableUnits : [],
    houseRules: raw.houseRules,
    updatedAt: raw.updatedAt || '',
  }
}
