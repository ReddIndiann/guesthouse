import { Link, useNavigate } from 'react-router-dom'
import { RegisterOrgModal } from '../components/auth/RegisterOrgModal'

export function RegisterPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-dvh bg-[var(--color-cream)] text-[var(--color-ink)]">
      <header className="sticky top-0 z-30 border-b border-[var(--color-line)] bg-white/90 px-4 py-3.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2">
            <img
              src="/haven-canyon-logo.webp"
              alt="Haven Canyon"
              className="h-10 w-auto object-contain"
            />
          </Link>
          <div className="flex items-center gap-4 text-xs sm:text-sm font-medium">
            <Link to="/" className="text-[var(--color-muted)] hover:text-[var(--color-ink)] transition">
              ← Back to Home
            </Link>
            <Link
              to="/login"
              className="rounded-lg bg-[var(--color-ink)] px-3.5 py-2 text-white hover:opacity-90 transition"
            >
              Staff Sign In
            </Link>
          </div>
        </div>
      </header>

      <RegisterOrgModal open standalone onClose={() => navigate('/')} />
    </div>
  )
}
