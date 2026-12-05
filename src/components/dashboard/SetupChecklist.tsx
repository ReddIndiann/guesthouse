import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel } from '../ui/Panel'
import { useGuestplace } from '../../context/GuestplaceContext'
import { useRbac } from '../../context/RbacContext'
import { useTenant } from '../../context/TenantContext'
import { subscribeToStaff } from '../../lib/firestore'
import { SYSTEM_ADMIN_ROLE_ID } from '../../types/auth'
import {
  DEFAULT_AIRBNB_RATES,
  DEFAULT_HOTEL_RATES,
  DEFAULT_PROPERTY_RATES,
  type PropertySettings,
  type Room,
} from '../../types'

const SNOOZE_DURATION_MS = 24 * 60 * 60 * 1000 // 24 hours
const DEMO_ROOM_NUMBERS = ['101', '102', '103', '201', '202', '203', '301', '302']

function isOnlyDemoRooms(rooms: Room[]): boolean {
  if (rooms.length !== DEMO_ROOM_NUMBERS.length) return false
  const numbers = new Set(rooms.map((r) => r.number))
  return DEMO_ROOM_NUMBERS.every((n) => numbers.has(n))
}

function hasCustomizedRates(settings: PropertySettings): boolean {
  if (settings.ratesConfigured) return true

  const type = settings.propertyType || 'guesthouse'
  if (type === 'airbnb') {
    const a = settings.airbnbRates
    if (!a) return false
    return (
      a.nightlyRate !== DEFAULT_AIRBNB_RATES.nightlyRate ||
      a.cleaningFee !== DEFAULT_AIRBNB_RATES.cleaningFee ||
      (a.weekendRate ?? DEFAULT_AIRBNB_RATES.weekendRate) !== DEFAULT_AIRBNB_RATES.weekendRate
    )
  }

  if (type === 'hotel' || type === 'resort') {
    const h = settings.hotelRates
    if (!h) return false
    return (
      h.standardNightly !== DEFAULT_HOTEL_RATES.standardNightly ||
      h.deluxeNightly !== DEFAULT_HOTEL_RATES.deluxeNightly ||
      h.suiteNightly !== DEFAULT_HOTEL_RATES.suiteNightly
    )
  }

  const r = settings.rates
  return (
    r.ac.fullDay !== DEFAULT_PROPERTY_RATES.ac.fullDay ||
    r.ac.oneHour !== DEFAULT_PROPERTY_RATES.ac.oneHour ||
    r.acKing.fullDay !== DEFAULT_PROPERTY_RATES.acKing.fullDay ||
    r.nonAc.fullDay !== DEFAULT_PROPERTY_RATES.nonAc.fullDay ||
    (Array.isArray(r.ac.hourlyTiers) && r.ac.hourlyTiers.length > 0)
  )
}

function snoozeStorageKey(propertyId: string): string {
  return `guestplace_setup_snooze_until_${propertyId}`
}

function readIsSnoozed(propertyId: string): boolean {
  try {
    const raw = localStorage.getItem(snoozeStorageKey(propertyId))
    if (!raw) return false
    const until = Number(raw)
    return !Number.isNaN(until) && until > Date.now()
  } catch {
    return false
  }
}

interface ChecklistStep {
  id: string
  title: string
  description: string
  done: boolean
  to: string
  cta: string
  optional?: boolean
}

export function SetupChecklist() {
  const { currentPropertyId, isOrgAdmin, isSuperAdmin } = useTenant()
  const { can, effectiveRoleId } = useRbac()
  const { rooms, settings } = useGuestplace()

  const isAdmin =
    isSuperAdmin ||
    isOrgAdmin ||
    effectiveRoleId === SYSTEM_ADMIN_ROLE_ID ||
    (can('rooms.update') && (can('roles.manage') || can('users.create')))

  const [staffCount, setStaffCount] = useState<number>(1)
  const [snoozed, setSnoozed] = useState<boolean>(() =>
    currentPropertyId ? readIsSnoozed(currentPropertyId) : false,
  )

  useEffect(() => {
    if (!currentPropertyId) return
    setSnoozed(readIsSnoozed(currentPropertyId))
  }, [currentPropertyId])

  useEffect(() => {
    if (!isAdmin || !currentPropertyId) return
    return subscribeToStaff(
      currentPropertyId,
      (list) => setStaffCount(list.length),
      () => {},
    )
  }, [isAdmin, currentPropertyId])

  const isAirbnb = settings.propertyType === 'airbnb'
  const unitNoun = isAirbnb ? 'units / apartments' : 'rooms'

  const steps: ChecklistStep[] = useMemo(() => {
    const profileDone = Boolean(
      settings.name?.trim() &&
        settings.name.trim() !== 'My Property' &&
        settings.phone?.trim() &&
        settings.address?.trim(),
    )
    const ratesDone = hasCustomizedRates(settings)
    const roomsDone = rooms.length > 0 && !isOnlyDemoRooms(rooms)
    const guestInfoDone = isAirbnb
      ? Boolean(settings.wifiPassword?.trim() || settings.defaultDoorCode?.trim())
      : Boolean(settings.wifiPassword?.trim())
    const teamDone = staffCount > 1

    return [
      {
        id: 'profile',
        title: 'Complete branch profile & contact details',
        description: 'Add your property name, WhatsApp front-desk phone, and address.',
        done: profileDone,
        to: '/settings#profile',
        cta: 'Set up profile',
      },
      {
        id: 'rates',
        title: 'Confirm operating model & room rates',
        description: 'Review your pricing tiers (Hotel, Guest House, Airbnb, or Resort) and save.',
        done: ratesDone,
        to: '/settings#rates',
        cta: 'Configure rates',
      },
      {
        id: 'rooms',
        title: `Add your ${unitNoun}`,
        description: `Create your actual ${unitNoun} with floor, capacity, AC, and amenities.`,
        done: roomsDone,
        to: '/rooms',
        cta: isAirbnb ? 'Add units' : 'Add rooms',
      },
      {
        id: 'guest-info',
        title: isAirbnb ? 'Add Wi-Fi password & default Door PIN' : 'Add guest Wi-Fi password',
        description: 'Automatically shown on guest receipts and digital check-in folios.',
        done: guestInfoDone,
        to: '/settings#guest-info',
        cta: 'Add guest info',
        optional: true,
      },
      {
        id: 'team',
        title: 'Invite your front-desk & housekeeping staff',
        description: 'Create staff logins and assign roles (Receptionist, Manager, Housekeeping).',
        done: teamDone,
        to: '/access',
        cta: 'Add staff',
        optional: true,
      },
    ]
  }, [settings, rooms, staffCount, isAirbnb, unitNoun])

  if (!isAdmin || !currentPropertyId) return null

  const completedCount = steps.filter((s) => s.done).length
  const remainingCount = steps.length - completedCount
  if (remainingCount === 0) return null

  const progressPct = Math.round((completedCount / steps.length) * 100)
  const canPreviewPublicPage = steps[0].done && steps[2].done

  const handleSnooze = () => {
    try {
      localStorage.setItem(
        snoozeStorageKey(currentPropertyId),
        String(Date.now() + SNOOZE_DURATION_MS),
      )
    } catch {
      // ignore storage errors
    }
    setSnoozed(true)
  }

  const handleResume = () => {
    try {
      localStorage.removeItem(snoozeStorageKey(currentPropertyId))
    } catch {
      // ignore storage errors
    }
    setSnoozed(false)
  }

  // While snoozed, show a subtle 1-line reminder pill so admins can reopen anytime;
  // full checklist automatically pops back open after 24 hours.
  if (snoozed) {
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-amber-950">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          <span className="font-semibold">
            Workspace setup: {completedCount} of {steps.length} complete
          </span>
          <span className="hidden text-amber-800 sm:inline">
            · {remainingCount} {remainingCount === 1 ? 'step' : 'steps'} left
          </span>
        </div>
        <button
          type="button"
          onClick={handleResume}
          className="font-semibold text-[var(--color-accent)] hover:underline"
        >
          Finish setup →
        </button>
      </div>
    )
  }

  return (
    <Panel className="mb-6 border-[var(--color-accent)]/25 bg-white">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)]">
              Admin Setup Guide
            </span>
            <span className="text-xs font-medium text-[var(--color-muted)]">
              {completedCount} of {steps.length} completed
            </span>
          </div>
          <h2 className="mt-1.5 text-base font-semibold text-[var(--color-ink)]">
            Finish setting up {settings.name && settings.name !== 'My Property' ? settings.name : 'your branch'}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            Complete these quick steps so your front desk, receipts, and public guest page are ready.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSnooze}
          className="self-start shrink-0 rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)]/60 px-3 py-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)] transition"
        >
          Remind me tomorrow
        </button>
      </div>

      {/* Progress Bar */}
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--color-cream)]">
        <div
          className="h-full rounded-full bg-[var(--color-accent)] transition-all duration-300"
          style={{ width: `${Math.max(8, progressPct)}%` }}
        />
      </div>

      {/* Checklist Rows */}
      <ul className="mt-4 divide-y divide-[var(--color-line)]">
        {steps.map((step) => (
          <li
            key={step.id}
            className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3 min-w-0">
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                  step.done
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : 'border-[var(--color-line)] bg-[var(--color-cream)] text-transparent'
                }`}
                aria-hidden="true"
              >
                ✓
              </span>
              <div className="min-w-0">
                <p
                  className={`text-sm font-medium ${
                    step.done
                      ? 'text-[var(--color-muted)] line-through'
                      : 'text-[var(--color-ink)]'
                  }`}
                >
                  {step.title}
                  {step.optional && !step.done && (
                    <span className="ml-1.5 rounded bg-[var(--color-cream)] px-1.5 py-0.5 text-[10px] font-normal text-[var(--color-muted)]">
                      Recommended
                    </span>
                  )}
                </p>
                {!step.done && (
                  <p className="mt-0.5 text-xs text-[var(--color-muted)]">{step.description}</p>
                )}
              </div>
            </div>

            {!step.done ? (
              <Link
                to={step.to}
                className="w-fit shrink-0 rounded-lg border border-[var(--color-line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-accent)] hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] transition"
              >
                {step.cta} →
              </Link>
            ) : (
              <span className="shrink-0 text-xs font-medium text-emerald-700">Done</span>
            )}
          </li>
        ))}
      </ul>

      {canPreviewPublicPage && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-line)] pt-3 text-xs">
          <span className="text-[var(--color-muted)]">
            Your public rate card & WhatsApp inquiry page is live!
          </span>
          <a
            href={`/stay/${currentPropertyId}`}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[var(--color-accent)] hover:underline"
          >
            Preview Public Guest Page ↗
          </a>
        </div>
      )}
    </Panel>
  )
}
