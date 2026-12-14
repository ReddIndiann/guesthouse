import { useEffect, useMemo, useState } from 'react'
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { generateGeminiInsight, isGeminiConfigured } from '../lib/gemini'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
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
  const [entries, setEntries] = useState<ServiceEntry[]>([])
  const [copiedLink, setCopiedLink] = useState(false)
  const [draftingId, setDraftingId] = useState<string | null>(null)
  const [draftReplies, setDraftReplies] = useState<Record<string, string>>({})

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

  const updateStatus = async (id: string, status: EntryStatus) => {
    await updateDoc(doc(db, 'serviceRequests', id), { status })
  }

  const removeEntry = async (entry: ServiceEntry) => {
    if (!window.confirm(`Delete "${entry.title}"?`)) return
    await deleteDoc(doc(db, 'serviceRequests', entry.id))
  }

  const handleDraftReply = async (entry: ServiceEntry) => {
    setDraftingId(entry.id)
    try {
      const prompt = `Write a short, polite 2-sentence hospitality front-desk reply to a guest (${entry.guestName || 'Guest'} in ${entry.roomLabel || entry.roomNumber || 'their room'}) regarding their ${entry.kind === 'complaint' ? 'complaint' : 'room service request'}: "${entry.title}". Notes: "${entry.notes || 'none'}".`
      const text = await generateGeminiInsight(prompt)
      if (text) {
        setDraftReplies((prev) => ({ ...prev, [entry.id]: text }))
      }
    } finally {
      setDraftingId(null)
    }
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

      {/* Entries Queue (from Guest Requests) */}
      <Panel>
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
                      {isGeminiConfigured() && (
                        <button
                          type="button"
                          disabled={draftingId === entry.id}
                          onClick={() => handleDraftReply(entry)}
                          className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-accent)] disabled:opacity-50 transition"
                        >
                          {draftingId === entry.id ? 'Drafting…' : 'AI Reply'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeEntry(entry)}
                        className="rounded-lg px-2 py-1 text-xs text-rose-600 hover:bg-rose-50 transition"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  {draftReplies[entry.id] && (
                    <div className="mt-3 rounded-lg border border-[var(--color-line)] bg-white p-3 text-xs text-[var(--color-ink)]">
                      <p className="font-semibold text-[var(--color-muted)] mb-1">Suggested Reply:</p>
                      <p>{draftReplies[entry.id]}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
      </Panel>
    </div>
  )
}
