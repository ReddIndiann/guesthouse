import type {
  AirbnbRates,
  HotelRates,
  PropertyCategory,
  PropertyRates,
  PropertySettings,
  RoomType,
} from './index'

export interface PublicPropertyUnit {
  id: string
  number: string
  capacity: number
  amenities: string[]
  nightlyPrice?: number
  imageUrl?: string
  type: RoomType
}

export interface PublicRoomCategoriesPresent {
  ac: boolean
  acKing: boolean
  nonAc: boolean
  standard: boolean
  deluxe: boolean
  suite: boolean
}

/**
 * Sanitized public stay listing stored in `publicProperties/{propertyId}`.
 * NEVER include private fields such as wifiPassword, doorCode, defaultDoorCode,
 * checkInInstructions, or suggestionToken.
 */
export interface PublicPropertyListing {
  propertyId: string
  name: string
  code?: string
  address?: string
  region?: string
  phone?: string
  imageUrl?: string
  latitude?: number | null
  longitude?: number | null
  propertyType: PropertyCategory
  checkInTime: string
  checkOutTime: string
  ratesConfigured: boolean
  showPublicRates: boolean
  rates: PropertyRates
  hotelRates: HotelRates
  airbnbRates: AirbnbRates
  amenities: string[]
  roomCategoriesPresent: PublicRoomCategoriesPresent
  availableRoomCount: number
  totalRoomCount: number
  availableUnits: PublicPropertyUnit[]
  houseRules?: string
  updatedAt: string
}

/**
 * Sanitized invite document stored in `publicInvites/{token}`.
 * Readable only by direct doc `get` (never `list`) so unauthenticated invitees
 * can verify their link without exposing the `organizations` collection.
 */
export interface PublicInvite {
  token: string
  organizationId: string
  organizationName: string
  ownerName: string
  contactEmail: string
  propertyId: string
  propertyName: string
  propertyType?: 'hotel' | 'guesthouse' | 'airbnb' | 'resort' | 'other'
  location?: string
  region?: string
  unitsRange?: string
  accepted: boolean
  acceptedAt?: string
  acceptedByUid?: string
  createdAt: string
}

export type OrganizationStatus = 'pending_approval' | 'active' | 'suspended' | 'rejected'

export type OrganizationPlan = 'starter' | 'growth' | 'enterprise'

export interface PropertyFeatures {
  housekeeping?: boolean
  servicesAndComplaints?: boolean
  publicStayPage?: boolean
  reports?: boolean
  hourlyRates?: boolean
  waitlist?: boolean
}

export const DEFAULT_PROPERTY_FEATURES: Required<PropertyFeatures> = {
  housekeeping: true,
  servicesAndComplaints: true,
  publicStayPage: true,
  reports: true,
  hourlyRates: true,
  waitlist: true,
}

export interface Organization {
  id: string
  name: string
  slug: string
  status: OrganizationStatus
  contactEmail: string
  contactPhone?: string
  ownerUid: string
  ownerName: string
  plan: OrganizationPlan
  createdAt: string
  approvedAt?: string
  approvedBy?: string
  rejectedAt?: string
  rejectionReason?: string
  notes?: string
  propertiesCount?: number
  maxProperties?: number
  imageUrl?: string
  location?: string
  region?: string
  latitude?: number | null
  longitude?: number | null
  propertyType?: 'hotel' | 'guesthouse' | 'airbnb' | 'resort' | 'other'
  unitsRange?: string
  primaryPropertyId?: string
  inviteToken?: string | null
  inviteAcceptedAt?: string | null
  features?: PropertyFeatures
}

export interface PropertyItem {
  id: string
  organizationId: string
  name: string
  code?: string
  address?: string
  region?: string
  phone?: string
  createdAt: string
  settings?: PropertySettings
  roomsCount?: number
  imageUrl?: string
  latitude?: number | null
  longitude?: number | null
  features?: PropertyFeatures
}

export interface RegisterOrgInput {
  organizationName: string
  ownerName: string
  email: string
  password?: string
  phone?: string
  notes?: string
  estimatedProperties?: number
  imageUrl?: string
  location?: string
  region?: string
  latitude?: number | null
  longitude?: number | null
  propertyType?: 'hotel' | 'guesthouse' | 'airbnb' | 'resort' | 'other'
  unitsRange?: string
}

export interface CreateOrganizationInput {
  name: string
  ownerEmail: string
  ownerName: string
  ownerPassword?: string
  phone?: string
  plan: OrganizationPlan
  notes?: string
  initialPropertyName?: string
  imageUrl?: string
  location?: string
  region?: string
  latitude?: number | null
  longitude?: number | null
  accentColor?: string
  colorThemeId?: string
}

export interface CreatePropertyInput {
  name: string
  code?: string
  address?: string
  region?: string
  phone?: string
  imageUrl?: string
  latitude?: number
  longitude?: number
  accentColor?: string
  colorThemeId?: string
  propertyType?: 'hotel' | 'guesthouse' | 'airbnb' | 'resort' | 'other'
}
