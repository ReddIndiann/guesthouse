import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { seedDefaultRoles, ensureSystemAdminRole } from './accessControl'
import type { StaffProfile } from '../types/auth'
import { SYSTEM_ADMIN_ROLE_ID } from '../types/auth'
import type { Booking, BookingRequest, BookingRequestStatus, BranchExpense, Communication, Guest, HousekeepingChecklistItem, MessageTemplate, MessageTemplateInput, MoMoProvider, NewBookingInput, NewBookingRequestInput, NewCommunicationInput, NewWaitlistInput, PaymentMethod, PropertySettings, Room, RoomInput, RoomStatus, WaitlistEntry, WaitlistStatus } from '../types'
import {
  DEFAULT_AIRBNB_RATES,
  DEFAULT_HOUSEKEEPING_CHECKLIST,
  DEFAULT_HOTEL_RATES,
  DEFAULT_PROPERTY_SETTINGS,
} from '../types'
import { hasRoomConflict, normalizeBooking, normalizePayment } from '../utils/bookings'
import { getDefaultMessageTemplates } from '../utils/communications'
import { computeBookingSlot } from '../utils/datetime'
import { todayISO } from '../utils/dates'
import { calculateBookingBreakdown, mergePropertyRates, roomHasAirConditioning } from '../utils/pricing'
import { syncPublicPropertyListing } from './publicListings'
import { db } from './firebase'

type PropertyCollection = 'rooms' | 'guests' | 'bookings' | 'communications' | 'messageTemplates' | 'expenses' | 'waitlist' | 'bookingRequests'

function propertyDoc(propertyId: string) {
  return doc(db, 'properties', propertyId)
}

function propertyCollection(propertyId: string, name: PropertyCollection) {
  return collection(db, 'properties', propertyId, name)
}

function mapDoc<T extends { id: string }>(snap: QueryDocumentSnapshot<DocumentData>): T {
  return { id: snap.id, ...snap.data() } as T
}

function normalizeRoom(data: Room): Room {
  const hasAirConditioning = roomHasAirConditioning(data)
  return { ...data, hasAirConditioning }
}

function cleanUndefined<T extends Record<string, any>>(obj: T): Record<string, any> {
  const result: Record<string, any> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = value
    }
  }
  return result
}


function normalizePropertySettings(partial?: Partial<PropertySettings>): PropertySettings {
  return {
    ...DEFAULT_PROPERTY_SETTINGS,
    ...partial,
    rates: mergePropertyRates(partial?.rates),
    hotelRates: { ...DEFAULT_HOTEL_RATES, ...partial?.hotelRates },
    airbnbRates: { ...DEFAULT_AIRBNB_RATES, ...partial?.airbnbRates },
  }
}

export async function loadStaffProfile(uid: string): Promise<StaffProfile | null> {
  const snap = await getDoc(doc(db, 'staff', uid))
  if (!snap.exists()) return null
  const data = snap.data()
  return normalizeStaffProfile(uid, data)
}

function normalizeStaffProfile(uid: string, data: Record<string, unknown>): StaffProfile {
  const isSuperAdmin = Boolean(
    data.isSuperAdmin === true ||
    data.userType === 'super_admin' ||
    data.roleId === SYSTEM_ADMIN_ROLE_ID ||
    data.role === 'admin'
  )
  const propId = (data.propertyId as string) ?? ''
  const accessibleProperties = Array.isArray(data.accessibleProperties)
    ? (data.accessibleProperties as string[])
    : propId
      ? [propId]
      : []

  if (data.assignmentType) {
    return {
      uid,
      isSuperAdmin,
      accessibleProperties,
      ...data,
    } as StaffProfile
  }

  const legacyRole = data.role as string | undefined
  const legacyMap: Record<string, string> = {
    admin: SYSTEM_ADMIN_ROLE_ID,
    manager: 'template-manager',
    receptionist: 'template-receptionist',
    viewer: 'template-viewer',
  }

  return {
    uid,
    email: (data.email as string) ?? '',
    displayName: (data.displayName as string) ?? '',
    propertyId: propId,
    assignmentType: 'direct',
    roleId: legacyRole ? legacyMap[legacyRole] ?? 'template-viewer' : undefined,
    createdAt: (data.createdAt as string) ?? new Date().toISOString(),
    createdBy: data.createdBy as string | undefined,
    isSuperAdmin,
    organizationId: data.organizationId as string | undefined,
    organizationName: data.organizationName as string | undefined,
    accessibleProperties,
    userType: (data.userType as 'super_admin' | 'org_admin' | 'staff') ?? (isSuperAdmin ? 'super_admin' : 'staff'),
    pendingApproval: data.pendingApproval as boolean | undefined,
  }
}

export async function ensureStaffProfile(user: User): Promise<StaffProfile> {
  const existing = await loadStaffProfile(user.uid)
  if (existing) return existing

  const allStaff = await getDocs(collection(db, 'staff'))
  if (!allStaff.empty) {
    throw new Error('No access. Ask an administrator to create your account or register your organization.')
  }

  const propertyId = user.uid
  await seedDefaultRoles(propertyId)
  await ensureSystemAdminRole(propertyId)

  const profile: StaffProfile = {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName ?? user.email?.split('@')[0] ?? 'Admin',
    assignmentType: 'direct',
    roleId: SYSTEM_ADMIN_ROLE_ID,
    propertyId,
    createdAt: new Date().toISOString(),
    isSuperAdmin: true,
    userType: 'super_admin',
    accessibleProperties: [propertyId],
  }

  await setDoc(doc(db, 'staff', user.uid), profile)
  await setDoc(propertyDoc(propertyId), { settings: DEFAULT_PROPERTY_SETTINGS }, { merge: true })
  return profile
}

export function subscribeToStaff(
  propertyId: string,
  onData: (staff: StaffProfile[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'staff'), where('propertyId', '==', propertyId))
  return onSnapshot(
    q,
    (snapshot) =>
      onData(snapshot.docs.map((d) => normalizeStaffProfile(d.id, d.data() as Record<string, unknown>))),
    (err) => onError(err),
  )
}

export function subscribeToRooms(
  propertyId: string,
  onData: (rooms: Room[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    propertyCollection(propertyId, 'rooms'),
    (snapshot) => onData(snapshot.docs.map((d) => normalizeRoom(mapDoc<Room>(d)))),
    (err) => onError(err),
  )
}

export function subscribeToGuests(
  propertyId: string,
  onData: (guests: Guest[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    propertyCollection(propertyId, 'guests'),
    (snapshot) => onData(snapshot.docs.map((d) => mapDoc<Guest>(d))),
    (err) => onError(err),
  )
}

export function subscribeToBookings(
  propertyId: string,
  onData: (bookings: Booking[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    propertyCollection(propertyId, 'bookings'),
    (snapshot) => onData(snapshot.docs.map((d) => normalizeBooking(mapDoc<Booking>(d)))),
    (err) => onError(err),
  )
}

export function subscribeToPropertySettings(
  propertyId: string,
  onData: (settings: PropertySettings) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    propertyDoc(propertyId),
    (snapshot) => {
      const data = snapshot.data()
      onData(
        normalizePropertySettings(data?.settings as Partial<PropertySettings> | undefined),
      )
    },
    (err) => onError(err),
  )
}

export interface BranchSyncSections {
  rates: boolean
  schedule: boolean
  theme: boolean
  operatingModel: boolean
}

export async function applySettingsToBranches(
  targetPropertyIds: string[],
  sourceSettings: PropertySettings,
  sections: BranchSyncSections,
): Promise<{ updated: number; failed: string[] }> {
  let updated = 0
  const failed: string[] = []

  for (const targetId of targetPropertyIds) {
    try {
      const snap = await getDoc(propertyDoc(targetId))
      const data = snap.exists() ? snap.data() : undefined
      const existing = normalizePropertySettings(
        data?.settings as Partial<PropertySettings> | undefined,
      )

      const nextSettings: PropertySettings = {
        ...existing,
        ...(sections.rates
          ? {
              rates: sourceSettings.rates,
              hotelRates: sourceSettings.hotelRates,
              airbnbRates: sourceSettings.airbnbRates,
              ratesConfigured: true,
              showPublicRates:
                sourceSettings.showPublicRates ?? Boolean(sourceSettings.ratesConfigured),
            }
          : {}),
        ...(sections.schedule
          ? {
              checkInTime: sourceSettings.checkInTime,
              checkOutTime: sourceSettings.checkOutTime,
              ...(sourceSettings.checkInInstructions !== undefined
                ? { checkInInstructions: sourceSettings.checkInInstructions }
                : {}),
            }
          : {}),
        ...(sections.theme
          ? {
              colorThemeId: sourceSettings.colorThemeId,
              accentColor: sourceSettings.accentColor,
            }
          : {}),
        ...(sections.operatingModel
          ? {
              propertyType: sourceSettings.propertyType,
            }
          : {}),
      }

      await setDoc(propertyDoc(targetId), { settings: nextSettings }, { merge: true })
      await syncPublicPropertyListing(targetId, {
        name: (data?.name as string) || nextSettings.name,
        code: data?.code as string | undefined,
        address: (data?.address as string) || nextSettings.address,
        region: (data?.region as string) || nextSettings.region || '',
        phone: (data?.phone as string) || nextSettings.phone,
        settings: nextSettings,
      })
      updated += 1
    } catch (err) {
      console.error(`Failed to apply settings to branch ${targetId}:`, err)
      failed.push(targetId)
    }
  }

  return { updated, failed }
}

export async function updatePropertySettings(
  propertyId: string,
  settings: PropertySettings,
): Promise<void> {
  await setDoc(
    propertyDoc(propertyId),
    {
      name: settings.name,
      address: settings.address,
      region: settings.region || '',
      phone: settings.phone,
      settings,
    },
    { merge: true },
  )
  await syncPublicPropertyListing(propertyId, {
    name: settings.name,
    address: settings.address,
    region: settings.region || '',
    phone: settings.phone,
    settings,
  })
}

export function subscribeToCommunications(
  propertyId: string,
  onData: (items: Communication[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    propertyCollection(propertyId, 'communications'),
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapDoc<Communication>(d))
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      onData(items)
    },
    (err) => onError(err),
  )
}

export async function createCommunicationRecord(
  propertyId: string,
  input: NewCommunicationInput,
): Promise<string> {
  const ref = doc(propertyCollection(propertyId, 'communications'))
  await setDoc(ref, {
    type: input.type,
    guestId: input.guestId,
    recipient: input.recipient.trim(),
    body: input.body.trim(),
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy,
    createdByName: input.createdByName,
    ...(input.subject ? { subject: input.subject.trim() } : {}),
  })
  return ref.id
}

export function subscribeToMessageTemplates(
  propertyId: string,
  onData: (templates: MessageTemplate[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    propertyCollection(propertyId, 'messageTemplates'),
    (snapshot) => {
      const templates = snapshot.docs.map((d) => mapDoc<MessageTemplate>(d))
      templates.sort((a, b) => a.name.localeCompare(b.name))
      onData(templates)
    },
    (err) => onError(err),
  )
}

export async function createMessageTemplateRecord(
  propertyId: string,
  input: MessageTemplateInput,
): Promise<string> {
  const ref = doc(propertyCollection(propertyId, 'messageTemplates'))
  await setDoc(ref, {
    type: input.type,
    name: input.name.trim(),
    body: input.body.trim(),
    createdAt: new Date().toISOString(),
    ...(input.type === 'email' && input.subject ? { subject: input.subject.trim() } : {}),
  })
  return ref.id
}

export async function updateMessageTemplateRecord(
  propertyId: string,
  templateId: string,
  input: MessageTemplateInput,
): Promise<void> {
  await updateDoc(doc(propertyCollection(propertyId, 'messageTemplates'), templateId), {
    type: input.type,
    name: input.name.trim(),
    body: input.body.trim(),
    ...(input.type === 'email' ? { subject: input.subject?.trim() ?? '' } : { subject: deleteField() }),
  })
}

export async function deleteMessageTemplateRecord(
  propertyId: string,
  templateId: string,
): Promise<void> {
  await deleteDoc(doc(propertyCollection(propertyId, 'messageTemplates'), templateId))
}

export async function ensureDefaultMessageTemplates(propertyId: string): Promise<void> {
  const snap = await getDocs(propertyCollection(propertyId, 'messageTemplates'))
  if (!snap.empty) return

  const batch = writeBatch(db)
  const now = new Date().toISOString()
  for (const template of getDefaultMessageTemplates()) {
    const ref = doc(propertyCollection(propertyId, 'messageTemplates'))
    batch.set(ref, {
      ...template,
      createdAt: now,
    })
  }
  await batch.commit()
}

export async function updateRoomStatus(
  propertyId: string,
  roomId: string,
  status: RoomStatus,
): Promise<void> {
  await updateDoc(doc(propertyCollection(propertyId, 'rooms'), roomId), { status })
}

export async function markRoomReady(propertyId: string, roomId: string): Promise<void> {
  await updateRoomStatus(propertyId, roomId, 'available')
}

export async function updateBookingPayment(
  propertyId: string,
  bookingId: string,
  amountPaid: number,
  totalAmount: number,
  details?: {
    paymentMethod?: PaymentMethod
    momoProvider?: MoMoProvider
    paymentReference?: string
  },
): Promise<void> {
  const payment = normalizePayment(totalAmount, amountPaid)
  const updates: Record<string, unknown> = { ...payment }
  if (details?.paymentMethod) updates.paymentMethod = details.paymentMethod
  if (details?.momoProvider) updates.momoProvider = details.momoProvider
  if (details?.paymentReference) updates.paymentReference = details.paymentReference
  await updateDoc(doc(propertyCollection(propertyId, 'bookings'), bookingId), updates)
}

export async function createRoomRecord(propertyId: string, input: RoomInput): Promise<string> {
  const ref = doc(propertyCollection(propertyId, 'rooms'))
  await setDoc(ref, {
    number: input.number.trim(),
    floor: input.floor,
    type: input.type,
    status: 'available' as const,
    hasAirConditioning: input.hasAirConditioning,
    capacity: input.capacity,
    amenities: input.amenities,
    ...(input.unitCategory ? { unitCategory: input.unitCategory } : {}),
    ...(input.rateTier ? { rateTier: input.rateTier } : {}),
    ...(input.rateCategoryId ? { rateCategoryId: input.rateCategoryId } : {}),
    ...(input.conditionNotes?.trim() ? { conditionNotes: input.conditionNotes.trim() } : {}),
    ...(input.doorCode?.trim() ? { doorCode: input.doorCode.trim() } : {}),
    ...(input.nightlyPrice !== undefined && input.nightlyPrice > 0
      ? { nightlyPrice: input.nightlyPrice }
      : {}),
    ...(input.imageUrl?.trim() ? { imageUrl: input.imageUrl.trim() } : {}),
  })
  return ref.id
}

export async function updateRoomRecord(
  propertyId: string,
  roomId: string,
  input: RoomInput,
): Promise<void> {
  await updateDoc(doc(propertyCollection(propertyId, 'rooms'), roomId), {
    number: input.number.trim(),
    floor: input.floor,
    type: input.type,
    hasAirConditioning: input.hasAirConditioning,
    capacity: input.capacity,
    amenities: input.amenities,
    unitCategory: input.unitCategory ? input.unitCategory : deleteField(),
    rateTier: input.rateTier ? input.rateTier : deleteField(),
    rateCategoryId: input.rateCategoryId ? input.rateCategoryId : deleteField(),
    conditionNotes: input.conditionNotes?.trim() ? input.conditionNotes.trim() : deleteField(),
    doorCode: input.doorCode?.trim() ? input.doorCode.trim() : deleteField(),
    nightlyPrice:
      input.nightlyPrice !== undefined && input.nightlyPrice > 0
        ? input.nightlyPrice
        : deleteField(),
    imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : deleteField(),
    pricePerNight: deleteField(),
  })
}

export async function deleteRoomRecord(propertyId: string, roomId: string): Promise<void> {
  await deleteDoc(doc(propertyCollection(propertyId, 'rooms'), roomId))
}

export async function clearPropertyData(propertyId: string): Promise<void> {
  for (const name of ['bookings', 'guests', 'rooms'] as PropertyCollection[]) {
    const snap = await getDocs(propertyCollection(propertyId, name))
    if (snap.empty) continue

    const batch = writeBatch(db)
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref)
    }
    await batch.commit()
  }
}

export async function checkInBooking(
  propertyId: string,
  bookingId: string,
  roomId: string,
): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(propertyCollection(propertyId, 'bookings'), bookingId), {
    status: 'checked_in',
  })
  batch.update(doc(propertyCollection(propertyId, 'rooms'), roomId), { status: 'occupied' })
  await batch.commit()
}

function defaultChecklist(): HousekeepingChecklistItem[] {
  return DEFAULT_HOUSEKEEPING_CHECKLIST.map((label, i) => ({
    id: `item-${i}`,
    label,
    done: false,
  }))
}

export interface SettlementInput {
  amountCollected: number
  paymentMethod: PaymentMethod
  paymentReference?: string
}

export async function checkOutBooking(
  propertyId: string,
  bookingId: string,
  roomId: string,
  settlement?: SettlementInput,
): Promise<void> {
  const now = new Date().toISOString()
  const today = todayISO()
  const batch = writeBatch(db)
  const bookingRef = doc(propertyCollection(propertyId, 'bookings'), bookingId)

  const bookingUpdate: Record<string, unknown> = {
    status: 'checked_out',
    checkOut: today,
  }

  if (settlement && settlement.amountCollected > 0) {
    bookingUpdate.amountPaid = increment(settlement.amountCollected)
    bookingUpdate.paymentMethod = settlement.paymentMethod
    bookingUpdate.paymentStatus = 'paid'
    if (settlement.paymentReference) {
      bookingUpdate.paymentReference = settlement.paymentReference
    }
  }

  batch.update(bookingRef, bookingUpdate)
  batch.update(doc(propertyCollection(propertyId, 'rooms'), roomId), {
    status: 'cleaning',
    cleaningStartedAt: now,
  })
  const taskRef = doc(collection(db, 'properties', propertyId, 'housekeepingTasks'))
  batch.set(taskRef, {
    roomId,
    checklist: defaultChecklist(),
    status: 'pending',
    createdAt: now,
  })
  await batch.commit()
}

export async function cancelBookingRecord(
  propertyId: string,
  bookingId: string,
  roomId: string,
  roomStatus: RoomStatus,
): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(propertyCollection(propertyId, 'bookings'), bookingId), {
    status: 'cancelled',
  })
  if (roomStatus === 'reserved') {
    batch.update(doc(propertyCollection(propertyId, 'rooms'), roomId), { status: 'available' })
  }
  await batch.commit()
}

export async function markBookingNoShowRecord(
  propertyId: string,
  bookingId: string,
  roomId: string,
  roomStatus: RoomStatus,
): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(propertyCollection(propertyId, 'bookings'), bookingId), {
    status: 'no_show',
  })
  if (roomStatus === 'reserved') {
    batch.update(doc(propertyCollection(propertyId, 'rooms'), roomId), { status: 'available' })
  }
  await batch.commit()
}

export async function createBookingRecord(
  propertyId: string,
  input: NewBookingInput,
  room: Room,
  existingBookings: Booking[],
  settings: PropertySettings,
  existingGuestId?: string,
): Promise<string> {
  const slot =
    input.checkInTime && input.checkOutTime
      ? {
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          checkInTime: input.checkInTime,
          checkOutTime: input.checkOutTime,
        }
      : computeBookingSlot(
          input.rateType,
          input.checkIn,
          input.checkInTime ?? settings.checkInTime,
          settings,
          input.hours,
        )

  if (
    hasRoomConflict(
      existingBookings,
      input.roomId,
      slot.checkIn,
      slot.checkOut,
      slot.checkInTime,
      slot.checkOutTime,
    )
  ) {
    throw new Error('This room is already booked for that time')
  }

  const guestRef = existingGuestId 
    ? doc(propertyCollection(propertyId, 'guests'), existingGuestId) 
    : doc(propertyCollection(propertyId, 'guests'))
  const bookingRef = doc(propertyCollection(propertyId, 'bookings'))
  const checkInToday = slot.checkIn === todayISO()
  const walkIn = input.walkIn === true
  const breakdown = calculateBookingBreakdown(settings.rates, room, input.rateType, {
    hours: input.hours,
    checkIn: slot.checkIn,
    checkOut: slot.checkOut,
    nights: input.nights,
    cleaningFee: input.cleaningFee,
    propertySettings: settings,
  })
  const standardAmount = breakdown.total
  const hasCustomOverride =
    typeof input.customPriceOverride === 'number' &&
    !Number.isNaN(input.customPriceOverride) &&
    input.customPriceOverride >= 0 &&
    input.customPriceOverride !== standardAmount
  const totalAmount = hasCustomOverride ? input.customPriceOverride! : standardAmount
  const amountPaid = Math.min(Math.max(0, input.amountPaid ?? 0), totalAmount)
  const payment = normalizePayment(totalAmount, amountPaid)

  const guestData = {
    name: input.guest.name,
    email: input.guest.email,
    phone: input.guest.phone,
    ...(input.guest.idNumber ? { idNumber: input.guest.idNumber } : {}),
  }

  const bookingData = {
    guestId: guestRef.id,
    roomId: input.roomId,
    checkIn: slot.checkIn,
    checkOut: slot.checkOut,
    checkInTime: slot.checkInTime,
    checkOutTime: slot.checkOutTime,
    rateType: input.rateType,
    ...(input.rateType === 'per_hour' && input.hours ? { hours: input.hours } : {}),
    ...(input.nights ? { nights: input.nights } : {}),
    ...(input.cleaningFee !== undefined ? { cleaningFee: input.cleaningFee } : {}),
    ...(breakdown.taxAmount > 0 ? { taxAmount: breakdown.taxAmount } : {}),
    ...(breakdown.serviceChargeAmount > 0
      ? { serviceChargeAmount: breakdown.serviceChargeAmount }
      : {}),
    ...(breakdown.discountAmount > 0 ? { discountAmount: breakdown.discountAmount } : {}),
    ...(input.doorCode ? { doorCode: input.doorCode } : {}),
    status: walkIn ? 'checked_in' : 'confirmed',
    baseAmount: totalAmount,
    ...(hasCustomOverride ? { standardAmount } : {}),
    ...(hasCustomOverride && input.customPriceReason?.trim()
      ? { customPriceReason: input.customPriceReason.trim() }
      : {}),
    totalAmount,
    amountPaid: payment.amountPaid,
    paymentStatus: payment.paymentStatus,
    ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
    ...(input.momoProvider ? { momoProvider: input.momoProvider } : {}),
    ...(input.paymentReference ? { paymentReference: input.paymentReference } : {}),
    extraCharges: [],
    ...(input.notes ? { notes: input.notes } : {}),
  }

  const batch = writeBatch(db)
  if (!existingGuestId) {
    batch.set(guestRef, guestData)
  } else {
    const updateData: Record<string, string> = {}
    if (input.guest.phone) updateData.phone = input.guest.phone
    if (input.guest.email) updateData.email = input.guest.email
    if (input.guest.idNumber) updateData.idNumber = input.guest.idNumber
    if (Object.keys(updateData).length > 0) {
      batch.update(guestRef, updateData)
    }
  }
  batch.set(bookingRef, bookingData)
  if (walkIn) {
    batch.update(doc(propertyCollection(propertyId, 'rooms'), input.roomId), {
      status: 'occupied',
    })
  } else if (checkInToday && room.status === 'available') {
    batch.update(doc(propertyCollection(propertyId, 'rooms'), input.roomId), {
      status: 'reserved',
    })
  }
  await batch.commit()
  return bookingRef.id
}

// ── Branch Expenses ────────────────────────────────────────────────

export function subscribeToBranchExpenses(
  propertyId: string,
  onData: (expenses: BranchExpense[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    propertyCollection(propertyId, 'expenses'),
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapDoc<BranchExpense>(d))
      items.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''))
      onData(items)
    },
    (err) => onError(err),
  )
}

export async function createBranchExpense(
  propertyId: string,
  input: Omit<BranchExpense, 'id' | 'propertyId' | 'createdAt'>,
): Promise<string> {
  const ref = doc(propertyCollection(propertyId, 'expenses'))
  await setDoc(ref, cleanUndefined({
    ...input,
    propertyId,
    createdAt: new Date().toISOString(),
  }))
  return ref.id
}

export async function deleteBranchExpense(
  propertyId: string,
  expenseId: string,
): Promise<void> {
  await deleteDoc(doc(propertyCollection(propertyId, 'expenses'), expenseId))
}

// ── Waitlist ────────────────────────────────────────────────────────

export function subscribeToWaitlist(
  propertyId: string,
  onData: (entries: WaitlistEntry[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    propertyCollection(propertyId, 'waitlist'),
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapDoc<WaitlistEntry>(d))
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      onData(items)
    },
    (err) => onError(err),
  )
}

export async function createWaitlistRecord(
  propertyId: string,
  input: NewWaitlistInput,
): Promise<string> {
  const ref = doc(propertyCollection(propertyId, 'waitlist'))
  await setDoc(
    ref,
    cleanUndefined({
      ...input,
      guestName: input.guestName.trim(),
      guestPhone: input.guestPhone.trim(),
      guestEmail: input.guestEmail?.trim() || undefined,
      guestIdNumber: input.guestIdNumber?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      status: 'waiting' as WaitlistStatus,
      createdAt: new Date().toISOString(),
    }),
  )
  return ref.id
}

export async function updateWaitlistStatus(
  propertyId: string,
  entryId: string,
  status: WaitlistStatus,
  extra?: { notifiedAt?: string; convertedBookingId?: string },
): Promise<void> {
  await updateDoc(
    doc(propertyCollection(propertyId, 'waitlist'), entryId),
    cleanUndefined({
      status,
      ...(extra?.notifiedAt ? { notifiedAt: extra.notifiedAt } : {}),
      ...(extra?.convertedBookingId ? { convertedBookingId: extra.convertedBookingId } : {}),
    }),
  )
}

export async function deleteWaitlistRecord(
  propertyId: string,
  entryId: string,
): Promise<void> {
  await deleteDoc(doc(propertyCollection(propertyId, 'waitlist'), entryId))
}

// ── Public Direct Booking Requests ──────────────────────────────────

export function subscribeToBookingRequests(
  propertyId: string,
  onData: (requests: BookingRequest[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    propertyCollection(propertyId, 'bookingRequests'),
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapDoc<BookingRequest>(d))
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      onData(items)
    },
    (err) => onError(err),
  )
}

export async function createBookingRequestRecord(
  input: NewBookingRequestInput,
): Promise<string> {
  const ref = doc(propertyCollection(input.propertyId, 'bookingRequests'))
  await setDoc(
    ref,
    cleanUndefined({
      ...input,
      guestName: input.guestName.trim(),
      guestPhone: input.guestPhone.trim(),
      guestEmail: input.guestEmail?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      status: 'pending' as BookingRequestStatus,
      createdAt: new Date().toISOString(),
    }),
  )
  return ref.id
}

export async function updateBookingRequestStatus(
  propertyId: string,
  requestId: string,
  status: BookingRequestStatus,
  convertedBookingId?: string,
): Promise<void> {
  await updateDoc(
    doc(propertyCollection(propertyId, 'bookingRequests'), requestId),
    cleanUndefined({
      status,
      ...(convertedBookingId ? { convertedBookingId } : {}),
    }),
  )
}
