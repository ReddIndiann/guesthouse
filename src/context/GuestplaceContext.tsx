import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from './AuthContext'
import { useRbac } from './RbacContext'
import { useTenant } from './TenantContext'
import { logActivity } from '../lib/operations'
import { syncPublicPropertyListing } from '../lib/publicListings'
import {
  cancelBookingRecord,
  checkInBooking,
  checkOutBooking,
  type SettlementInput,
  clearPropertyData,
  createBookingRecord,
  createCommunicationRecord,
  createMessageTemplateRecord,
  createRoomRecord,
  createWaitlistRecord,
  deleteMessageTemplateRecord,
  ensureDefaultMessageTemplates,
  deleteRoomRecord,
  deleteWaitlistRecord,
  markBookingNoShowRecord,
  markRoomReady,
  subscribeToBookingRequests,
  subscribeToBookings,
  subscribeToCommunications,
  subscribeToMessageTemplates,
  subscribeToGuests,
  subscribeToPropertySettings,
  subscribeToRooms,
  subscribeToWaitlist,
  updateBookingPayment,
  updateBookingRequestStatus,
  updateMessageTemplateRecord,
  updatePropertySettings,
  updateRoomRecord,
  updateRoomStatus as updateRoomStatusDb,
  updateWaitlistStatus,
} from '../lib/firestore'
import { preparePostCheckoutFeedback } from '../lib/checkoutFeedback'
import { markSuggestionRead, subscribeToSuggestions } from '../lib/suggestions'
import { hasRoomConflict } from '../utils/bookings'
import { applyThemeToDocument } from '../utils/theme'
import { isToday, todayISO } from '../utils/dates'
import { calculateBookingTotal, roomHasAirConditioning } from '../utils/pricing'
import {
  DEFAULT_PROPERTY_SETTINGS,
  type Booking,
  type BookingRequest,
  type Communication,
  type Guest,
  type GuestSuggestion,
  type MessageTemplate,
  type MessageTemplateInput,
  type NewBookingInput,
  type NewCommunicationInput,
  type NewWaitlistInput,
  type PropertySettings,
  type Room,
  type RoomInput,
  type RoomStatus,
  type WaitlistEntry,
} from '../types'

export interface WaitlistOpeningMatch {
  entry: WaitlistEntry
  openRooms: Room[]
}

interface GuestplaceContextValue {
  rooms: Room[]
  guests: Guest[]
  bookings: Booking[]
  waitlist: WaitlistEntry[]
  bookingRequests: BookingRequest[]
  matchingWaitlistOpenings: WaitlistOpeningMatch[]
  communications: Communication[]
  messageTemplates: MessageTemplate[]
  suggestions: GuestSuggestion[]
  settings: PropertySettings
  loading: boolean
  error: string | null
  getGuest: (id: string) => Guest | undefined
  getRoom: (id: string) => Room | undefined
  getBookingForRoom: (roomId: string) => Booking | undefined
  getGuestBookings: (guestId: string) => Booking[]
  updateRoomStatus: (roomId: string, status: RoomStatus) => Promise<void>
  markRoomReady: (roomId: string) => Promise<void>
  addRoom: (input: RoomInput) => Promise<void>
  updateRoom: (roomId: string, input: RoomInput) => Promise<void>
  deleteRoom: (roomId: string) => Promise<void>
  checkIn: (bookingId: string) => Promise<void>
  checkOut: (bookingId: string, settlement?: SettlementInput) => Promise<void>
  createBooking: (input: NewBookingInput) => Promise<string>
  cancelBooking: (bookingId: string) => Promise<void>
  markBookingNoShow: (bookingId: string) => Promise<void>
  updatePayment: (bookingId: string, amountPaid: number) => Promise<void>
  updateSettings: (settings: PropertySettings) => Promise<void>
  addToWaitlist: (input: NewWaitlistInput) => Promise<string>
  markWaitlistNotified: (entryId: string) => Promise<void>
  markWaitlistBooked: (entryId: string, bookingId: string) => Promise<void>
  removeWaitlistEntry: (entryId: string) => Promise<void>
  approveBookingRequest: (requestId: string, bookingId: string) => Promise<void>
  declineBookingRequest: (requestId: string) => Promise<void>
  sendCommunication: (input: NewCommunicationInput) => Promise<void>
  addMessageTemplate: (input: MessageTemplateInput) => Promise<void>
  updateMessageTemplate: (id: string, input: MessageTemplateInput) => Promise<void>
  deleteMessageTemplate: (id: string) => Promise<void>
  markSuggestionAsRead: (id: string) => Promise<void>
  checkoutFeedback: { booking: Booking; guest: Guest; room: Room } | null
  clearCheckoutFeedback: () => void
  clearPropertyData: () => Promise<void>
}

const GuestplaceContext = createContext<GuestplaceContextValue | null>(null)

export function GuestplaceProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth()
  const [rooms, setRooms] = useState<Room[]>([])
  const [guests, setGuests] = useState<Guest[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([])
  const [bookingRequests, setBookingRequests] = useState<BookingRequest[]>([])
  const [communications, setCommunications] = useState<Communication[]>([])
  const [messageTemplates, setMessageTemplates] = useState<MessageTemplate[]>([])
  const [suggestions, setSuggestions] = useState<GuestSuggestion[]>([])
  const [checkoutFeedback, setCheckoutFeedback] = useState<{
    booking: Booking
    guest: Guest
    room: Room
  } | null>(null)
  const [settings, setSettings] = useState<PropertySettings>(DEFAULT_PROPERTY_SETTINGS)
  const [bookingsLoaded, setBookingsLoaded] = useState(false)
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [roomsLoaded, setRoomsLoaded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const lastPublicSyncSigRef = useRef<string>('')

  const { currentPropertyId, currentProperty, isSuperAdmin, isOrgAdmin } = useTenant()
  const { can, loading: rbacLoading } = useRbac()
  const propertyId = currentPropertyId || profile?.propertyId

  const canViewGuests = isSuperAdmin || isOrgAdmin || can('guests.view')
  const canViewBookings = isSuperAdmin || isOrgAdmin || can('bookings.view')
  const canCreateBookings = isSuperAdmin || isOrgAdmin || can('bookings.create')
  const canUpdateRoomStatus = isSuperAdmin || isOrgAdmin || can('rooms.updateStatus') || can('rooms.update')

  useEffect(() => {
    if (!propertyId) {
      setRooms([])
      setGuests([])
      setBookings([])
      setWaitlist([])
      setCommunications([])
      setMessageTemplates([])
      setSuggestions([])
      setBookingsLoaded(false)
      setSettingsLoaded(false)
      setRoomsLoaded(false)
      setLoading(!profile)
      return
    }

    if (rbacLoading) {
      return
    }

    let ready = false
    setLoading(true)
    setError(null)
    setBookingsLoaded(false)
    setSettingsLoaded(false)
    setRoomsLoaded(false)
    lastPublicSyncSigRef.current = ''

    const markReady = () => {
      if (!ready) {
        ready = true
        setLoading(false)
      }
    }

    const handleFatalError = (err: Error) => {
      setError(err.message)
      markReady()
    }

    const handleSecondaryError = (label: string) => (err: Error) => {
      console.warn(`[GuestplaceContext] ${label} subscription failed:`, err.message)
    }

    const unsubs: Array<() => void> = []

    unsubs.push(
      subscribeToRooms(
        propertyId,
        (data) => {
          setRooms(data)
          setRoomsLoaded(true)
          markReady()
        },
        handleFatalError,
      ),
    )

    unsubs.push(
      subscribeToPropertySettings(
        propertyId,
        (data) => {
          setSettings(data)
          setSettingsLoaded(true)
        },
        handleFatalError,
      ),
    )

    if (canViewGuests) {
      unsubs.push(subscribeToGuests(propertyId, setGuests, handleSecondaryError('guests')))
      unsubs.push(
        subscribeToCommunications(
          propertyId,
          setCommunications,
          handleSecondaryError('communications'),
        ),
      )
      unsubs.push(
        subscribeToMessageTemplates(
          propertyId,
          setMessageTemplates,
          handleSecondaryError('messageTemplates'),
        ),
      )
      unsubs.push(
        subscribeToSuggestions(propertyId, setSuggestions, handleSecondaryError('suggestions')),
      )
    } else {
      setGuests([])
      setCommunications([])
      setMessageTemplates([])
      setSuggestions([])
    }

    if (canViewBookings) {
      unsubs.push(
        subscribeToBookings(
          propertyId,
          (data) => {
            setBookings(data)
            setBookingsLoaded(true)
          },
          handleSecondaryError('bookings'),
        ),
      )
      unsubs.push(
        subscribeToWaitlist(propertyId, setWaitlist, handleSecondaryError('waitlist')),
      )
      unsubs.push(
        subscribeToBookingRequests(
          propertyId,
          setBookingRequests,
          handleSecondaryError('bookingRequests'),
        ),
      )
    } else {
      setBookings([])
      setWaitlist([])
      setBookingRequests([])
      setBookingsLoaded(false)
    }

    return () => {
      for (const unsub of unsubs) unsub()
    }
  }, [propertyId, profile, rbacLoading, canViewGuests, canViewBookings])

  useEffect(() => {
    applyThemeToDocument(settings.accentColor, settings.colorThemeId)
  }, [settings.accentColor, settings.colorThemeId])

  useEffect(() => {
    if (!propertyId || rbacLoading || !canCreateBookings) return
    ensureDefaultMessageTemplates(propertyId).catch(console.error)
  }, [propertyId, rbacLoading, canCreateBookings])

  // Keep sanitized `publicProperties/{propertyId}` in sync with live settings & room availability
  useEffect(() => {
    if (!propertyId || !roomsLoaded || !settingsLoaded || !canUpdateRoomStatus) return

    const syncPayload = {
      name: currentProperty?.name || settings.name,
      code: currentProperty?.code,
      address: currentProperty?.address || settings.address,
      region: currentProperty?.region || settings.region,
      phone: currentProperty?.phone || settings.phone,
      imageUrl: currentProperty?.imageUrl,
      latitude: currentProperty?.latitude,
      longitude: currentProperty?.longitude,
      settings,
      rooms,
    }
    const sig = JSON.stringify({
      propertyId,
      name: syncPayload.name,
      code: syncPayload.code,
      address: syncPayload.address,
      region: syncPayload.region,
      phone: syncPayload.phone,
      imageUrl: syncPayload.imageUrl,
      latitude: syncPayload.latitude,
      longitude: syncPayload.longitude,
      propertyType: settings.propertyType,
      checkInTime: settings.checkInTime,
      checkOutTime: settings.checkOutTime,
      ratesConfigured: Boolean(settings.ratesConfigured),
      showPublicRates: settings.showPublicRates,
      rates: settings.rates,
      hotelRates: settings.hotelRates,
      airbnbRates: settings.airbnbRates,
      houseRules: settings.houseRules,
      roomsSig: rooms.map((r) => [
        r.id,
        r.status,
        r.number,
        r.capacity,
        r.type,
        r.hasAirConditioning,
        r.rateTier,
        r.rateCategoryId,
        r.nightlyPrice,
        r.imageUrl,
        r.amenities,
      ]),
    })

    if (lastPublicSyncSigRef.current === sig) return
    lastPublicSyncSigRef.current = sig
    syncPublicPropertyListing(propertyId, syncPayload).catch((err) => {
      console.warn('[GuestplaceContext] Failed to sync public listing:', err)
    })
  }, [propertyId, currentProperty, rooms, settings, roomsLoaded, settingsLoaded, canUpdateRoomStatus])

  const getGuest = useCallback((id: string) => guests.find((g) => g.id === id), [guests])
  const getRoom = useCallback((id: string) => rooms.find((r) => r.id === id), [rooms])

  const getBookingForRoom = useCallback(
    (roomId: string) =>
      bookings.find(
        (b) =>
          b.roomId === roomId &&
          (b.status === 'checked_in' || (b.status === 'confirmed' && isToday(b.checkIn))),
      ),
    [bookings],
  )

  const getGuestBookings = useCallback(
    (guestId: string) =>
      [...bookings]
        .filter((b) => b.guestId === guestId)
        .sort((a, b) => new Date(b.checkIn).getTime() - new Date(a.checkIn).getTime()),
    [bookings],
  )

  const updateRoomStatus = useCallback(
    async (roomId: string, status: RoomStatus) => {
      if (!propertyId) return
      await updateRoomStatusDb(propertyId, roomId, status)
    },
    [propertyId],
  )

  const markRoomReadyFn = useCallback(
    async (roomId: string) => {
      if (!propertyId) return
      await markRoomReady(propertyId, roomId)
    },
    [propertyId],
  )

  const addRoom = useCallback(
    async (input: RoomInput) => {
      if (!propertyId) return
      const duplicate = rooms.some(
        (r) => r.number.toLowerCase() === input.number.trim().toLowerCase(),
      )
      if (duplicate) throw new Error(`Room ${input.number} already exists`)
      await createRoomRecord(propertyId, input)
    },
    [propertyId, rooms],
  )

  const updateRoom = useCallback(
    async (roomId: string, input: RoomInput) => {
      if (!propertyId) return
      const duplicate = rooms.some(
        (r) =>
          r.id !== roomId &&
          r.number.toLowerCase() === input.number.trim().toLowerCase(),
      )
      if (duplicate) throw new Error(`Room ${input.number} already exists`)
      await updateRoomRecord(propertyId, roomId, input)
    },
    [propertyId, rooms],
  )

  const deleteRoom = useCallback(
    async (roomId: string) => {
      if (!propertyId) return
      const active = bookings.some(
        (b) =>
          b.roomId === roomId &&
          (b.status === 'checked_in' || b.status === 'confirmed'),
      )
      if (active) {
        throw new Error('Cannot delete a room with an active or upcoming booking')
      }
      await deleteRoomRecord(propertyId, roomId)
    },
    [propertyId, bookings],
  )

  const checkIn = useCallback(
    async (bookingId: string) => {
      if (!propertyId) return
      const booking = bookings.find((b) => b.id === bookingId)
      const room = booking ? rooms.find((r) => r.id === booking.roomId) : undefined
      if (!booking) return
      await checkInBooking(propertyId, bookingId, booking.roomId)
      await logActivity(propertyId, {
        action: 'check_in',
        entityType: 'booking',
        entityId: bookingId,
        ...(room ? { details: `Room ${room.number}` } : {}),
        performedBy: user?.uid ?? '',
        performedByName: profile?.displayName ?? 'Staff',
      })
    },
    [propertyId, bookings, rooms, user, profile],
  )

  const checkOut = useCallback(
    async (bookingId: string, settlement?: SettlementInput) => {
      if (!propertyId) return
      const booking = bookings.find((b) => b.id === bookingId)
      const room = booking ? rooms.find((r) => r.id === booking.roomId) : undefined
      const guest = booking ? guests.find((g) => g.id === booking.guestId) : undefined
      if (!booking || !room || !guest) return
      await checkOutBooking(propertyId, bookingId, booking.roomId, settlement)
      const nextAmountPaid =
        settlement && settlement.amountCollected > 0
          ? booking.amountPaid + settlement.amountCollected
          : booking.amountPaid
      const settledBooking: Booking = {
        ...booking,
        status: 'checked_out',
        checkOut: todayISO(),
        amountPaid: nextAmountPaid,
        paymentStatus:
          nextAmountPaid >= booking.totalAmount
            ? 'paid'
            : nextAmountPaid > 0
              ? 'partial'
              : booking.paymentStatus,
        ...(settlement?.paymentMethod ? { paymentMethod: settlement.paymentMethod } : {}),
        ...(settlement?.paymentReference ? { paymentReference: settlement.paymentReference } : {}),
      }
      await preparePostCheckoutFeedback(propertyId, settledBooking, guest, room, settings).catch(
        console.error,
      )
      const settlementDetails =
        settlement && settlement.amountCollected > 0
          ? ` (Settled ₵${settlement.amountCollected} via ${settlement.paymentMethod})`
          : ''
      await logActivity(propertyId, {
        action: 'check_out',
        entityType: 'booking',
        entityId: bookingId,
        details: `Room ${room.number}${settlementDetails}`,
        performedBy: user?.uid ?? '',
        performedByName: profile?.displayName ?? 'Staff',
      })
    },
    [propertyId, bookings, rooms, guests, settings, user, profile],
  )

  const clearCheckoutFeedback = useCallback(() => setCheckoutFeedback(null), [])

  // Auto-heal rooms stuck in 'reserved' status if they have no confirmed booking checking in today
  useEffect(() => {
    if (!propertyId || !roomsLoaded || !bookingsLoaded || !canUpdateRoomStatus || rooms.length === 0) return
    const today = todayISO()
    const stuckReservedRooms = rooms.filter((r) => {
      if (r.status !== 'reserved') return false
      const hasBookingToday = bookings.some(
        (b) => b.roomId === r.id && b.status === 'confirmed' && b.checkIn === today,
      )
      return !hasBookingToday
    })

    for (const r of stuckReservedRooms) {
      updateRoomStatusDb(propertyId, r.id, 'available').catch(console.error)
    }
  }, [propertyId, rooms, bookings, roomsLoaded, bookingsLoaded, canUpdateRoomStatus])

  const createBooking = useCallback(
    async (input: NewBookingInput) => {
      if (!propertyId) throw new Error('Not signed in')
      const room = rooms.find((r) => r.id === input.roomId)
      if (!room) throw new Error('Room not found')
      if (room.status === 'maintenance') throw new Error('Room is currently under maintenance')
      if (input.walkIn && (room.status === 'occupied' || room.status === 'cleaning')) {
        throw new Error(`Room is currently ${room.status} and cannot take a walk-in right now`)
      }
      
      const existingGuest = guests.find((g) => {
        const nameMatch = g.name.trim().toLowerCase() === input.guest.name.trim().toLowerCase()
        if (!nameMatch) return false
        if (input.guest.phone && g.phone) {
          return g.phone.trim() === input.guest.phone.trim()
        }
        return true
      })
      
      const bookingId = await createBookingRecord(
        propertyId,
        input,
        room,
        bookings,
        settings,
        existingGuest?.id,
      )

      if (
        typeof input.customPriceOverride === 'number' &&
        !Number.isNaN(input.customPriceOverride) &&
        input.customPriceOverride >= 0
      ) {
        const standard = calculateBookingTotal(settings.rates, room, input.rateType, {
          hours: input.hours,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          nights: input.nights,
          cleaningFee: input.cleaningFee,
          propertySettings: settings,
        })
        if (input.customPriceOverride !== standard) {
          const reason = input.customPriceReason?.trim()
          await logActivity(propertyId, {
            action: 'price_adjusted',
            entityType: 'booking',
            entityId: bookingId,
            details: `Room ${room.number} (${input.guest.name}): ₵${standard} → ₵${input.customPriceOverride}${reason ? ` · ${reason}` : ''}`,
            performedBy: user?.uid ?? '',
            performedByName: profile?.displayName ?? 'Staff',
          }).catch(console.error)
        }
      }

      return bookingId
    },
    [propertyId, rooms, bookings, settings, guests, user, profile],
  )

  const cancelBooking = useCallback(
    async (bookingId: string) => {
      if (!propertyId) return
      const booking = bookings.find((b) => b.id === bookingId)
      if (!booking) return
      const room = rooms.find((r) => r.id === booking.roomId)
      await cancelBookingRecord(
        propertyId,
        bookingId,
        booking.roomId,
        room?.status ?? 'available',
      )
    },
    [propertyId, bookings, rooms],
  )

  const updatePayment = useCallback(
    async (bookingId: string, amountPaid: number) => {
      if (!propertyId) return
      const booking = bookings.find((b) => b.id === bookingId)
      if (!booking) return
      await updateBookingPayment(propertyId, bookingId, amountPaid, booking.totalAmount)
    },
    [propertyId, bookings],
  )

  const updateSettings = useCallback(
    async (next: PropertySettings) => {
      if (!propertyId) return
      await updatePropertySettings(propertyId, next)
    },
    [propertyId],
  )

  const sendCommunication = useCallback(
    async (input: NewCommunicationInput) => {
      if (!propertyId) throw new Error('Not signed in')
      await createCommunicationRecord(propertyId, input)
    },
    [propertyId],
  )

  const addMessageTemplate = useCallback(
    async (input: MessageTemplateInput) => {
      if (!propertyId) throw new Error('Not signed in')
      await createMessageTemplateRecord(propertyId, input)
    },
    [propertyId],
  )

  const updateMessageTemplate = useCallback(
    async (id: string, input: MessageTemplateInput) => {
      if (!propertyId) throw new Error('Not signed in')
      await updateMessageTemplateRecord(propertyId, id, input)
    },
    [propertyId],
  )

  const deleteMessageTemplate = useCallback(
    async (id: string) => {
      if (!propertyId) throw new Error('Not signed in')
      await deleteMessageTemplateRecord(propertyId, id)
    },
    [propertyId],
  )

  const markSuggestionAsRead = useCallback(async (id: string) => {
    await markSuggestionRead(id)
  }, [])

  const clearAllPropertyData = useCallback(async () => {
    if (!propertyId) return
    await clearPropertyData(propertyId)
  }, [propertyId])

  const addToWaitlist = useCallback(
    async (input: NewWaitlistInput) => {
      if (!propertyId) throw new Error('Not signed in')
      const id = await createWaitlistRecord(propertyId, input)
      await logActivity(propertyId, {
        action: 'waitlist_added',
        entityType: 'booking',
        entityId: id,
        details: `${input.guestName} (${input.checkIn} → ${input.checkOut})`,
        performedBy: user?.uid ?? '',
        performedByName: profile?.displayName ?? 'Staff',
      }).catch(console.error)
      return id
    },
    [propertyId, user, profile],
  )

  const markWaitlistNotified = useCallback(
    async (entryId: string) => {
      if (!propertyId) return
      await updateWaitlistStatus(propertyId, entryId, 'notified', {
        notifiedAt: new Date().toISOString(),
      })
    },
    [propertyId],
  )

  const markWaitlistBooked = useCallback(
    async (entryId: string, bookingId: string) => {
      if (!propertyId) return
      await updateWaitlistStatus(propertyId, entryId, 'booked', {
        convertedBookingId: bookingId,
      })
    },
    [propertyId],
  )

  const removeWaitlistEntry = useCallback(
    async (entryId: string) => {
      if (!propertyId) return
      await deleteWaitlistRecord(propertyId, entryId)
    },
    [propertyId],
  )

  const markBookingNoShow = useCallback(
    async (bookingId: string) => {
      if (!propertyId) return
      const booking = bookings.find((b) => b.id === bookingId)
      if (!booking) return
      const room = rooms.find((r) => r.id === booking.roomId)
      await markBookingNoShowRecord(
        propertyId,
        bookingId,
        booking.roomId,
        room?.status ?? 'available',
      )
      await logActivity(propertyId, {
        action: 'booking_no_show',
        entityType: 'booking',
        entityId: bookingId,
        details: room ? `Room ${room.number}` : undefined,
        performedBy: user?.uid ?? '',
        performedByName: profile?.displayName ?? 'Staff',
      }).catch(console.error)
    },
    [propertyId, bookings, rooms, user, profile],
  )

  const approveBookingRequest = useCallback(
    async (requestId: string, bookingId: string) => {
      if (!propertyId) return
      await updateBookingRequestStatus(propertyId, requestId, 'approved', bookingId)
    },
    [propertyId],
  )

  const declineBookingRequest = useCallback(
    async (requestId: string) => {
      if (!propertyId) return
      await updateBookingRequestStatus(propertyId, requestId, 'declined')
    },
    [propertyId],
  )

  // Live detection: which active waitlisted guests now have an open matching room for their dates?
  const matchingWaitlistOpenings = useMemo<WaitlistOpeningMatch[]>(() => {
    const today = todayISO()
    const matches: WaitlistOpeningMatch[] = []
    for (const entry of waitlist) {
      if (entry.status !== 'waiting' && entry.status !== 'notified') continue
      if (entry.checkOut < today) continue

      const candidates = rooms.filter((r) => {
        if (r.status === 'maintenance') return false
        if (entry.preferredRoomId && r.id !== entry.preferredRoomId) return false
        if (
          entry.preferAirConditioning !== undefined &&
          roomHasAirConditioning(r) !== entry.preferAirConditioning
        ) {
          return false
        }
        return !hasRoomConflict(
          bookings,
          r.id,
          entry.checkIn,
          entry.checkOut,
          entry.checkInTime,
          entry.checkOutTime,
        )
      })

      if (candidates.length > 0) {
        matches.push({ entry, openRooms: candidates })
      }
    }
    return matches
  }, [waitlist, rooms, bookings])

  const value = useMemo(
    () => ({
      rooms,
      guests,
      bookings,
      waitlist,
      bookingRequests,
      matchingWaitlistOpenings,
      communications,
      messageTemplates,
      suggestions,
      settings,
      loading,
      error,
      getGuest,
      getRoom,
      getBookingForRoom,
      getGuestBookings,
      updateRoomStatus,
      markRoomReady: markRoomReadyFn,
      addRoom,
      updateRoom,
      deleteRoom,
      checkIn,
      checkOut,
      createBooking,
      cancelBooking,
      markBookingNoShow,
      updatePayment,
      updateSettings,
      addToWaitlist,
      markWaitlistNotified,
      markWaitlistBooked,
      removeWaitlistEntry,
      approveBookingRequest,
      declineBookingRequest,
      sendCommunication,
      addMessageTemplate,
      updateMessageTemplate,
      deleteMessageTemplate,
      markSuggestionAsRead,
      checkoutFeedback,
      clearCheckoutFeedback,
      clearPropertyData: clearAllPropertyData,
    }),
    [
      rooms,
      guests,
      bookings,
      waitlist,
      bookingRequests,
      matchingWaitlistOpenings,
      communications,
      messageTemplates,
      suggestions,
      settings,
      loading,
      error,
      getGuest,
      getRoom,
      getBookingForRoom,
      getGuestBookings,
      updateRoomStatus,
      markRoomReadyFn,
      addRoom,
      updateRoom,
      deleteRoom,
      checkIn,
      checkOut,
      createBooking,
      cancelBooking,
      markBookingNoShow,
      updatePayment,
      updateSettings,
      addToWaitlist,
      markWaitlistNotified,
      markWaitlistBooked,
      removeWaitlistEntry,
      approveBookingRequest,
      declineBookingRequest,
      sendCommunication,
      addMessageTemplate,
      updateMessageTemplate,
      deleteMessageTemplate,
      markSuggestionAsRead,
      checkoutFeedback,
      clearCheckoutFeedback,
      clearAllPropertyData,
    ],
  )

  return <GuestplaceContext.Provider value={value}>{children}</GuestplaceContext.Provider>
}

export function useGuestplace() {
  const ctx = useContext(GuestplaceContext)
  if (!ctx) throw new Error('useGuestplace must be used within GuestplaceProvider')
  return ctx
}
