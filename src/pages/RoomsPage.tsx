import { useMemo, useState } from 'react'
import { NewBookingDialog } from '../components/bookings/NewBookingDialog'
import { WalkInDialog } from '../components/bookings/WalkInDialog'
import { RoomCard } from '../components/rooms/RoomCard'
import { RoomDetailDialog } from '../components/rooms/RoomDetailDialog'
import { BulkAddRoomsDialog } from '../components/rooms/BulkAddRoomsDialog'
import { RoomFormDialog } from '../components/rooms/RoomFormDialog'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { useRbac } from '../context/RbacContext'
import { useGuestplace } from '../context/GuestplaceContext'
import type { Room, RoomInput, RoomStatus } from '../types'

const filters: { value: RoomStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'available', label: 'Free' },
  { value: 'occupied', label: 'Busy' },
  { value: 'reserved', label: 'Booked' },
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'maintenance', label: 'Maintenance' },
]

const DEMO_ROOM_NUMBERS = ['101', '102', '103', '201', '202', '203', '301', '302']

function hasDemoRooms(rooms: Room[]) {
  if (rooms.length !== DEMO_ROOM_NUMBERS.length) return false
  const numbers = new Set(rooms.map((r) => r.number))
  return DEMO_ROOM_NUMBERS.every((n) => numbers.has(n))
}

export function RoomsPage() {
  const { can } = useRbac()
  const { rooms, settings, bookings, getGuest, addRoom, clearPropertyData } = useGuestplace()
  const [statusFilter, setStatusFilter] = useState<RoomStatus | 'all'>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [acFilter, setAcFilter] = useState<'all' | 'ac' | 'non_ac'>('all')
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [bulkAddOpen, setBulkAddOpen] = useState(false)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [bookingRoomId, setBookingRoomId] = useState<string | undefined>()
  const [clearing, setClearing] = useState(false)

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: rooms.length }
    for (const r of rooms) {
      counts[r.status] = (counts[r.status] || 0) + 1
    }
    return counts
  }, [rooms])

  const filteredRooms = useMemo(() => {
    return rooms
      .filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter))
      .filter((r) => (typeFilter === 'all' ? true : r.type === typeFilter))
      .filter((r) =>
        acFilter === 'all' ? true : acFilter === 'ac' ? r.hasAirConditioning : !r.hasAirConditioning,
      )
      .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true, sensitivity: 'base' }))
  }, [rooms, statusFilter, typeFilter, acFilter])

  const floors = useMemo(
    () => [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b),
    [rooms],
  )

  const roomNumbers = useMemo(() => rooms.map((r) => r.number), [rooms])

  const getGuestForRoom = (roomId: string) => {
    const booking = bookings.find((b) => b.roomId === roomId && b.status === 'checked_in')
    return booking ? getGuest(booking.guestId)?.name : undefined
  }

  const handleAddRoom = async (input: RoomInput) => {
    await addRoom(input)
  }

  const handleClearDemoData = async () => {
    if (
      !window.confirm(
        'Remove all demo rooms, guests, and bookings? This cannot be undone.',
      )
    ) {
      return
    }
    setClearing(true)
    try {
      await clearPropertyData()
    } finally {
      setClearing(false)
    }
  }

  const showDemoBanner = hasDemoRooms(rooms) && can('rooms.delete')

  const isAirbnb = settings.propertyType === 'airbnb'
  const isHotel = settings.propertyType === 'hotel'
  const pageTitle = isAirbnb ? 'Units & Apartments' : isHotel ? 'Rooms & Suites' : 'Rooms'
  const pageSubtitle = isAirbnb ? 'Tap an apartment for turnover status, door PIN & details' : 'Tap a room for details'
  const addBtnLabel = isAirbnb ? '+ Add unit' : '+ Add room'

  return (
    <div>
      <PageHeader
        title={pageTitle}
        subtitle={pageSubtitle}
        action={
          can('rooms.create') ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBulkAddOpen(true)}
                className="rounded-lg border border-[var(--color-line)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-cream)] transition"
              >
                + Bulk add
              </button>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white"
              >
                {addBtnLabel}
              </button>
            </div>
          ) : undefined
        }
      />

      {showDemoBanner && (
        <Panel className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-[var(--color-ink)]">Demo data detected</p>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              These rooms were loaded from the old sample setup. Clear them to start with an empty
              list and add your own rooms.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearDemoData}
            disabled={clearing}
            className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 disabled:opacity-50"
          >
            {clearing ? 'Removing…' : 'Remove demo data'}
          </button>
        </Panel>
      )}

      {rooms.length > 0 && (
        <div className="mb-6 space-y-3 sm:mb-8">
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            {filters.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`shrink-0 rounded-full px-3.5 py-2 text-sm transition-colors active:scale-95 sm:py-1.5 ${
                  statusFilter === f.value
                    ? 'bg-[var(--color-accent)] text-white'
                    : 'bg-white text-[var(--color-muted)]'
                }`}
              >
                {f.label}{' '}
                <span className="ml-1 text-xs opacity-75">({statusCounts[f.value] || 0})</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { value: 'all', label: 'All Types' },
                { value: 'single', label: 'Single' },
                { value: 'double', label: 'Double' },
                { value: 'deluxe', label: 'Deluxe' },
                { value: 'suite', label: 'Suite' },
              ] as const
            ).map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTypeFilter(t.value)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  typeFilter === t.value
                    ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
                    : 'border-[var(--color-line)] bg-white text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {t.label}
              </button>
            ))}

            <span className="mx-1 h-4 w-px bg-[var(--color-line)]" />

            {(
              [
                { value: 'all', label: 'AC & Non-AC' },
                { value: 'ac', label: 'AC Only' },
                { value: 'non_ac', label: 'Non-AC' },
              ] as const
            ).map((a) => (
              <button
                key={a.value}
                type="button"
                onClick={() => setAcFilter(a.value)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  acFilter === a.value
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                    : 'border-[var(--color-line)] bg-white text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {rooms.length === 0 ? (
        <Panel className="py-12 text-center sm:py-16">
          <p className="text-lg font-medium text-[var(--color-ink)]">No rooms yet</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--color-muted)]">
            Add your guest house rooms here — number, floor, type, and nightly rate. You can edit
            or remove them anytime.
          </p>
          {can('rooms.create') ? (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="mt-6 rounded-lg bg-[var(--color-accent)] px-5 py-2.5 text-sm font-medium text-white"
            >
              Add your first room
            </button>
          ) : (
            <p className="mt-6 text-sm text-[var(--color-muted)]">
              Ask an administrator to add rooms for this property.
            </p>
          )}
        </Panel>
      ) : (
        floors.map((floor) => {
          const floorRooms = filteredRooms.filter((r) => r.floor === floor)
          if (floorRooms.length === 0) return null

          return (
            <section key={floor} className="mb-8 sm:mb-10">
              <p className="mb-3 text-xs font-medium uppercase tracking-wide text-[var(--color-muted)] sm:mb-4">
                Floor {floor}
              </p>
              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:gap-4">
                {floorRooms.map((room) => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    guestName={getGuestForRoom(room.id)}
                    onClick={() => setSelectedRoom(room)}
                  />
                ))}
              </div>
            </section>
          )
        })
      )}

      <BulkAddRoomsDialog
        open={bulkAddOpen}
        onClose={() => setBulkAddOpen(false)}
        existingRooms={rooms}
        onAddRoom={addRoom}
      />
      <RoomDetailDialog
        room={selectedRoom}
        guestName={selectedRoom ? getGuestForRoom(selectedRoom.id) : undefined}
        open={!!selectedRoom}
        onClose={() => setSelectedRoom(null)}
        onDeleted={() => setSelectedRoom(null)}
        onBook={(roomId) => {
          setBookingRoomId(roomId)
          setWalkInOpen(true)
        }}
      />

      <RoomFormDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={handleAddRoom}
        existingNumbers={roomNumbers}
        propertyType={settings.propertyType}
      />

      <WalkInDialog
        open={walkInOpen}
        onClose={() => {
          setWalkInOpen(false)
          setBookingRoomId(undefined)
        }}
        preselectedRoomId={bookingRoomId}
      />

      <NewBookingDialog
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
      />
    </div>
  )
}
