import { useMemo, useState, useEffect, type ReactNode } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { NewBookingDialog } from '../bookings/NewBookingDialog'
import { WalkInDialog } from '../bookings/WalkInDialog'
import { CheckoutFeedbackDialog } from '../suggestions/CheckoutFeedbackDialog'
import { PropertySwitcher } from './PropertySwitcher'
import { useAuth } from '../../context/AuthContext'
import { useRbac } from '../../context/RbacContext'
import { useGuestplace } from '../../context/GuestplaceContext'
import { useOperations } from '../../context/OperationsContext'
import { useTenant } from '../../context/TenantContext'
import { ShiftHandoverModal } from '../operations/ShiftHandoverModal'
import { LogExpenseModal } from '../operations/LogExpenseModal'
import { isToday } from '../../utils/dates'

interface NavItemConfig {
  to: string
  label: string
  icon: ReactNode
  visible: boolean
  badge?: number
  badgeTone?: 'amber' | 'accent'
}

interface NavGroupConfig {
  title: string
  items: NavItemConfig[]
}

const navIconProps = {
  className: 'w-4 h-4 shrink-0',
  fill: 'none',
  viewBox: '0 0 24 24',
  stroke: 'currentColor',
  strokeWidth: 1.8,
} as const

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
    isActive
      ? 'bg-[var(--color-accent-soft)] font-medium text-[var(--color-accent)]'
      : 'text-[var(--color-muted)] hover:bg-[var(--color-cream)]/80 hover:text-[var(--color-ink)]'
  }`

export function AppLayout() {
  const [bookingOpen, setBookingOpen] = useState(false)
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [shiftModalOpen, setShiftModalOpen] = useState(false)
  const [expenseModalOpen, setExpenseModalOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { profile, signOut } = useAuth()
  const { can, getRoleName, getGroupName, effectiveRoleId } = useRbac()
  const {
    loading,
    error,
    settings,
    rooms,
    bookings,
    bookingRequests,
    matchingWaitlistOpenings,
    suggestions,
    checkoutFeedback,
    clearCheckoutFeedback,
  } = useGuestplace()
  const { activeShift, housekeepingTasks } = useOperations()
  const { currentPropertyId, isOrgAdmin, isSuperAdmin, effectiveFeatures } = useTenant()
  const { pathname } = useLocation()

  const [announcement, setAnnouncement] = useState<{ message: string; active: boolean } | null>(null)
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState(false)

  useEffect(() => {
    return onSnapshot(
      doc(db, 'platformConfig', 'announcement'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data()
          setAnnouncement({ message: data.message || '', active: Boolean(data.active) })
          setDismissedAnnouncement(false)
        } else {
          setAnnouncement(null)
        }
      },
      () => {},
    )
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  const isAirbnb = settings.propertyType === 'airbnb'
  const canManageShifts = isSuperAdmin || isOrgAdmin || can('shifts.manage')
  const canLogExpenses =
    isSuperAdmin || isOrgAdmin || can('bookings.create') || can('shifts.manage') || can('rooms.updateStatus')
  const canManageSettings = isSuperAdmin || isOrgAdmin || can('rooms.update')
  const canManageTeam =
    isSuperAdmin || isOrgAdmin || can('roles.view') || can('users.view') || can('groups.view')

  const pendingArrivalsCount = useMemo(
    () => bookings.filter((b) => isToday(b.checkIn) && b.status === 'confirmed').length,
    [bookings],
  )

  const cleaningPendingCount = useMemo(() => {
    const cleaningRooms = rooms.filter((r) => r.status === 'cleaning').length
    const openTasks = housekeepingTasks.filter((t) => t.status !== 'completed').length
    return Math.max(cleaningRooms, openTasks)
  }, [rooms, housekeepingTasks])

  const unreadSuggestionsCount = useMemo(
    () => suggestions.filter((s) => !s.read).length,
    [suggestions],
  )

  const navGroups: NavGroupConfig[] = useMemo(() => {
    const groups: NavGroupConfig[] = [
      {
        title: 'Front Desk',
        items: [
          {
            to: '/',
            label: 'Today',
            visible: can('dashboard.view'),
            icon: (
              <svg {...navIconProps}>
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
              </svg>
            ),
          },
          {
            to: '/rooms',
            label: isAirbnb ? 'Units' : 'Rooms',
            visible: can('rooms.view'),
            icon: (
              <svg {...navIconProps}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5V19m0-4h18m0 4v-6a2 2 0 00-2-2H7a4 4 0 00-4 4m4-4V8a2 2 0 012-2h3a2 2 0 012 2v3" />
              </svg>
            ),
          },
          {
            to: '/bookings',
            label: 'Reservations',
            visible: can('bookings.view'),
            badge: pendingArrivalsCount,
            badgeTone: 'accent',
            icon: (
              <svg {...navIconProps}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            ),
          },
          {
            to: '/guests',
            label: 'Guests',
            visible: can('guests.view'),
            icon: (
              <svg {...navIconProps}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
              </svg>
            ),
          },
        ],
      },
      {
        title: 'Operations',
        items: [
          {
            to: '/housekeeping',
            label: 'Housekeeping',
            visible: can('housekeeping.view') && effectiveFeatures.housekeeping,
            badge: cleaningPendingCount,
            badgeTone: 'amber',
            icon: (
              <svg {...navIconProps}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v3m0 12v3M5.64 5.64l2.12 2.12m8.48 8.48l2.12 2.12M3 12h3m12 0h3M5.64 18.36l2.12-2.12m8.48-8.48l2.12-2.12" />
              </svg>
            ),
          },
          {
            to: '/services',
            label: 'Services & Complaints',
            visible: can('services.view') && effectiveFeatures.servicesAndComplaints,
            icon: (
              <svg {...navIconProps}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            ),
          },
          {
            to: '/messages',
            label: 'Messages & Feedback',
            visible: can('messages.view'),
            badge: unreadSuggestionsCount,
            badgeTone: 'accent',
            icon: (
              <svg {...navIconProps}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
              </svg>
            ),
          },
          {
            to: '/reports',
            label: 'Cash & Reports',
            visible: can('reports.view') && effectiveFeatures.reports,
            icon: (
              <svg {...navIconProps}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            ),
          },
        ],
      },
      {
        title: 'Management',
        items: [
          {
            to: '/access',
            label: 'Staff & Roles',
            visible: canManageTeam,
            icon: (
              <svg {...navIconProps}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            ),
          },
          {
            to: '/settings',
            label: 'Branch Settings',
            visible: canManageSettings,
            icon: (
              <svg {...navIconProps}>
                <circle cx="12" cy="12" r="3" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
              </svg>
            ),
          },
        ],
      },
    ]

    return groups
      .map((g) => ({ ...g, items: g.items.filter((i) => i.visible) }))
      .filter((g) => g.items.length > 0)
  }, [
    can,
    isAirbnb,
    pendingArrivalsCount,
    cleaningPendingCount,
    unreadSuggestionsCount,
    canManageTeam,
    canManageSettings,
  ])

  const accessLabel =
    profile?.assignmentType === 'group'
      ? `${getGroupName(profile.groupId)} → ${getRoleName(effectiveRoleId ?? undefined)}`
      : getRoleName(profile?.roleId)

  const closeSidebar = () => setSidebarOpen(false)

  return (
    <div className="min-h-dvh bg-[var(--color-cream)] md:flex">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-40 bg-black/30 md:hidden"
          onClick={closeSidebar}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[var(--color-line)] bg-white transition-transform duration-200 md:sticky md:top-0 md:h-dvh md:z-auto md:shrink-0 md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="border-b border-[var(--color-line)] px-5 py-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="truncate text-base font-bold tracking-tight text-[var(--color-ink)]">
              Haven Canyon
            </p>
            {profile?.isSuperAdmin && (
              <NavLink
                to="/admin"
                className="rounded-full bg-[var(--color-cream)] border border-[var(--color-line)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-ink)] hover:border-[var(--color-muted)] transition"
              >
                Admin
              </NavLink>
            )}
          </div>
          <PropertySwitcher />
          {profile && (
            <p className="truncate text-xs text-[var(--color-muted)]">
              {profile.displayName} · {accessLabel}
            </p>
          )}
        </div>

        <nav className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-3 py-3" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]/80">
                {group.title}
              </p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={navLinkClass}
                  onClick={closeSidebar}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.badgeTone === 'amber'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[var(--color-accent)]/15 text-[var(--color-accent)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="space-y-2 border-t border-[var(--color-line)] p-3">
          {can('bookings.create') && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setWalkInOpen(true)
                  closeSidebar()
                }}
                className="rounded-lg bg-[var(--color-accent)] px-3 py-2 text-xs font-semibold text-white hover:opacity-95 active:scale-[0.98] transition"
              >
                + Walk-in
              </button>
              <button
                type="button"
                onClick={() => {
                  setBookingOpen(true)
                  closeSidebar()
                }}
                className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-cream)] active:scale-[0.98] transition"
              >
                + Book ahead
              </button>
            </div>
          )}

          {(canManageShifts || canLogExpenses) && (
            <div className="space-y-1.5">
              {canManageShifts && (
                <button
                  type="button"
                  onClick={() => {
                    setShiftModalOpen(true)
                    closeSidebar()
                  }}
                  className="flex items-center justify-between w-full rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-cream)] transition shadow-xs"
                >
                  <span className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${activeShift ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`} />
                    <span>{activeShift ? 'Active Shift' : 'Start Shift'}</span>
                  </span>
                  <span className="text-[10px] text-[var(--color-muted)] font-normal">Cash Drawer</span>
                </button>
              )}

              {canLogExpenses && (
                <button
                  type="button"
                  onClick={() => {
                    setExpenseModalOpen(true)
                    closeSidebar()
                  }}
                  className="flex items-center justify-between w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)]/60 px-3 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-cream)] transition"
                >
                  <span>Log Petty Cash / Expense</span>
                  <span className="text-[11px] text-[var(--color-muted)]">+</span>
                </button>
              )}
            </div>
          )}

          {currentPropertyId && (
            <a
              href={`/stay/${currentPropertyId}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1 w-full rounded-lg py-1.5 text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)] transition"
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <span>Public Guest Page ↗</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => signOut()}
            className="w-full rounded-lg px-4 py-1.5 text-xs text-[var(--color-muted)] hover:bg-[var(--color-cream)] hover:text-[var(--color-ink)]"
          >
            Log out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-[var(--color-line)] bg-white/90 px-4 py-3 backdrop-blur-md supports-[backdrop-filter]:bg-white/80 md:hidden">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setSidebarOpen(true)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--color-line)] text-[var(--color-ink)]"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-[var(--color-ink)]">
              {settings.name || 'Haven Canyon'}
            </p>
          </div>
          {profile?.isSuperAdmin && (
            <NavLink
              to="/admin"
              className="rounded-full bg-[var(--color-cream)] border border-[var(--color-line)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-ink)] shrink-0"
            >
              Admin
            </NavLink>
          )}
          {can('bookings.create') && (
            <button
              type="button"
              onClick={() => setWalkInOpen(true)}
              className="shrink-0 rounded-lg bg-[var(--color-accent)] px-3 py-2 text-sm font-medium text-white"
            >
              Walk-in
            </button>
          )}
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-24">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-line)] border-t-[var(--color-accent)]" />
              <p className="text-sm text-[var(--color-muted)]">Loading your workspace…</p>
            </div>
          ) : error ? (
            <div className="rounded-2xl bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
          ) : (
            <>
              {announcement?.active && announcement.message && !dismissedAnnouncement && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs sm:text-sm text-sky-950">
                  <span>{announcement.message}</span>
                  <button
                    type="button"
                    onClick={() => setDismissedAnnouncement(true)}
                    className="shrink-0 text-xs font-medium text-sky-700 hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              {((cleaningPendingCount > 0 && can('housekeeping.view') && effectiveFeatures.housekeeping) ||
                (bookingRequests.filter((r) => r.status === 'pending').length > 0 && can('bookings.view')) ||
                (matchingWaitlistOpenings.length > 0 && can('bookings.view'))) && (
                <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm text-amber-950">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {cleaningPendingCount > 0 && can('housekeeping.view') && effectiveFeatures.housekeeping && (
                      <NavLink
                        to="/housekeeping"
                        className="font-medium hover:underline"
                      >
                        {cleaningPendingCount} {cleaningPendingCount === 1 ? 'room needs' : 'rooms need'} cleaning
                      </NavLink>
                    )}
                    {bookingRequests.filter((r) => r.status === 'pending').length > 0 && can('bookings.view') && (
                      <NavLink
                        to="/bookings"
                        className="font-medium hover:underline"
                      >
                        {bookingRequests.filter((r) => r.status === 'pending').length} pending booking{' '}
                        {bookingRequests.filter((r) => r.status === 'pending').length === 1 ? 'request' : 'requests'}
                      </NavLink>
                    )}
                    {matchingWaitlistOpenings.length > 0 && can('bookings.view') && (
                      <NavLink
                        to="/bookings"
                        className="font-medium hover:underline"
                      >
                        {matchingWaitlistOpenings.length} waitlist{' '}
                        {matchingWaitlistOpenings.length === 1 ? 'opening' : 'openings'} available
                      </NavLink>
                    )}
                  </div>
                </div>
              )}
              <Outlet />
            </>
          )}
        </main>
      </div>

      {can('bookings.create') && (
        <>
          <WalkInDialog open={walkInOpen} onClose={() => setWalkInOpen(false)} />
          <NewBookingDialog open={bookingOpen} onClose={() => setBookingOpen(false)} />
        </>
      )}

      {profile?.propertyId && (
        <CheckoutFeedbackDialog
          target={checkoutFeedback}
          propertyId={profile.propertyId}
          settings={settings}
          open={!!checkoutFeedback}
          onClose={clearCheckoutFeedback}
        />
      )}

      {canManageShifts && (
        <ShiftHandoverModal
          open={shiftModalOpen}
          onClose={() => setShiftModalOpen(false)}
        />
      )}

      {canLogExpenses && (
        <LogExpenseModal
          open={expenseModalOpen}
          onClose={() => setExpenseModalOpen(false)}
        />
      )}
    </div>
  )
}
