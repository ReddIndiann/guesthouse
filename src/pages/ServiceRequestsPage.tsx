import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { useGuestplace } from '../context/GuestplaceContext'
import { useTenant } from '../context/TenantContext'
import { formatMoney } from '../utils/currency'

type EntryKind = 'room_service' | 'complaint'
type EntryStatus = 'open' | 'in_progress' | 'resolved'
type Priority = 'low' | 'medium' | 'high'

interface ServiceEntry {
  id: string
  propertyId?: string
  kind: EntryKind
  roomNumber?: string
  roomLabel?: string
  guestName?: string
  source?: 'guest' | 'staff'
  title: string
  notes: string
  priority: Priority
  chargeAmount?: number
  status: EntryStatus
  createdAt: string
}

export function ServiceRequestsPage() {
  const { currentPropertyId } = useTenant()
  const { rooms } = useGuestplace()
  const [entries, setEntries] = useState<ServiceEntry[]>([])
  const [copiedLink, setCopiedLink] = useState(false)

  useEffect(() => {
    if (!currentPropertyId) return
    const q = query(collection(db, 'serviceRequests'), where('propertyId', '==', currentPropertyId))
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceEntry, 'id'>) }))
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        setEntries(list)
      },
      (err) => {
        console.warn('[ServiceRequestsPage] subscription failed:', err.message)
      },
    )
  }, [currentPropertyId])

  const [filterKind, setFilterKind] = useState<'all' | EntryKind>('all')
  const [kind, setKind] = useState<EntryKind>('room_service')
  const [roomId, setRoomId] = useState('')
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [charge, setCharge] = useState('')

  const openComplaints = useMemo(
    () => entries.filter((e) => e.kind === 'complaint' && e.status !== 'resolved').length,
    [entries],
  )
  const pendingService = useMemo(
    () => entries.filter((e) => e.kind === 'room_service' && e.status !== 'resolved').length,
    [entries],
  )
  const resolvedCount = useMemo(
    () => entries.filter((e) => e.status === 'resolved').length,
    [entries],
  )

  const filtered = useMemo(
    () => (filterKind === 'all' ? entries : entries.filter((e) => e.kind === filterKind)),
    [entries, filterKind],
  )

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !currentPropertyId) return
    const room = rooms.find((r) => r.id === roomId)
    const parsedCharge = charge.trim() ? parseFloat(charge) : undefined

    await addDoc(collection(db, 'serviceRequests'), {
      propertyId: currentPropertyId,
      kind,
      roomNumber: room ? room.number : 'General / Lobby',
      roomLabel: room ? `Room ${room.number}` : 'General / Lobby',
      title: title.trim(),
      notes: notes.trim(),
      priority,
      chargeAmount: parsedCharge && !isNaN(parsedCharge) ? parsedCharge : null,
      status: 'open',
      source: 'staff',
      createdAt: new Date().toISOString(),
    })

    setTitle('')
    setNotes('')
    setCharge('')
  }

  const updateStatus = async (id: string, status: EntryStatus) => {
    await updateDoc(doc(db, 'serviceRequests', id), { status })
  }

  const removeEntry = async (entry: ServiceEntry) => {
    if (!window.confirm(`Delete "${entry.title}"?`)) return
    await deleteDoc(doc(db, 'serviceRequests', entry.id))
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title="Room Service & Complaints"
          subtitle="Guest requests, extra items, and complaints in one place"
        />
        {currentPropertyId && (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(`${window.location.origin}/guest-service/${currentPropertyId}`)
              setCopiedLink(true)
              setTimeout(() => setCopiedLink(false), 2000)
            }}
            className="rounded-xl border border-[var(--color-line)] bg-white px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-cream)] transition shadow-2xs"
          >
            {copiedLink ? 'Guest Link Copied!' : 'Copy Guest Request Link'}
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="mb-6 grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-[var(--color-line)] bg-white p-3.5">
          <p className="text-[11px] font-medium text-[var(--color-muted)]">Pending Room Service</p>
          <p className="mt-1 text-xl font-semibold text-sky-700">{pendingService}</p>
        </div>
        <div className="rounded-xl border border-[var(--color-line)] bg-white p-3.5">
          <p className="text-[11px] font-medium text-[var(--color-muted)]">Open Complaints</p>
          <p className="mt-1 text-xl font-semibold text-rose-700">{openComplaints}</p>
        </div>
        <div className="rounded-xl border border-[var(--color-line)] bg-white p-3.5">
          <p className="text-[11px] font-medium text-[var(--color-muted)]">Resolved</p>
          <p className="mt-1 text-xl font-semibold text-emerald-700">{resolvedCount}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* New Request / Complaint Form */}
        <Panel className="lg:col-span-4 h-fit">
          <h2 className="mb-4 text-sm font-semibold text-[var(--color-ink)]">New Entry</h2>
          <form onSubmit={handleAdd} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setKind('room_service')}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  kind === 'room_service'
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                    : 'border-[var(--color-line)] bg-white text-[var(--color-muted)]'
                }`}
              >
                Room Service
              </button>
              <button
                type="button"
                onClick={() => setKind('complaint')}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  kind === 'complaint'
                    ? 'border-rose-500 bg-rose-50 text-rose-700'
                    : 'border-[var(--color-line)] bg-white text-[var(--color-muted)]'
                }`}
              >
                Complaint
              </button>
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-[var(--color-ink)]">Room</span>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
              >
                <option value="">General / Lobby</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Room {r.number} ({r.type})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-[var(--color-ink)]">
                {kind === 'room_service' ? 'Item / Request *' : 'Issue / Complaint *'}
              </span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  kind === 'room_service'
                    ? 'e.g. Extra towels, Breakfast tray'
                    : 'e.g. AC not cooling, Wi-Fi slow'
                }
                className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-[var(--color-ink)]">Priority</span>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-2.5 py-2 text-xs outline-none focus:border-[var(--color-accent)]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>

              {kind === 'room_service' && (
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium text-[var(--color-ink)]">
                    Charge (GHS)
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={charge}
                    onChange={(e) => setCharge(e.target.value)}
                    placeholder="Optional"
                    className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-2.5 py-2 text-xs outline-none focus:border-[var(--color-accent)]"
                  />
                </label>
              )}
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-[var(--color-ink)]">Notes</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional details…"
                className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-xs outline-none focus:border-[var(--color-accent)]"
              />
            </label>

            <button
              type="submit"
              className="w-full rounded-xl bg-[var(--color-accent)] py-2.5 text-sm font-medium text-white hover:opacity-90 transition"
            >
              Add {kind === 'room_service' ? 'Request' : 'Complaint'}
            </button>
          </form>
        </Panel>

        {/* Entries List */}
        <Panel className="lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">Activity Queue</h2>
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'room_service', label: 'Room Service' },
                  { id: 'complaint', label: 'Complaints' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterKind(tab.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    filterKind === tab.id
                      ? 'bg-[var(--color-ink)] text-white'
                      : 'bg-[var(--color-cream)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--color-muted)]">
              No room service requests or complaints logged yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {filtered.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)]/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            entry.kind === 'complaint'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {entry.kind === 'complaint' ? 'Complaint' : 'Room Service'}
                        </span>
                        <span className="text-xs font-semibold text-[var(--color-ink)]">
                          {entry.roomLabel || (entry.roomNumber ? `Room ${entry.roomNumber}` : 'General / Lobby')}
                        </span>
                        {entry.source === 'guest' && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            Guest{entry.guestName ? ` · ${entry.guestName}` : ''}
                          </span>
                        )}
                        {entry.chargeAmount != null && (
                          <span className="text-xs font-medium text-emerald-700">
                            {formatMoney(entry.chargeAmount)}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-[var(--color-ink)]">
                        {entry.title}
                      </p>
                      {entry.notes && (
                        <p className="mt-0.5 text-xs text-[var(--color-muted)]">{entry.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={entry.status}
                        onChange={(e) => updateStatus(entry.id, e.target.value as EntryStatus)}
                        className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--color-ink)]"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry)}
                        className="rounded-lg px-2 py-1 text-xs text-rose-600 hover:bg-rose-50 transition"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
