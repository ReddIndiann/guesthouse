export type RoomStatus = 'available' | 'occupied' | 'reserved' | 'cleaning' | 'maintenance'

export type RoomType = 'single' | 'double' | 'twin' | 'suite' | 'dorm'

export type BookingStatus = 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled' | 'no_show'

export type PaymentStatus = 'unpaid' | 'partial' | 'paid'

export type BookingRateType = 'full_day' | 'per_hour' | 'two_hours' | 'nightly'

export type PropertyCategory = 'guesthouse' | 'hotel' | 'airbnb' | 'resort'

export type HotelRoomTier = 'standard' | 'deluxe' | 'suite'

export interface HourlyRateTier {
  hours: number
  price: number
  label?: string
}

export interface RoomRateBand {
  fullDay: number
  oneHour: number
  twoHours: number
  threeHours: number
  /** Custom hour tiers (1–23h). Falls back to oneHour/twoHours/threeHours when omitted. */
  hourlyTiers?: HourlyRateTier[]
  /** Rate per additional hour beyond the highest configured tier. */
  extraHourRate?: number
  /** Custom display name for this room category */
  name?: string
  /** Custom short description shown on the public stay page */
  description?: string
  /** Whether this branch offers this category (defaults to true) */
  enabled?: boolean
}

export interface CustomRateCategory extends RoomRateBand {
  id: string
  name: string
  capacityLabel?: string
}

export interface PropertyRates {
  ac: RoomRateBand
  acKing: RoomRateBand
  nonAc: RoomRateBand
  /** Additional custom room categories beyond the 3 standard bands */
  custom?: CustomRateCategory[]
}

export interface AirbnbRates {
  nightlyRate: number
  weekendRate?: number
  cleaningFee: number
  securityDeposit?: number
}

export interface HotelTierMeta {
  name?: string
  description?: string
  enabled?: boolean
}

export interface CustomHotelTier {
  id: string
  name: string
  nightlyRate: number
  description?: string
  enabled?: boolean
  capacityLabel?: string
}

export interface HotelRates {
  standardNightly: number
  deluxeNightly: number
  suiteNightly: number
  standard?: HotelTierMeta
  deluxe?: HotelTierMeta
  suite?: HotelTierMeta
  /** Additional custom hotel/resort tiers beyond Standard, Deluxe, Suite */
  custom?: CustomHotelTier[]
}

export const DEFAULT_AIRBNB_RATES: AirbnbRates = {
  nightlyRate: 650,
  weekendRate: 750,
  cleaningFee: 100,
  securityDeposit: 200,
}

export const DEFAULT_HOTEL_RATES: HotelRates = {
  standardNightly: 450,
  deluxeNightly: 650,
  suiteNightly: 950,
}

export const DEFAULT_PROPERTY_RATES: PropertyRates = {
  ac: { fullDay: 250, oneHour: 80, twoHours: 150, threeHours: 200 },
  acKing: { fullDay: 300, oneHour: 80, twoHours: 150, threeHours: 200 },
  nonAc: { fullDay: 200, oneHour: 50, twoHours: 100, threeHours: 150 },
}

export interface PropertySettings {
  name: string
  address: string
  region?: string
  phone: string
  checkInTime: string
  checkOutTime: string
  rates: PropertyRates
  propertyType?: PropertyCategory
  airbnbRates?: AirbnbRates
  hotelRates?: HotelRates
  defaultDoorCode?: string
  checkInInstructions?: string
  wifiPassword?: string
  lastNightAuditDate?: string
  /** Optional tax / VAT / tourism levy percentage (0-100) */
  taxRatePercent?: number
  /** Optional service charge percentage (0-100) */
  serviceChargePercent?: number
  /** Optional discount % for 7+ night stays */
  weeklyDiscountPercent?: number
  /** Optional discount % for 28+ night stays */
  monthlyDiscountPercent?: number
  /** House rules shown on public stay page & guest folios */
  houseRules?: string
  suggestionToken?: string
  ratesConfigured?: boolean
  showPublicRates?: boolean
  accentColor?: string
  colorThemeId?: string
}

export interface PublicSuggestionForm {
  propertyId: string
  propertyName: string
}

export type SuggestionSource = 'checkout' | 'qr' | 'folio'

export interface GuestSuggestion {
  id: string
  token: string
  propertyId: string
  propertyName: string
  name?: string
  roomNumber?: string
  rating?: number
  message: string
  bookingId?: string
  source?: SuggestionSource
  createdAt: string
  read?: boolean
}

export interface NewGuestSuggestionInput {
  token: string
  propertyId: string
  propertyName: string
  name?: string
  roomNumber?: string
  rating?: number
  message: string
  bookingId?: string
  source?: SuggestionSource
}

export const DEFAULT_PROPERTY_SETTINGS: PropertySettings = {
  name: 'My Property',
  address: '',
  phone: '',
  checkInTime: '14:00',
  checkOutTime: '11:00',
  rates: DEFAULT_PROPERTY_RATES,
  propertyType: 'guesthouse',
  airbnbRates: DEFAULT_AIRBNB_RATES,
  hotelRates: DEFAULT_HOTEL_RATES,
  defaultDoorCode: '',
  checkInInstructions: '',
}

export interface Room {
  id: string
  number: string
  floor: number
  type: RoomType
  status: RoomStatus
  hasAirConditioning: boolean
  /** @deprecated Legacy field — pricing uses property rates */
  pricePerNight?: number
  capacity: number
  amenities: string[]
  cleaningStartedAt?: string
  unitCategory?: string
  rateTier?: HotelRoomTier
  rateCategoryId?: string
  conditionNotes?: string
  doorCode?: string
  nightlyPrice?: number
  imageUrl?: string
}

export interface Guest {
  id: string
  name: string
  email: string
  phone: string
  idNumber?: string
}

export interface BookingCharge {
  id: string
  description: string
  amount: number
  addedAt: string
  addedBy: string
  addedByName: string
}

export type PaymentMethod = 'cash' | 'momo' | 'card' | 'bank_transfer'
export type MoMoProvider = 'mtn' | 'telecel' | 'at'

export interface Booking {
  id: string
  guestId: string
  roomId: string
  checkIn: string
  checkOut: string
  checkInTime?: string
  checkOutTime?: string
  rateType: BookingRateType
  hours?: number
  nights?: number
  cleaningFee?: number
  doorCode?: string
  status: BookingStatus
  baseAmount?: number
  taxAmount?: number
  serviceChargeAmount?: number
  discountAmount?: number
  securityDeposit?: number
  standardAmount?: number
  customPriceReason?: string
  totalAmount: number
  amountPaid: number
  paymentStatus: PaymentStatus
  paymentMethod?: PaymentMethod
  momoProvider?: MoMoProvider
  paymentReference?: string
  extraCharges?: BookingCharge[]
  folioToken?: string
  isOverstay?: boolean
  notes?: string
}

export interface PublicFolio {
  propertyId: string
  bookingId: string
  propertyName: string
  guestName: string
  roomNumber: string
  checkIn: string
  checkOut: string
  checkInTime?: string
  checkOutTime?: string
  baseAmount: number
  totalAmount: number
  amountPaid: number
  paymentStatus: PaymentStatus
  paymentMethod?: PaymentMethod
  paymentReference?: string
  extraCharges: BookingCharge[]
  wifiPassword?: string
  propertyPhone?: string
  checkedOut?: boolean
  /** Optional tax / VAT / tourism levy percentage (0-100) */
  taxRatePercent?: number
  /** Optional service charge percentage (0-100) */
  serviceChargePercent?: number
  /** Optional discount % for 7+ night stays */
  weeklyDiscountPercent?: number
  /** Optional discount % for 28+ night stays */
  monthlyDiscountPercent?: number
  /** House rules shown on public stay page & guest folios */
  houseRules?: string
  suggestionToken?: string
  feedbackSubmitted?: boolean
  nights?: number
  doorCode?: string
  cleaningFee?: number
  propertyType?: PropertyCategory
}

export interface NewBookingInput {
  guest: Omit<Guest, 'id'>
  roomId: string
  checkIn: string
  checkOut: string
  checkInTime?: string
  checkOutTime?: string
  rateType: BookingRateType
  hours?: number
  nights?: number
  cleaningFee?: number
  doorCode?: string
  customPriceOverride?: number
  customPriceReason?: string
  amountPaid?: number
  paymentMethod?: PaymentMethod
  momoProvider?: MoMoProvider
  paymentReference?: string
  walkIn?: boolean
  notes?: string
}

export interface RoomInput {
  number: string
  floor: number
  type: RoomType
  hasAirConditioning: boolean
  capacity: number
  amenities: string[]
  unitCategory?: string
  rateTier?: HotelRoomTier
  rateCategoryId?: string
  conditionNotes?: string
  doorCode?: string
  nightlyPrice?: number
  imageUrl?: string
}

export const ROOM_TYPES: RoomType[] = ['single', 'double', 'twin', 'suite', 'dorm']

export type CommunicationType = 'email' | 'sms'

export interface Communication {
  id: string
  type: CommunicationType
  guestId: string
  recipient: string
  subject?: string
  body: string
  createdAt: string
  createdBy: string
  createdByName: string
}

export interface NewCommunicationInput {
  type: CommunicationType
  guestId: string
  recipient: string
  subject?: string
  body: string
  createdBy: string
  createdByName: string
}

export interface MessageTemplate {
  id: string
  type: CommunicationType
  name: string
  subject?: string
  body: string
  createdAt: string
}

export interface MessageTemplateInput {
  type: CommunicationType
  name: string
  subject?: string
  body: string
}

export interface HousekeepingChecklistItem {
  id: string
  label: string
  done: boolean
}

export type HousekeepingTaskStatus = 'pending' | 'in_progress' | 'completed'

export interface HousekeepingTask {
  id: string
  roomId: string
  checklist: HousekeepingChecklistItem[]
  assignedTo?: string
  assignedToName?: string
  status: HousekeepingTaskStatus
  startedAt?: string
  completedAt?: string
  createdAt: string
}

export const DEFAULT_HOUSEKEEPING_CHECKLIST = [
  'Change linens',
  'Clean bathroom',
  'Restock towels',
  'Check minibar',
  'Vacuum / mop floor',
]

export type MaintenanceTicketStatus = 'open' | 'in_progress' | 'resolved'
export type MaintenancePriority = 'low' | 'medium' | 'high'

export interface MaintenanceTicket {
  id: string
  roomId: string
  title: string
  description: string
  status: MaintenanceTicketStatus
  priority: MaintenancePriority
  reportedBy: string
  reportedByName: string
  assignedTo?: string
  assignedToName?: string
  createdAt: string
  resolvedAt?: string
}

export type ActivityEntityType =
  | 'booking'
  | 'room'
  | 'guest'
  | 'housekeeping'
  | 'maintenance'
  | 'shift'
  | 'system'

export interface ActivityLogEntry {
  id: string
  action: string
  entityType: ActivityEntityType
  entityId?: string
  details?: string
  performedBy: string
  performedByName: string
  shiftId?: string
  createdAt: string
}

export interface StaffShift {
  id: string
  staffId: string
  staffName: string
  date: string
  startTime: string
  endTime: string
  role?: string
  status?: 'active' | 'closed'
  openingFloat?: number
  closingCash?: number
  expectedCash?: number
  cashDifference?: number
  totalMomoCollected?: number
  totalCardCollected?: number
  totalCheckIns?: number
  handoverNotes?: string
  closedAt?: string
  createdAt: string
}

export type ExpenseCategory =
  | 'generator_fuel'
  | 'ecg_electricity'
  | 'water_supply'
  | 'cleaning_supplies'
  | 'maintenance'
  | 'food_beverage'
  | 'staff_welfare'
  | 'other'

export interface BranchExpense {
  id: string
  propertyId: string
  title: string
  category: ExpenseCategory
  amount: number
  paymentMethod: 'cash' | 'momo' | 'bank'
  receiptRef?: string
  notes?: string
  recordedBy: string
  recordedByName: string
  date: string
  createdAt: string
}

export interface NightAuditSnapshot {
  id: string
  date: string
  runAt: string
  occupancyPercent: number
  occupiedRooms: number
  totalRooms: number
  checkedOutCount: number
  overstayCount: number
  overstayBookingIds: string[]
  revenueToday: number
}

export type BookingExtendOption = 'two_hours' | 'one_night' | 'custom_hours'

export interface ExtendBookingInput {
  option: BookingExtendOption
  customHours?: number
}

export interface AddBookingChargeInput {
  description: string
  amount: number
}

export interface ChangeBookingRoomInput {
  newRoomId: string
}

export type BookingRequestStatus = 'pending' | 'approved' | 'declined'

export interface BookingRequest {
  id: string
  propertyId: string
  guestName: string
  guestPhone: string
  guestEmail?: string
  roomId?: string
  roomNumber?: string
  categoryName?: string
  rateType: BookingRateType
  checkIn: string
  checkOut: string
  guestsCount?: number
  notes?: string
  status: BookingRequestStatus
  createdAt: string
  convertedBookingId?: string
}

export type NewBookingRequestInput = Omit<
  BookingRequest,
  'id' | 'status' | 'createdAt' | 'convertedBookingId'
>

export type WaitlistStatus = 'waiting' | 'notified' | 'booked' | 'cancelled'

export interface WaitlistEntry {
  id: string
  guestName: string
  guestPhone: string
  guestEmail?: string
  guestIdNumber?: string
  checkIn: string
  checkOut: string
  checkInTime?: string
  checkOutTime?: string
  rateType: BookingRateType
  hours?: number
  preferredRoomId?: string
  preferredRoomNumber?: string
  preferAirConditioning?: boolean
  notes?: string
  status: WaitlistStatus
  createdAt: string
  notifiedAt?: string
  convertedBookingId?: string
}

export type NewWaitlistInput = Omit<
  WaitlistEntry,
  'id' | 'status' | 'createdAt' | 'notifiedAt' | 'convertedBookingId'
>
