import { Link } from 'react-router-dom'

export function PrivacyPage() {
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
            <Link to="/terms" className="hover:text-[var(--color-ink)]">
              Terms of Service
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
            <h1 className="mt-1 text-2xl font-bold tracking-tight">Privacy Policy</h1>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Last updated: {new Date().getFullYear()}
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">1. Information We Collect</h2>
            <p>
              We collect account details (name, email, phone, property/branch information) when
              organizations register, as well as operational records entered by property staff
              (guest names, contact numbers, optional ID numbers, reservation dates, and payment
              records).
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">2. How Data Is Isolated &amp; Protected</h2>
            <p>
              Each property’s guest records, bookings, financial reports, Wi-Fi passwords, and door
              codes are isolated per organization and protected by authenticated role-based access
              controls. Public stay pages only display sanitized public listing details approved by
              the property.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">3. Guest Inquiries &amp; Folios</h2>
            <p>
              When a guest submits a reservation request or feedback form on a property’s public
              page, that information is shared only with the authorized staff of that specific
              property.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">4. Contact &amp; Data Requests</h2>
            <p>
              For privacy questions or data deletion requests, contact{' '}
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
