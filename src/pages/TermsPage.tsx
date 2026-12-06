import { Link } from 'react-router-dom'

export function TermsPage() {
  return (
    <div className="min-h-dvh bg-[var(--color-cream)] text-[var(--color-ink)]">
      <header className="border-b border-[var(--color-line)] bg-white/90 px-4 py-4 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <Link to="/login" className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-ink)] text-xs font-bold text-white">
              HC
            </div>
            <span className="font-semibold tracking-tight">Haven Canyon</span>
          </Link>
          <div className="flex items-center gap-4 text-xs font-medium text-[var(--color-muted)]">
            <Link to="/privacy" className="hover:text-[var(--color-ink)]">
              Privacy Policy
            </Link>
            <Link
              to="/login"
              className="rounded-lg bg-[var(--color-ink)] px-3 py-1.5 text-white hover:opacity-90"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="rounded-2xl border border-[var(--color-line)] bg-white p-6 sm:p-10 shadow-xs space-y-6">
          <div className="border-b border-[var(--color-line)] pb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
              Legal
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">Terms of Service</h1>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Last updated: {new Date().getFullYear()}
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">1. Acceptance of Terms</h2>
            <p>
              By registering an organization, activating an invitation, or using Haven Canyon
              (“the Platform”), you agree to these Terms of Service on behalf of yourself and the
              hospitality business you represent.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">2. Accounts, Branches &amp; Access</h2>
            <p>
              Organization Administrators are responsible for managing staff accounts, role
              permissions, branch quotas, and keeping login credentials secure. Each branch’s
              public stay page, rates, and availability are controlled by the property’s
              administrators.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">3. Acceptable Use</h2>
            <p>
              You agree to use Haven Canyon solely for lawful hospitality operations—managing rooms,
              reservations, guest records, housekeeping, and shift accounting. You may not attempt
              to access another organization’s data, bypass security controls, or misuse guest
              contact information.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">4. Data Ownership &amp; Guest Records</h2>
            <p>
              You retain ownership of all property, booking, financial, and guest data you enter into
              Haven Canyon. You are responsible for ensuring that guest records (including phone
              numbers, emails, and ID numbers) are collected and handled in compliance with
              applicable local data protection laws.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">5. Service Availability &amp; Suspension</h2>
            <p>
              We strive for reliable uptime but do not guarantee uninterrupted service. Haven Canyon
              reserves the right to suspend or terminate workspaces that violate these terms,
              exceed plan limits without authorization, or remain unpaid.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">6. Limitation of Liability</h2>
            <p>
              Haven Canyon is provided “as is.” To the maximum extent permitted by law, Haven Canyon is
              not liable for indirect, incidental, or consequential damages, including lost
              bookings, cash-drawer discrepancies, or third-party payment/messaging outages.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">7. Contact</h2>
            <p>
              Questions about these Terms? Contact us at{' '}
              <a
                href="mailto:support@havencanyon.app"
                className="font-medium text-[var(--color-accent)] hover:underline"
              >
                support@havencanyon.app
              </a>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
