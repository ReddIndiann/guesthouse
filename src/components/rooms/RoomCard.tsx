import type { Room } from '../../types'
import { useGuestplace } from '../../context/GuestplaceContext'
import { formatPropertyRateSummary, roomHasAirConditioning } from '../../utils/pricing'
import { StatusLabel } from '../ui/StatusLabel'

interface RoomCardProps {
  room: Room
  guestName?: string
  onClick: () => void
}

export function RoomCard({ room, guestName, onClick }: RoomCardProps) {
  const { settings } = useGuestplace()
  const hasAC = roomHasAirConditioning(room)

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[112px] rounded-2xl border border-[var(--color-line)] bg-white p-4 text-left transition-colors hover:border-[var(--color-ink)]/30 active:scale-[0.98] sm:min-h-0 sm:p-5"
    >
      {room.imageUrl && (
        <div className="-mx-4 -mt-4 mb-3 h-28 overflow-hidden rounded-t-2xl border-b border-[var(--color-line)] sm:-mx-5 sm:-mt-5">
          <img src={room.imageUrl} alt={room.number} className="h-full w-full object-cover" />
        </div>
      )}
      <div className="flex items-start justify-between gap-2">
        <span className="text-2xl font-semibold tracking-tight text-[var(--color-ink)]">
          {room.number}
        </span>
        <StatusLabel status={room.status} />
      </div>
      <p className="mt-1.5 text-xs capitalize text-[var(--color-muted)]">
        {room.type} · {hasAC ? 'AC' : 'Non-AC'} · {room.capacity} {room.capacity === 1 ? 'guest' : 'guests'}
      </p>
      <p className="mt-3 text-xs font-medium text-[var(--color-ink)]">
        {formatPropertyRateSummary(settings, room)}
      </p>
      {guestName && (
        <p className="mt-1 truncate text-xs text-[var(--color-accent)]">{guestName}</p>
      )}
      {room.conditionNotes && (
        <p className="mt-1 truncate text-[11px] text-amber-800">{room.conditionNotes}</p>
      )}
    </button>
  )
}
