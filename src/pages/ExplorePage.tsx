import { Link } from 'react-router-dom'
import { ExploreStaysSection } from '../components/landing/ExploreStaysSection'

export function ExplorePage() {
  return (
    <div className="min-h-dvh bg-[#FAF8F5] text-[#1A1814]">
      <header className="sticky top-0 z-30 border-b border-[#ebe6de] bg-white/90 px-4 py-3.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2">
            <img
              src="/haven-canyon-logo.webp"
              alt="Haven Canyon"
              className="h-10 sm:h-12 w-auto object-contain"
            />
          </Link>
          <div className="flex items-center gap-3 text-xs sm:text-sm font-medium">
            <Link to="/" className="text-[#6b6358] hover:text-[#1A1814] transition">
              Home
            </Link>
            <Link
              to="/register"
              className="rounded-xl bg-[#3d6b4f] px-4 py-2 text-white hover:bg-[#355e46] transition"
            >
              List Your Property
            </Link>
          </div>
        </div>
      </header>

      <ExploreStaysSection />
    </div>
  )
}
