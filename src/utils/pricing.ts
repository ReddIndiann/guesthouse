import type {
  BookingRateType,
  HotelRoomTier,
  HourlyRateTier,
  PropertyRates,
  PropertySettings,
  Room,
  RoomRateBand,
} from '../types'
import { DEFAULT_AIRBNB_RATES, DEFAULT_HOTEL_RATES, DEFAULT_PROPERTY_RATES } from '../types'
import { formatMoney } from './currency'
import { nightsBetween } from './dates'

export const RATE_TYPE_LABELS: Record<BookingRateType, string> = {
  full_day: 'Full day',
  per_hour: 'By the hour',
  two_hours: '2 hours',
  nightly: 'Nightly stay',
}

export function getHourlyTiers(band: RoomRateBand): HourlyRateTier[] {
  if (Array.isArray(band.hourlyTiers) && band.hourlyTiers.length > 0) {
    const byHour = new Map<number, HourlyRateTier>()
    for (const tier of band.hourlyTiers) {
      const hours = Math.max(1, Math.min(23, Math.round(Number(tier.hours) || 1)))
      const price = Math.max(0, Number(tier.price) || 0)
      byHour.set(hours, {
        hours,
        price,
        ...(tier.label?.trim() ? { label: tier.label.trim() } : {}),
      })
    }
    return Array.from(byHour.values()).sort((a, b) => a.hours - b.hours)
  }

  return [
    { hours: 1, price: Math.max(0, band.oneHour ?? 0) },
    { hours: 2, price: Math.max(0, band.twoHours ?? 0) },
    { hours: 3, price: Math.max(0, band.threeHours ?? 0) },
  ]
}

export function getExtraHourRate(band: RoomRateBand): number {
  if (typeof band.extraHourRate === 'number' && band.extraHourRate >= 0) {
    return band.extraHourRate
  }
  const tiers = getHourlyTiers(band)
  if (tiers.length >= 2) {
    const last = tiers[tiers.length - 1]
    const prev = tiers[tiers.length - 2]
    const diffHours = Math.max(1, last.hours - prev.hours)
    return Math.max(0, Math.round((last.price - prev.price) / diffHours))
  }
  if (tiers.length === 1) {
    return Math.max(0, Math.round(tiers[0].price / Math.max(1, tiers[0].hours)))
  }
  return Math.max(0, band.oneHour ?? 0)
}

export function calculateHourlyPrice(band: RoomRateBand, rawHours: number): number {
  const h = Math.max(1, Math.min(23, Math.round(rawHours || 1)))
  const tiers = getHourlyTiers(band)
  const exact = tiers.find((t) => t.hours === h)
  if (exact) return exact.price

  const extraRate = getExtraHourRate(band)
  // Find highest tier strictly below h
  const lower = [...tiers].reverse().find((t) => t.hours < h)
  if (lower) {
    return Math.max(0, lower.price + (h - lower.hours) * extraRate)
  }

  // h is smaller than the smallest configured tier
  const first = tiers[0]
  if (first && first.hours > 0) {
    return Math.max(0, Math.round((first.price / first.hours) * h))
  }
  return Math.max(0, h * extraRate)
}

export function syncBandWithTiers(
  band: RoomRateBand,
  tiers: HourlyRateTier[],
  extraHourRate?: number,
): RoomRateBand {
  const normalized = getHourlyTiers({ ...band, hourlyTiers: tiers })
  const next: RoomRateBand = {
    ...band,
    hourlyTiers: normalized,
    oneHour: calculateHourlyPrice({ ...band, hourlyTiers: normalized, extraHourRate }, 1),
    twoHours: calculateHourlyPrice({ ...band, hourlyTiers: normalized, extraHourRate }, 2),
    threeHours: calculateHourlyPrice({ ...band, hourlyTiers: normalized, extraHourRate }, 3),
    ...(extraHourRate !== undefined ? { extraHourRate: Math.max(0, extraHourRate) } : {}),
  }
  return next
}

export function resolveHotelTier(room: Pick<Room, 'type' | 'rateTier'>): HotelRoomTier {
  if (room.rateTier === 'standard' || room.rateTier === 'deluxe' || room.rateTier === 'suite') {
    return room.rateTier
  }
  return room.type === 'suite' ? 'suite' : 'standard'
}

export function mergePropertyRates(partial?: Partial<PropertyRates>): PropertyRates {
  return {
    ac: { ...DEFAULT_PROPERTY_RATES.ac, ...partial?.ac },
    acKing: { ...DEFAULT_PROPERTY_RATES.acKing, ...partial?.acKing },
    nonAc: { ...DEFAULT_PROPERTY_RATES.nonAc, ...partial?.nonAc },
    ...(Array.isArray(partial?.custom) ? { custom: partial.custom } : {}),
  }
}

export function roomHasAirConditioning(room: Pick<Room, 'hasAirConditioning' | 'amenities'>): boolean {
  if (room.hasAirConditioning !== undefined) return room.hasAirConditioning
  return room.amenities.some((a) => /\bac\b/i.test(a))
}

export function getRateBand(
  rates: PropertyRates,
  room: Pick<Room, 'hasAirConditioning' | 'amenities' | 'type' | 'rateCategoryId'>,
): RoomRateBand {
  if (room.rateCategoryId && Array.isArray(rates.custom)) {
    const customBand = rates.custom.find((c) => c.id === room.rateCategoryId)
    if (customBand) return customBand
  }
  if (room.type === 'suite' && roomHasAirConditioning(room)) {
    return rates.acKing || rates.ac
  }
  return roomHasAirConditioning(room) ? rates.ac : rates.nonAc
}

export interface BookingPriceBreakdown {
  roomSubtotal: number
  cleaningFee: number
  discountAmount: number
  taxAmount: number
  serviceChargeAmount: number
  total: number
}

function countWeekendNights(checkIn: string, nights: number): number {
  const start = new Date(`${checkIn}T00:00:00`)
  if (Number.isNaN(start.getTime())) return 0
  let weekend = 0
  for (let i = 0; i < nights; i += 1) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const day = d.getDay() // 5 = Fri, 6 = Sat, 0 = Sun
    if (day === 5 || day === 6 || day === 0) weekend += 1
  }
  return weekend
}

export function calculateBookingBreakdown(
  rates: PropertyRates,
  room: Pick<Room, 'hasAirConditioning' | 'amenities' | 'type' | 'nightlyPrice' | 'rateTier' | 'rateCategoryId'>,
  rateType: BookingRateType,
  options?: {
    hours?: number
    checkIn?: string
    checkOut?: string
    nights?: number
    cleaningFee?: number
    propertySettings?: PropertySettings
  },
): BookingPriceBreakdown {
  const ps = options?.propertySettings
  let roomSubtotal = 0
  let cleaningFee = 0
  let stayNights = 1

  if (rateType === 'nightly') {
    stayNights = options?.nights ?? (
      options?.checkIn && options?.checkOut
        ? Math.max(1, nightsBetween(options.checkIn, options.checkOut))
        : 1
    )
    let nightly = room.nightlyPrice && room.nightlyPrice > 0 ? room.nightlyPrice : undefined
    if (!nightly && ps?.propertyType === 'airbnb') {
      const baseNightly = ps.airbnbRates?.nightlyRate ?? DEFAULT_AIRBNB_RATES.nightlyRate
      const weekendRate = ps.airbnbRates?.weekendRate
      if (weekendRate && weekendRate > 0 && options?.checkIn) {
        const wkNights = countWeekendNights(options.checkIn, stayNights)
        const weekdayNights = Math.max(0, stayNights - wkNights)
        roomSubtotal = weekdayNights * baseNightly + wkNights * weekendRate
      } else {
        roomSubtotal = baseNightly * stayNights
      }
    } else {
      if (!nightly && (ps?.propertyType === 'hotel' || ps?.propertyType === 'resort')) {
        const hotelRates = { ...DEFAULT_HOTEL_RATES, ...ps.hotelRates }
        const customTier = room.rateCategoryId
          ? hotelRates.custom?.find((c) => c.id === room.rateCategoryId)
          : undefined
        if (customTier) {
          nightly = customTier.nightlyRate
        } else {
          const tier = resolveHotelTier(room)
          nightly =
            tier === 'suite'
              ? hotelRates.suiteNightly
              : tier === 'deluxe'
                ? hotelRates.deluxeNightly
                : hotelRates.standardNightly
        }
      }
      if (!nightly) {
        nightly = getRateBand(rates, room).fullDay
      }
      roomSubtotal = nightly * stayNights
    }

    cleaningFee = options?.cleaningFee ?? (
      ps?.propertyType === 'airbnb' ? (ps.airbnbRates?.cleaningFee ?? 0) : 0
    )
  } else {
    const band = getRateBand(rates, room)
    switch (rateType) {
      case 'full_day': {
        stayNights =
          options?.checkIn && options?.checkOut
            ? Math.max(1, nightsBetween(options.checkIn, options.checkOut))
            : (options?.nights ?? 1)
        const dailyRate = room.nightlyPrice && room.nightlyPrice > 0 ? room.nightlyPrice : band.fullDay
        roomSubtotal = dailyRate * stayNights
        break
      }
      case 'two_hours':
        roomSubtotal = calculateHourlyPrice(band, 2)
        break
      case 'per_hour':
        roomSubtotal = calculateHourlyPrice(band, options?.hours ?? 1)
        break
      default:
        roomSubtotal = room.nightlyPrice && room.nightlyPrice > 0 ? room.nightlyPrice : band.fullDay
    }
  }

  // Length-of-stay discount (monthly >= 28 nights, or weekly >= 7 nights)
  let discountPct = 0
  if ((rateType === 'nightly' || rateType === 'full_day') && ps) {
    if (stayNights >= 28 && (ps.monthlyDiscountPercent ?? 0) > 0) {
      discountPct = ps.monthlyDiscountPercent!
    } else if (stayNights >= 7 && (ps.weeklyDiscountPercent ?? 0) > 0) {
      discountPct = ps.weeklyDiscountPercent!
    }
  }
  const discountAmount = discountPct > 0 ? Math.round((roomSubtotal * discountPct) / 100) : 0
  const discountedRoom = Math.max(0, roomSubtotal - discountAmount)
  const taxableBase = discountedRoom + (cleaningFee || 0)
  const taxAmount =
    ps?.taxRatePercent && ps.taxRatePercent > 0
      ? Math.round((taxableBase * ps.taxRatePercent) / 100)
      : 0
  const serviceChargeAmount =
    ps?.serviceChargePercent && ps.serviceChargePercent > 0
      ? Math.round((taxableBase * ps.serviceChargePercent) / 100)
      : 0

  return {
    roomSubtotal,
    cleaningFee: cleaningFee || 0,
    discountAmount,
    taxAmount,
    serviceChargeAmount,
    total: taxableBase + taxAmount + serviceChargeAmount,
  }
}

export function calculateBookingTotal(
  rates: PropertyRates,
  room: Pick<Room, 'hasAirConditioning' | 'amenities' | 'type' | 'nightlyPrice' | 'rateTier' | 'rateCategoryId'>,
  rateType: BookingRateType,
  options?: {
    hours?: number
    checkIn?: string
    checkOut?: string
    nights?: number
    cleaningFee?: number
    propertySettings?: PropertySettings
  },
): number {
  return calculateBookingBreakdown(rates, room, rateType, options).total
}

export function formatRateSummary(
  rates: PropertyRates,
  room: Pick<Room, 'hasAirConditioning' | 'amenities' | 'type' | 'nightlyPrice' | 'rateCategoryId'>,
): string {
  const customBand =
    room.rateCategoryId && Array.isArray(rates.custom)
      ? rates.custom.find((c) => c.id === room.rateCategoryId)
      : undefined
  const band = customBand ?? getRateBand(rates, room)
  const tiers = getHourlyTiers(band)
  const isAcKing = room.type === 'suite' && roomHasAirConditioning(room)
  const label =
    customBand?.name?.trim() ||
    band.name?.trim() ||
    (isAcKing ? 'AC King' : roomHasAirConditioning(room) ? 'AC' : 'Non-AC')
  const daily = room.nightlyPrice && room.nightlyPrice > 0 ? room.nightlyPrice : band.fullDay
  const dailyText = room.nightlyPrice && room.nightlyPrice > 0 ? `${formatMoney(daily)}/day (Custom)` : `${formatMoney(daily)}/day`
  const shortest = tiers[0]
  return shortest
    ? `${label}: ${dailyText} · from ${formatMoney(shortest.price)}/${shortest.hours}h`
    : `${label}: ${dailyText}`
}

export function formatPropertyRateSummary(
  settings: PropertySettings,
  room: Pick<Room, 'hasAirConditioning' | 'amenities' | 'type' | 'nightlyPrice' | 'rateTier' | 'rateCategoryId'>,
): string {
  const propertyType = settings.propertyType || 'guesthouse'

  if (propertyType === 'airbnb') {
    const hasCustom = Boolean(room.nightlyPrice && room.nightlyPrice > 0)
    const nightly = hasCustom
      ? room.nightlyPrice!
      : (settings.airbnbRates?.nightlyRate ?? DEFAULT_AIRBNB_RATES.nightlyRate)
    const cleaning = settings.airbnbRates?.cleaningFee ?? 0
    const customTag = hasCustom ? ' (Custom)' : ''
    return cleaning > 0
      ? `${formatMoney(nightly)}/night${customTag} · +${formatMoney(cleaning)} cleaning`
      : `${formatMoney(nightly)}/night${customTag}`
  }

  if (propertyType === 'hotel' || propertyType === 'resort') {
    const hotelRates = { ...DEFAULT_HOTEL_RATES, ...settings.hotelRates }
    const customTier = room.rateCategoryId
      ? hotelRates.custom?.find((c) => c.id === room.rateCategoryId)
      : undefined
    const tier = resolveHotelTier(room)
    const hasCustomPrice = Boolean(room.nightlyPrice && room.nightlyPrice > 0)
    const nightly = hasCustomPrice
      ? room.nightlyPrice!
      : customTier
        ? customTier.nightlyRate
        : tier === 'suite'
          ? hotelRates.suiteNightly
          : tier === 'deluxe'
            ? hotelRates.deluxeNightly
            : hotelRates.standardNightly
    const tierLabel = customTier
      ? customTier.name
      : tier === 'suite'
        ? hotelRates.suite?.name?.trim() || (propertyType === 'resort' ? 'Luxury Suite' : 'Executive Suite')
        : tier === 'deluxe'
          ? hotelRates.deluxe?.name?.trim() || (propertyType === 'resort' ? 'Deluxe Villa' : 'Deluxe')
          : hotelRates.standard?.name?.trim() || (propertyType === 'resort' ? 'Chalet / Room' : 'Standard')
    return `${tierLabel}: ${formatMoney(nightly)}/night${hasCustomPrice ? ' (Custom)' : ''}`
  }

  return formatRateSummary(settings.rates, room)
}

export function formatBookingRateLabel(
  rateType: BookingRateType,
  hours?: number,
): string {
  if (rateType === 'per_hour' && hours) {
    return `${RATE_TYPE_LABELS.per_hour} (${hours}h)`
  }
  return RATE_TYPE_LABELS[rateType]
}
