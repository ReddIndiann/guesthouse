import { useEffect, useState } from 'react'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { db } from '../../lib/firebase'

interface AuditEntry {
  id: string
  propertyId?: string
  action: string
  actorName?: string
  actorEmail?: string
  warnings?: string[]
  createdAt?: string
}

export function AdminAuditTab() {
  const [logs, setLogs] = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(50))
    return onSnapshot(
      q,
      (snap) => {
        setLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditEntry, 'id'>) })))
        setLoading(false)
      },
      () => setLoading(false),
    )
  }, [])

  if (loading) {
    return <p className="py-12 text-center text-sm text-[var(--color-muted)]">Loading audit logs…</p>
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-[var(--color-ink)]">Platform Audit Logs</h3>
        <p className="text-xs text-[var(--color-muted)]">
          Recent rate changes, settings updates, and administrative actions across branches.
        </p>
      </div>

      {logs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-line)] bg-white p-8 text-center text-sm text-[var(--color-muted)]">
          No audit logs recorded yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--color-line)] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--color-cream)] text-[var(--color-muted)]">
              <tr>
                <th className="px-4 py-2.5 font-medium">When</th>
                <th className="px-4 py-2.5 font-medium">Actor</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Property</th>
                <th className="px-4 py-2.5 font-medium">Notes / Warnings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-line)]">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-[var(--color-cream)]/40">
                  <td className="px-4 py-2.5 whitespace-nowrap text-[var(--color-muted)]">
                    {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[var(--color-ink)]">
                    {log.actorName || log.actorEmail || 'System'}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{log.action}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--color-muted)]">
                    {log.propertyId || '—'}
                  </td>
                  <td className="px-4 py-2.5 text-amber-800">
                    {log.warnings && log.warnings.length > 0 ? log.warnings.join('; ') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
