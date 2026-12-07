import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  motion,
  AnimatePresence,
  useInView,
  type Variants,
} from 'framer-motion'
import { RegisterOrgModal } from '../components/auth/RegisterOrgModal'

/* ------------------------------------------------------------------ */
/*  Design notes:                                                     */
/*                                                                    */
/*  • Macrown Hair  — premium dark hero w/ ambient glows,             */
/*    gradient headlines, feature cards w/ accent tags,               */
/*    comparison + FAQ accordion, testimonials                        */
/*  • Prayer House  — clean welcome hero w/ property image,           */
/*    stats counters, about / vision / mission, get involved          */
/*                                                                    */
/*  Palette (from theme.ts / index.css):                              */
/*    ink     #1a1814   cream   #faf8f5   muted   #8a8478             */
/*    line    #ebe6de   accent  #3d6b4f   accentSoft #e8f0eb          */
/* ------------------------------------------------------------------ */

const NAV_LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#testimonials', label: 'Guest stories' },
  { href: '#faq', label: 'FAQ' },
]

const STATS = [
  { label: 'Properties managed', value: '12+' },
  { label: 'Rooms on tape chart', value: '240+' },
  { label: 'Guests checked in', value: '1,800+' },
  { label: 'Properties happy', value: '95%+' },
]

const FEATURES = [
  {
    title: 'Interactive Room Tape Chart',
    tag: 'Calendar',
    desc: 'See 7, 14, or 30 days of availability, multi-night stays, and same-day hourly bookings on one visual timeline.',
    accent: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 from-emerald-500/15 to-emerald-500/5',
    glow: 'from-emerald-500/20 to-emerald-500/5',
  },
  {
    title: 'Hourly & Daily Rates',
    tag: 'Flexible Stays',
    desc: 'Built for guesthouses, boutique hotels, and apartments with fast walk-ins, extensions, and room swaps.',
    accent: 'border-amber-500/25 bg-amber-500/10 text-amber-700 from-amber-500/15 to-amber-500/5',
    glow: 'from-amber-500/20 to-amber-500/5',
  },
  {
    title: 'Public Stay Page & WhatsApp',
    tag: 'Direct Bookings',
    desc: 'Every property gets a shareable booking page with live availability, amenities, and direct WhatsApp inquiries.',
    accent: 'border-sky-500/25 bg-sky-500/10 text-sky-700 from-sky-500/15 to-sky-500/5',
    glow: 'from-sky-500/20 to-sky-500/5',
  },
  {
    title: 'Housekeeping & Room Status',
    tag: 'Operations',
    desc: 'Track clean, dirty, occupied, and maintenance rooms in real time so front desk and cleaners stay in sync.',
    accent: 'border-violet-500/25 bg-violet-500/10 text-violet-700 from-violet-500/15 to-violet-500/5',
    glow: 'from-violet-500/20 to-violet-500/5',
  },
  {
    title: 'Revenue & Shift Reports',
    tag: 'Analytics',
    desc: 'Monitor occupancy, ADR, RevPAR, daily cash / MoMo collections, and print clean guest receipts in seconds.',
    accent: 'border-rose-500/25 bg-rose-500/10 text-rose-700 from-rose-500/15 to-rose-500/5',
    glow: 'from-rose-500/20 to-rose-500/5',
  },
  {
    title: 'Staff Roles & Multi-Branch',
    tag: 'Team Access',
    desc: 'Assign ready-made roles for Managers and Receptionists and manage multiple branches from one account.',
    accent: 'border-stone-500/25 bg-stone-500/10 text-stone-700 from-stone-500/15 to-stone-500/5',
    glow: 'from-stone-500/20 to-stone-500/5',
  },
]

const STEPS = [
  {
    num: '01',
    title: 'Register your property',
    desc: 'Submit your hotel, guesthouse, or apartment details in under two minutes.',
  },
  {
    num: '02',
    title: 'Set up rooms & staff',
    desc: 'Add room numbers, hourly/daily rates, and invite receptionists with one click.',
  },
  {
    num: '03',
    title: 'Run your front desk',
    desc: 'Manage check-ins, tape chart bookings, receipts, and your public stay page.',
  },
]

const TESTIMONIALS = [
  {
    name: 'Amina K.',
    role: 'Owner — Lotus Guest House',
    text: 'The tape chart cut our check-in time in half. Staff learned it in one shift.',
    rating: 5,
  },
  {
    name: 'Sarah M.',
    role: 'Manager — Haven Stays',
    text: 'Direct WhatsApp bookings through the public page brought in more walk-ins than any OTA.',
    rating: 5,
  },
  {
    name: 'Debora E.',
    role: 'Front Desk — Olive Suites',
    text: 'Housekeeping and front desk are finally in sync. No more double-booked rooms.',
    rating: 5,
  },
]

const FAQS = [
  {
    q: 'What property types is this built for?',
    a: 'Guest houses, boutique hotels, short-stay apartments, and lodges — anywhere rooms are booked by the hour, night, or week.',
  },
  {
    q: 'Do I need technical staff to run it?',
    a: 'No. It’s designed so non-technical staff can learn it in minutes and run shifts without friction.',
  },
  {
    q: 'Can I manage multiple branches?',
    a: 'Yes. Invite receptionists per branch and oversee every property from one account.',
  },
  {
    q: 'Is there a public booking page?',
    a: 'Every property gets a shareable page with live availability, amenities, and instant WhatsApp inquiries.',
  },
]

const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.1 },
  },
}

const item: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: 'easeOut' },
  },
}

const navVariants: Variants = {
  hidden: { opacity: 0, x: '100%' },
  visible: {
    opacity: 1,
    x: 0,
    transition: { type: 'spring', stiffness: 300, damping: 30 },
  },
  exit: {
    x: '100%',
    transition: { ease: 'easeInOut' },
  },
}

function CountUpValue({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  const match = value.match(/^(\d+(?:\.\d+)?)(.*)$/)
  const [display, setDisplay] = useState(match ? `0${match[2]}` : value)

  useEffect(() => {
    if (!inView || !match) return
    const target = parseFloat(match[1])
    const suffix = match[2]
    const decimals = match[1].includes('.') ? match[1].split('.')[1].length : 0
    const duration = 2000
    const start = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 2)
      const current = target * eased
      setDisplay(`${decimals > 0 ? current.toFixed(decimals) : Math.round(current)}${suffix}`)
      if (progress < 1) {
        raf = requestAnimationFrame(tick)
      } else {
        setDisplay(value)
      }
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inView, value])

  return <span ref={ref}>{display}</span>
}

export function LandingPage() {
  const [registerOpen, setRegisterOpen] = useState(false)
  const [subEmail, setSubEmail] = useState('')
  const [subDone, setSubDone] = useState(false)
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="min-h-dvh bg-[#faf8f5] text-[#1a1814] selection:bg-[#3d6b4f]/20">
      {/* ================= Nav ================= */}
      <header className="sticky top-0 z-40 border-b border-[#ebe6de]/60 bg-[#faf8f5]/80 backdrop-blur-xl px-4 py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2">
            <img
              src="/haven-canyon-logo.webp"
              alt="Haven Canyon"
              className="h-10 sm:h-14 w-auto object-contain"
            />
          </Link>

          <AnimatePresence mode="wait">
            {mobileMenuOpen ? (
              <motion.nav
                initial="hidden"
                animate="visible"
                exit="exit"
                variants={navVariants}
                className="absolute top-full left-0 w-full border-t border-[#ebe6de] bg-white py-6 flex flex-col gap-4 text-sm font-medium text-[#6b6358]"
              >
                {NAV_LINKS.map((l) => (
                  <a
                    key={l.href}
                    href={l.href}
                    className="mx-6 hover:text-[#3d6b4f] transition"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    {l.label}
                  </a>
                ))}
              </motion.nav>
            ) : null}
          </AnimatePresence>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6b6358]">
            {NAV_LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="hover:text-[#3d6b4f] transition"
              >
                {l.label}
              </a>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setRegisterOpen(true)}
            className="hidden sm:inline-flex items-center justify-center rounded-xl bg-[#3d6b4f] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#355e46] transition shadow-md shadow-[#3d6b4f]/20"
          >
            Get Started
          </button>
          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-lg hover:bg-[#ebe6de] text-[#1a1814]"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="6" />
                <line x1="18" y1="12" x2="6" y2="12" />
                <line x1="18" y1="18" x2="6" y2="18" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </header>

      {/* ================= Hero (Macrown dark + Prayer House image) ================= */}
      <section className="relative overflow-hidden pt-10 sm:pt-16 pb-12 sm:pb-20">
        {/* Ambient glows (Macrown) */}
        <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-[560px] w-[900px] rounded-full bg-gradient-to-tr from-[#3d6b4f]/25 via-emerald-400/15 to-[#8a8478]/10 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-20 right-1/2 h-[420px] w-[640px] rounded-full bg-[#faf8f5]/40 blur-[100px]" />

        <div className="relative mx-auto max-w-7xl px-4">
          <div className="mx-auto max-w-3xl">

            {/* Hero copy (left) */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
              className="text-center"
            >
              <motion.h1
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="mt-6 text-4xl sm:text-5xl lg:text-6xl font-medium tracking-tight leading-[1.05]"
              >
                Hospitality management,
                <br />
                <span className="block italic font-normal bg-gradient-to-r from-[#3d6b4f] via-[#6d9e84] to-[#b2d8c0] bg-clip-text text-transparent">
                  made effortless.
                </span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="mx-auto mt-6 max-w-2xl lg:mx-0 lg:max-w-none text-sm sm:text-base text-[#6b6358] leading-relaxed"
              >
                Run your front desk, interactive room tape chart, hourly &amp; daily bookings, housekeeping,
                and public stay page from one fast, modern workspace.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4"
              >
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => setRegisterOpen(true)}
                  className="rounded-xl bg-[#3d6b4f] px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[#3d6b4f]/25 hover:bg-[#355e46] transition"
                >
                  Register your property
                </motion.button>
              </motion.div>

              {/* Trust strip */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="mt-12 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#8a8478]"
              >
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#3d6b4f]" />
                  Boutique Hotels
                </span>
                <span className="w-px h-3 bg-[#ebe6de]" />
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#3d6b4f]" />
                  Guest Houses
                </span>
                <span className="w-px h-3 bg-[#ebe6de]" />
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#3d6b4f]" />
                  Short-Stay Apartments
                </span>
                <span className="w-px h-3 bg-[#ebe6de]" />
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#3d6b4f]" />
                  Resorts &amp; Lodges
                </span>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Hospitality Showcase Section */}
      <section className="bg-[#FAF8F5] py-12 sm:py-24 px-4 border-t border-stone-200">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-2xl text-center mb-8 sm:mb-12">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#E8922D]">
              Every Property Type
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-medium tracking-tight text-[#1A1814]" style={{ fontFamily: "'Fraunces', serif" }}>
              Built for how modern hospitality actually runs
            </h2>
          </div>

          <div className="grid gap-4 sm:gap-6 md:grid-cols-12">
            <div className="group relative md:col-span-7 overflow-hidden rounded-2xl border border-white/10 bg-[#13292E] min-h-[280px] sm:min-h-[340px]">
              <img
                src="/haven-canyon-hero.jpg"
                alt="Boutique hotel reception lobby"
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#081315]/95 via-[#081315]/55 to-transparent" />
              <div className="relative flex h-full flex-col justify-end p-5 sm:p-8">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E8922D]">
                  Front Desk &amp; Walk-ins
                </span>
                <h3 className="mt-1.5 text-xl sm:text-2xl font-semibold text-white">
                  Fast Walk-ins, Hourly &amp; Multi-Night Stays
                </h3>
                <p className="mt-2 max-w-lg text-sm text-stone-200 leading-relaxed">
                  Handle hourly stays, multi-night reservations, room swaps, and instant receipt printing without slowing down the lobby.
                </p>
              </div>
            </div>

            <div className="group relative md:col-span-5 overflow-hidden rounded-2xl border border-white/10 bg-[#13292E] min-h-[280px] sm:min-h-[340px]">
              <img
                src="/hero.jpg"
                alt="Guest house and short-stay rooms"
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#081315]/95 via-[#081315]/60 to-transparent" />
              <div className="relative flex h-full flex-col justify-end p-5 sm:p-8">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  Operations &amp; Direct Bookings
                </span>
                <h3 className="mt-1.5 text-xl sm:text-2xl font-semibold text-white">
                  Live Room Sync &amp; Public Stay Page
                </h3>
                <p className="mt-2 text-sm text-stone-200 leading-relaxed">
                  Keep housekeeping in sync across shifts and share your live booking page on WhatsApp and Instagram.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= Stats (Prayer House) ================= */}
      <motion.section
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="border-y border-[#ebe6de] bg-white py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mx-auto max-w-2xl text-center mb-12"
          >
            <span className="text-xs font-semibold uppercase tracking-widest text-[#3d6b4f]">
              One Platform. Every Stay.
            </span>
          </motion.div>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 text-center"
          >
            {STATS.map((s) => (
              <motion.div
                key={s.label}
                variants={item}
                whileHover={{ scale: 1.05 }}
                className="px-4"
              >
                <motion.span
                  whileHover={{ scale: 1.1 }}
                  className="block text-3xl sm:text-4xl font-bold text-[#1a1814] tracking-tight"
                >
                  <CountUpValue value={s.value} />
                </motion.span>
                <p className="mt-1 text-xs text-[#8a8478] uppercase tracking-widest">{s.label}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </motion.section>

      {/* ================= Features grid (Macrown) ================= */}
      <motion.section
        id="features"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="bg-[#faf8f5] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mx-auto max-w-3xl text-center mb-16"
          >
            <span className="text-xs font-semibold uppercase tracking-widest text-[#3d6b4f]">
              Built for Hospitality
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-medium tracking-tight leading-[1.15]">
              Everything your front desk needs
            </h2>
            <p className="mt-4 text-sm sm:text-base text-[#6b6358] leading-relaxed">
              Designed so non-technical staff can learn it in minutes and run shifts without friction.
            </p>
          </motion.div>

          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {FEATURES.map((f) => (
              <motion.div
                key={f.title}
                variants={item}
                whileHover={{ y: -5 }}
                className="group relative rounded-3xl border border-[#ebe6de] bg-white p-8 shadow-sm transition-all hover:border-[#3d6b4f]/40 hover:shadow-lg hover:-translate-y-1"
              >
                <div
                  className="absolute top-8 right-8 h-14 w-14 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                  style={{ background: `linear-gradient(135deg, ${f.glow})` }}
                />
                <span className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ${f.accent}`}>
                  {f.tag}
                </span>
                <h3 className="mt-5 text-lg font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-3 text-sm text-[#6b6358] leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </motion.section>

      {/* ================= How it works ================= */}
      <motion.section
        id="how-it-works"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="bg-white border-t border-[#ebe6de] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mx-auto max-w-3xl text-center mb-14"
          >
            <h2 className="text-3xl sm:text-4xl font-medium tracking-tight leading-[1.15]">
              Up and running in minutes
            </h2>
          </motion.div>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid gap-8 sm:grid-cols-3"
          >
            {STEPS.map((s) => (
              <motion.div
                key={s.num}
                variants={item}
                whileHover={{ y: -5 }}
                className="relative rounded-3xl border border-[#ebe6de] bg-[#faf8f5] p-10 text-center"
              >
                <span className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[#3d6b4f] text-[12px] font-bold text-white shadow-md shadow-[#3d6b4f]/30">
                  {s.num}
                </span>
                <h3 className="mt-6 text-lg font-semibold">{s.title}</h3>
                <p className="mt-3 text-sm text-[#6b6358] leading-relaxed">{s.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </motion.section>

      {/* ================= Testimonials (Macrown) ================= */}
      <motion.section
        id="testimonials"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="bg-[#1a1814] text-white py-20 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mx-auto max-w-3xl text-center mb-16"
          >
            <span className="text-xs font-semibold uppercase tracking-widest text-[#6d9e84]">
              Guest stories
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-medium tracking-tight leading-[1.15]">
              What operators are saying
            </h2>
          </motion.div>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3"
          >
            {TESTIMONIALS.map((t) => (
              <motion.div
                key={t.name}
                variants={item}
                whileHover={{ y: -5 }}
                className="rounded-3xl border border-white/10 bg-white/5 p-8"
              >
                <div className="flex gap-1 text-amber-400">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <span key={star} className="text-[14px]">
                      {star <= t.rating ? '★' : '☆'}
                    </span>
                  ))}
                </div>
                <p className="mt-5 text-sm text-[#c9c4b8] leading-relaxed italic">
                  '{t.text}'
                </p>
                <div className="mt-6 flex items-center gap-3">
                  <div className="flex flex-col">
                    <p className="text-sm font-semibold">{t.name}</p>
                    <p className="text-xs text-[#8a8478]">{t.role}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </motion.section>

      {/* ================= FAQ accordion (Macrown) ================= */}
      <motion.section
        id="faq"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="bg-white border-t border-[#ebe6de] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mx-auto max-w-3xl text-center mb-14"
          >
            <h2 className="text-3xl sm:text-4xl font-medium tracking-tight leading-[1.15]">
              Frequently asked questions
            </h2>
          </motion.div>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="mx-auto max-w-2xl space-y-3"
          >
            {FAQS.map((item, i) => (
              <motion.div
                key={item.q}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                className="rounded-xl border border-[#ebe6de] bg-white transition-all"
              >
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  type="button"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="flex w-full items-center justify-between px-6 py-4 text-left text-sm font-medium text-[#1a1814] hover:bg-[#faf8f5] focus:outline-none"
                >
                  {item.q}
                  <motion.span
                    animate={{ rotate: openFaq === i ? 180 : 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                    className="shrink-0"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </motion.span>
                </motion.button>
                <AnimatePresence mode="wait">
                  {openFaq === i && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                      className="px-6 pb-5 text-sm text-[#6b6358] leading-relaxed border-t border-[#ebe6de]"
                    >
                      {item.a}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </motion.section>

      {/* ================= Bottom CTA ================= */}
      <motion.section
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="bg-[#1a1814] py-20 sm:py-24 px-4"
      >
        <motion.div
          whileHover={{ scale: 1.01 }}
          className="mx-auto max-w-4xl rounded-3xl border border-white/10 bg-[#252420] p-12 sm:p-16 text-center"
        >
          <h2 className="text-3xl sm:text-4xl font-medium tracking-tight leading-[1.15] text-white">
            Ready to simplify your front desk?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm sm:text-base text-[#a39a8d] leading-relaxed">
            Register your hotel, guesthouse, or short-stay property today.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => setRegisterOpen(true)}
              className="rounded-xl bg-[#3d6b4f] px-8 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[#3d6b4f]/30 hover:bg-[#355e46] transition"
            >
              Register your property
            </motion.button>
          </div>
        </motion.div>
      </motion.section>

      {/* ================= Footer ================= */}
      <footer className="border-t border-[#ebe6de] bg-white px-4 pt-10 pb-6 sm:pt-14 sm:pb-8 text-sm text-[#6b6358]">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-8 sm:gap-10 sm:grid-cols-2 lg:grid-cols-4 pb-8 sm:pb-10 border-b border-[#ebe6de]">
            {/* Brand */}
            <div className="space-y-3">
              <img
                src="/haven-canyon-logo.webp"
                alt="Haven Canyon"
                className="h-11 w-auto object-contain"
              />
              <p className="text-xs leading-relaxed text-[#8a8478]">
                One Platform. Every Stay. Hospitality management, made effortless.
              </p>
              <a
                href="mailto:support@havencanyon.app"
                className="inline-block text-xs font-medium text-[#3d6b4f] hover:underline"
              >
                support@havencanyon.app
              </a>
            </div>

            {/* Product & Legal side-by-side on mobile */}
            <div className="grid grid-cols-2 gap-6 sm:contents">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1a1814]">
                  Product
                </h3>
                <ul className="mt-3 space-y-2 text-xs">
                  <li>
                    <a href="#features" className="hover:text-[#1a1814] transition">
                      Features
                    </a>
                  </li>
                  <li>
                    <a href="#how-it-works" className="hover:text-[#1a1814] transition">
                      How it works
                    </a>
                  </li>
                  <li>
                    <Link to="/register" className="hover:text-[#1a1814] transition">
                      Register Property
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1a1814]">
                  Legal
                </h3>
                <ul className="mt-3 space-y-2 text-xs">
                  <li>
                    <Link to="/terms" className="hover:text-[#1a1814] transition">
                      Terms of Service
                    </Link>
                  </li>
                  <li>
                    <Link to="/privacy" className="hover:text-[#1a1814] transition">
                      Privacy Policy
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            {/* Newsletter / Updates */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1a1814]">
                Stay Updated
              </h3>
              <p className="mt-3 text-xs text-[#8a8478]">
                Get product updates and hospitality tips.
              </p>
              {subDone ? (
                <p className="mt-3 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-800">
                  Subscribed! We’ll keep you posted.
                </p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!subEmail.trim()) return
                    setSubDone(true)
                    setSubEmail('')
                  }}
                  className="mt-3 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="email"
                    required
                    value={subEmail}
                    onChange={(e) => setSubEmail(e.target.value)}
                    placeholder="you@property.com"
                    className="min-w-0 flex-1 rounded-lg border border-[#ebe6de] bg-[#faf8f5] px-3 py-2 text-xs text-[#1a1814] outline-none focus:border-[#3d6b4f]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#3d6b4f] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#355e46] transition shrink-0"
                  >
                    Subscribe
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#8a8478]">
            <p>© {new Date().getFullYear()} Haven Canyon. All rights reserved.</p>
            <p>One Platform. Every Stay.</p>
          </div>
        </div>
      </footer>

      <RegisterOrgModal open={registerOpen} onClose={() => setRegisterOpen(false)} />
    </div>
  )
}
