import { useAuth } from '../../context/AuthContext'

interface OrgStatusScreenProps {
  status: 'suspended' | 'rejected'
  organizationName?: string
  reason?: string
}

export function OrgStatusScreen({ status, organizationName, reason }: OrgStatusScreenProps) {
  const { signOut } = useAuth()
  const isSuspended = status === 'suspended'

  return (
    <div className="min-h-screen bg-[var(--color-cream)] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl p-8 border border-[var(--color-line)] shadow-sm text-center space-y-6">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${
            isSuspended
              ? 'bg-amber-50 border-amber-200 text-amber-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--color-ink)]">
            {isSuspended ? 'Workspace suspended' : 'Application not approved'}
          </h1>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            {isSuspended ? (
              <>
                Access to{' '}
                <strong className="text-[var(--color-ink)] font-medium">
                  {organizationName || 'your workspace'}
                </strong>{' '}
                is currently suspended. Please contact your platform administrator to restore access.
              </>
            ) : (
              <>
                The application for{' '}
                <strong className="text-[var(--color-ink)] font-medium">
                  {organizationName || 'your organization'}
                </strong>{' '}
                was not approved at this time.
              </>
            )}
          </p>
        </div>

        {reason && (
          <div className="rounded-xl bg-[var(--color-cream)] p-4 text-left border border-[var(--color-line)] text-xs text-[var(--color-muted)]">
            <p className="font-semibold text-[var(--color-ink)] mb-1">Details</p>
            <p>{reason}</p>
          </div>
        )}

        <div className="pt-1">
          <button
            type="button"
            onClick={() => signOut()}
            className="w-full rounded-lg border border-[var(--color-line)] bg-white py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-cream)] transition"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  )
}
