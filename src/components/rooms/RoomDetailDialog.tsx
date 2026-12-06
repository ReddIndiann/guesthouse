import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import type { Room, RoomInput, RoomStatus } from '../../types'
import { useRbac } from '../../context/RbacContext'
import { useGuestplace } from '../../context/GuestplaceContext'
import { StatusLabel } from '../ui/StatusLabel'
import { formatPropertyRateSummary, roomHasAirConditioning } from '../../utils/pricing'
import { hasRoomConflict } from '../../utils/bookings'
import { downloadRoomIcal, parseIcalEvents } from '../../utils/ical'
import { addDaysISO, todayISO } from '../../utils/dates'
import { RoomFormDialog } from './RoomFormDialog'
import { CheckoutSettlementModal } from '../bookings/CheckoutSettlementModal'
import type { SettlementInput } from '../../lib/firestore'

interface RoomDetailDialogProps {
  room: Room | null
  guestName?: string
  open: boolean
  onClose: () => void
  onDeleted?: () => void
  onBook?: (roomId: string) => void
}

export function RoomDetailDialog({
  room,
  guestName,
  open,
  onClose,
  onDeleted,
  onBook,
}: RoomDetailDialogProps) {
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const { can } = useRbac()
  const { rooms, settings, bookings, updateRoomStatus, markRoomReady, getBookingForRoom, checkOut, updateRoom, deleteRoom, createBooking } =
    useGuestplace()
  const [newStatus, setNewStatus] = useState<RoomStatus>(room?.status ?? 'available')
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false)
  const [icalNotice, setIcalNotice] = useState<string | null>(null)
  const icalInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (room?.status) {
      setNewStatus(room.status)
    }
  }, [room?.id, room?.status])

  if (!room) return null

  const isAirbnb = settings.propertyType === 'airbnb'
  const isNightlyModel =
    settings.propertyType === 'airbnb' ||
    settings.propertyType === 'hotel' ||
    settings.propertyType === 'resort'

  const activeBooking = getBookingForRoom(room.id)
  const showCheckOut = activeBooking?.status === 'checked_in' && can('bookings.checkout')
  const canUpdateStatus = can('rooms.updateStatus')
  const canEdit = can('rooms.update')
  const canDelete = can('rooms.delete')

  const today = todayISO()
  const hasConflictToday = hasRoomConflict(
    bookings,
    room.id,
    today,
    addDaysISO(today, 1),
    settings.checkInTime,
    settings.checkOutTime,
  )
  const canBook =
    room.status !== 'maintenance' &&
    room.status !== 'occupied' &&
    room.status !== 'cleaning' &&
    !hasConflictToday &&
    can('bookings.create')

  const handleStatusUpdate = () => {
    // If the room is currently occupied with an active booking, require settlement/checkout instead of silent status change
    if (room.status === 'occupied' && newStatus !== 'occupied') {
      const balance = activeBooking ? Math.max(0, activeBooking.totalAmount - (activeBooking.amountPaid || 0)) : 0
      if (activeBooking && balance > 0) {
        setCheckoutModalOpen(true)
        return
      }
    }
    updateRoomStatus(room.id, newStatus)
    onClose()
  }

  const handleCheckOut = () => {
    if (activeBooking) {
      setCheckoutModalOpen(true)
    }
  }

  const handleConfirmCheckout = async (settlement?: SettlementInput) => {
    if (activeBooking) {
      await checkOut(activeBooking.id, settlement)
      setCheckoutModalOpen(false)
      onClose()
    }
  }

  const handleEdit = async (input: RoomInput) => {
    await updateRoom(room.id, input)
  }

  const handleDelete = async () => {
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteRoom(room.id)
      setConfirmDelete(false)
      onClose()
      onDeleted?.()
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete room')
    } finally {
      setDeleting(false)
    }
  }

  const handleImportIcal = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIcalNotice(null)
    try {
      const text = await file.text()
      const events = parseIcalEvents(text)
      if (events.length === 0) {
        setIcalNotice('No future/valid events found in this .ics file.')
        return
      }
      let imported = 0
      let skipped = 0
      for (const ev of events) {
        const conflict = hasRoomConflict(
          bookings,
          room.id,
          ev.checkIn,
          ev.checkOut,
          settings.checkInTime,
          settings.checkOutTime,
        )
        if (conflict) {
          skipped += 1
          continue
        }
        await createBooking({
          roomId: room.id,
          checkIn: ev.checkIn,
          checkOut: ev.checkOut,
          checkInTime: settings.checkInTime,
          checkOutTime: settings.checkOutTime,
          rateType: 'nightly',
          customPriceOverride: 0,
          customPriceReason: 'External iCal sync',
          notes: `Imported from iCal: ${ev.summary}`,
          guest: {
            name: ev.summary || 'External Calendar Block',
            email: '',
            phone: '',
          },
        })
        imported += 1
      }
      setIcalNotice(
        `Imported ${imported} external ${imported === 1 ? 'stay' : 'stays'}${
          skipped > 0 ? ` (${skipped} skipped due to existing bookings)` : ''
        }.`,
      )
    } catch (err) {
      setIcalNotice(err instanceof Error ? err.message : 'Failed to import .ics file')
    } finally {
      if (icalInputRef.current) icalInputRef.current.value = ''
    }
  }

  return (
    <>
      <Dialog open={open && !editOpen} onClose={onClose} fullScreen={fullScreen} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600, fontSize: { xs: '1.125rem', sm: '1.25rem' }, pb: 0 }}>
          {isAirbnb ? `Unit ${room.number}` : `Room ${room.number}`}
        </DialogTitle>
        <DialogContent className="flex flex-col gap-5 pt-4">
          <StatusLabel status={room.status} />

          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-[var(--color-muted)]">Type</dt>
              <dd className="mt-0.5 font-medium capitalize">{room.type}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Floor</dt>
              <dd className="mt-0.5 font-medium">{room.floor}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Capacity</dt>
              <dd className="mt-0.5 font-medium">{room.capacity} guests</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[var(--color-muted)]">
                {isNightlyModel
                  ? 'Nightly rate'
                  : `Rates (${roomHasAirConditioning(room) ? 'Air conditioned' : 'Non-AC'})`}
              </dt>
              <dd className="mt-1 space-y-0.5 font-medium">
                <p className="text-sm text-[var(--color-ink)]">
                  {formatPropertyRateSummary(settings, room)}
                </p>
              </dd>
            </div>
          </dl>

          {room.conditionNotes && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
              <span className="font-semibold">Room note: </span>
              <span>{room.conditionNotes}</span>
            </div>
          )}

          {room.amenities.length > 0 && (
            <p className="text-sm text-[var(--color-muted)]">
              {room.amenities.join(' · ')}
            </p>
          )}

          {guestName && (
            <div className="rounded-xl bg-[var(--color-cream)] px-4 py-3">
              <p className="text-xs text-[var(--color-muted)]">Guest</p>
              <p className="font-medium">{guestName}</p>
            </div>
          )}

          {showCheckOut && (
            <Button variant="contained" onClick={handleCheckOut} fullWidth size="large">
              Check out
            </Button>
          )}

          {canBook && onBook && (
            <Button
              variant="contained"
              onClick={() => {
                onBook(room.id)
                onClose()
              }}
              fullWidth
              size="large"
            >
              Walk-in guest
            </Button>
          )}

          {room.status === 'cleaning' && canUpdateStatus && (
            <Button
              variant="contained"
              onClick={() => {
                markRoomReady(room.id)
                onClose()
              }}
              fullWidth
              size="large"
            >
              Mark ready
            </Button>
          )}

          {canUpdateStatus && room.status !== 'cleaning' && (
            <FormControl fullWidth size="small">
              <InputLabel>Change status</InputLabel>
              <Select
                label="Change status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as RoomStatus)}
              >
                <MenuItem value="available">Available</MenuItem>
                <MenuItem value="cleaning">Cleaning</MenuItem>
                <MenuItem value="maintenance">Maintenance</MenuItem>
                <MenuItem value="reserved">Reserved</MenuItem>
              </Select>
            </FormControl>
          )}

          {(canEdit || canDelete) && (
            <div className="space-y-3 border-t border-[var(--color-line)] pt-4">
              <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)]/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--color-ink)]">
                    Calendar Sync (iCal / .ics)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => downloadRoomIcal(settings.name || 'Haven Canyon', room, bookings)}
                      className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--color-ink)] hover:bg-[var(--color-cream)]"
                    >
                      Export .ics
                    </button>
                    {can('bookings.create') && (
                      <>
                        <input
                          ref={icalInputRef}
                          type="file"
                          accept=".ics,text/calendar"
                          onChange={handleImportIcal}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => icalInputRef.current?.click()}
                          className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
                        >
                          Import .ics
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {icalNotice && (
                  <p className="text-[11px] text-[var(--color-muted)]">{icalNotice}</p>
                )}
              </div>

              <div className="flex gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="flex-1 rounded-lg border border-[var(--color-line)] py-2 text-sm font-medium"
                  >
                    Edit details
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex-1 rounded-lg py-2 text-sm font-medium text-rose-600"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
        <DialogActions
          sx={{
            px: { xs: 2, sm: 3 },
            pb: { xs: 2, sm: 3 },
            pt: 1,
            flexDirection: { xs: 'column-reverse', sm: 'row' },
            gap: 1,
            '& > button': { width: { xs: '100%', sm: 'auto' }, m: '0 !important' },
          }}
        >
          <Button onClick={onClose} color="inherit" size="large">
            Close
          </Button>
          {canUpdateStatus && room.status !== 'cleaning' && (
            <Button variant="contained" onClick={handleStatusUpdate} size="large">
              Save status
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <RoomFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSubmit={handleEdit}
        initial={room}
        existingNumbers={rooms.map((r) => r.number)}
        propertyType={settings.propertyType}
      />

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Delete room {room.number}?</DialogTitle>
        <DialogContent>
          <p className="text-sm text-[var(--color-muted)]">
            This permanently removes the room. You cannot delete a room with an active booking.
          </p>
          {deleteError && (
            <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{deleteError}</p>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={() => setConfirmDelete(false)} color="inherit">
            Cancel
          </Button>
          <Button onClick={handleDelete} color="error" variant="contained" disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete room'}
          </Button>
        </DialogActions>
      </Dialog>

      <CheckoutSettlementModal
        open={checkoutModalOpen}
        onClose={() => setCheckoutModalOpen(false)}
        booking={activeBooking || null}
        room={room}
        guestName={guestName}
        onConfirmCheckout={handleConfirmCheckout}
      />
    </>
  )
}
