import { useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { addDoc, collection } from 'firebase/firestore'
import { db } from '../lib/firebase'

export function GuestServicePage() {
  const { propertyId } = useParams<{ propertyId: string }>()
  const [searchParams] = useSearchParams()
  const prefilledRoom = searchParams.get('room') || ''
  const prefilledGuest = searchParams.get('guest') || ''
  const [kind, setKind] = useState<'room_service' | 'complaint'>('room_service')
  const [roomNumber, setRoomNumber] = useState(prefilledRoom)
  const [guestName, setGuestName] = useState(prefilledGuest)
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!propertyId || !title.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      const urgentKeywords = ['ac', 'air', 'water', 'leak', 'power', 'light', 'lock', 'door', 'wifi', 'plumb', 'broken', 'noise']
      const textLower = `${title} ${notes}`.toLowerCase()
      const isUrgent = urgentKeywords.some((kw) => textLower.includes(kw))

      await addDoc(collection(db, 'serviceRequests'), {
        propertyId,
        kind,
        roomNumber: roomNumber.trim() || 'Lobby / General',
        guestName: guestName.trim() || 'Guest',
        title: title.trim(),
        notes: notes.trim(),
        priority: kind === 'complaint' ? (isUrgent ? 'high' : 'medium') : 'low',
        status: 'open',
        source: 'guest',
        createdAt: new Date().toISOString(),
      })
      setSubmitted(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send request. Please contact front desk.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--color-cream)] text-[var(--color-ink)]">
      <header className="border-b border-[var(--color-line)] bg-white/90 px-4 py-3.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src="/haven-canyon-logo.webp" alt="Haven Canyon" className="h-9 w-auto object-contain" />
          </Link>
          <span className="text-xs font-medium text-[var(--color-muted)]">Guest Request</span>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-8">
        <div className="rounded-2xl border border-[var(--color-line)] bg-white p-6 shadow-xs">
          {submitted ? (
            <div className="py-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h1 className="text-lg font-semibold">Request Sent!</h1>
              <p className="text-sm text-[var(--color-muted)]">
                Our front desk team has received your {kind === 'complaint' ? 'report' : 'request'} and will attend to it shortly.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false)
                  setTitle('')
                  setNotes('')
                }}
                className="mt-2 rounded-xl bg-[var(--color-accent)] px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 transition"
              >
                Send Another Request
              </button>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-semibold tracking-tight">Room Service &amp; Support</h1>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                Need extra towels, room service, or have an issue with your room? Let us know below.
              </p>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setKind('room_service')}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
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
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      kind === 'complaint'
                        ? 'border-rose-500 bg-rose-50 text-rose-700'
                        : 'border-[var(--color-line)] bg-white text-[var(--color-muted)]'
                    }`}
                  >
                    Report an Issue
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium">Room Number *</span>
                    <input
                      type="text"
                      required
                      readOnly={Boolean(prefilledRoom)}
                      value={roomNumber}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      placeholder="e.g. 104"
                      className={`rounded-lg border border-[var(--color-line)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)] ${
                        prefilledRoom
                          ? 'bg-stone-100 text-[var(--color-muted)] cursor-not-allowed'
                          : 'bg-[var(--color-cream)]'
                      }`}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium">Your Name</span>
                    <input
                      type="text"
                      readOnly={Boolean(prefilledGuest)}
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Optional"
                      className={`rounded-lg border border-[var(--color-line)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)] ${
                        prefilledGuest
                          ? 'bg-stone-100 text-[var(--color-muted)] cursor-not-allowed'
                          : 'bg-[var(--color-cream)]'
                      }`}
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">
                    {kind === 'room_service' ? 'What do you need? *' : 'What is the issue? *'}
                  </span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      kind === 'room_service'
                        ? 'e.g. Extra towels, water, breakfast'
                        : 'e.g. AC not cooling, Wi-Fi issue'
                    }
                    className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Additional Details</span>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Any extra details for our team…"
                    className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
                  />
                </label>

                {error && (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !title.trim() || !roomNumber.trim()}
                  className="w-full rounded-xl bg-[var(--color-accent)] py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 transition"
                >
                  {submitting ? 'Sending…' : 'Send to Front Desk'}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
