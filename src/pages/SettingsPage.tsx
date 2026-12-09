import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { useRbac } from '../context/RbacContext'
import { useGuestplace } from '../context/GuestplaceContext'
import type {
  CustomHotelTier,
  CustomRateCategory,
  HourlyRateTier,
  PropertyCategory,
  PropertyRates,
  PropertySettings,
  RoomRateBand,
} from '../types'
import { DEFAULT_AIRBNB_RATES, DEFAULT_HOTEL_RATES } from '../types'
import { SuggestionQRPanel } from '../components/settings/SuggestionQRPanel'
import { ThemeSelector } from '../components/settings/ThemeSelector'
import { addDoc, collection } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../context/AuthContext'
import { useTenant } from '../context/TenantContext'
import { applySettingsToBranches, type BranchSyncSections } from '../lib/firestore'
import { formatMoney } from '../utils/currency'
import { formatBranchLocation, GHANA_REGIONS } from '../utils/location'
import { getExtraHourRate, getHourlyTiers, syncBandWithTiers } from '../utils/pricing'
import { applyThemeToDocument } from '../utils/theme'
import { PropertyTypeIcon } from '../components/ui/PropertyTypeIcon'

const CATEGORY_OPTIONS: { id: PropertyCategory; label: string; desc: string }[] = [
  { id: 'guesthouse', label: 'Guest House / Lodge', desc: 'Hourly walk-ins & daily rates' },
  { id: 'hotel', label: 'Boutique Hotel', desc: 'Room tiers & nightly folios' },
  { id: 'airbnb', label: 'Airbnb / Apartments', desc: 'Nightly stays, cleaning & self check-in' },
  { id: 'resort', label: 'Resort / Retreat', desc: 'Leisure villas & full day rates' },
]

const QUICK_HOUR_PRESETS: { hours: number; label?: string }[] = [
  { hours: 4 },
  { hours: 6, label: 'Half day' },
  { hours: 8 },
  { hours: 12 },
]

function RateBandFields({
  defaultTitle,
  defaultDescription,
  slotHint,
  band,
  onChange,
  onRemove,
  disabled,
}: {
  defaultTitle: string
  defaultDescription: string
  slotHint: string
  band: RoomRateBand
  onChange: (band: RoomRateBand) => void
  onRemove?: () => void
  disabled: boolean
}) {
  const tiers = getHourlyTiers(band)
  const extraRate = getExtraHourRate(band)
  const isEnabled = band.enabled !== false

  const commitTiers = (nextTiers: HourlyRateTier[], nextExtra = band.extraHourRate) => {
    onChange(syncBandWithTiers(band, nextTiers, nextExtra))
  }

  const updateTier = (index: number, patch: Partial<HourlyRateTier>) => {
    const next = tiers.map((t, i) => (i === index ? { ...t, ...patch } : t))
    commitTiers(next)
  }

  const removeTier = (index: number) => {
    const next = tiers.filter((_, i) => i !== index)
    if (next.length === 0) return
    commitTiers(next)
  }

  const addTier = (hours?: number, label?: string) => {
    const used = new Set(tiers.map((t) => t.hours))
    let nextHours = hours
    if (!nextHours) {
      const highest = tiers.length > 0 ? tiers[tiers.length - 1].hours : 0
      nextHours = Math.min(23, highest + 1)
      while (used.has(nextHours) && nextHours < 23) nextHours += 1
    }
    if (used.has(nextHours)) return
    const suggestedPrice = Math.max(
      0,
      Math.min(
        band.fullDay || 99999,
        (tiers[tiers.length - 1]?.price ?? 0) +
          Math.max(1, nextHours - (tiers[tiers.length - 1]?.hours ?? 0)) * extraRate,
      ),
    )
    commitTiers([...tiers, { hours: nextHours, price: suggestedPrice, ...(label ? { label } : {}) }])
  }

  const availablePresets = QUICK_HOUR_PRESETS.filter(
    (p) => !tiers.some((t) => t.hours === p.hours),
  )

  return (
    <div
      className={`rounded-xl border border-[var(--color-line)] p-4 space-y-4 transition ${
        isEnabled ? 'bg-[var(--color-cream)]' : 'bg-[var(--color-cream)]/40 opacity-75'
      }`}
    >
      {/* Editable Heading + Offered Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex-1 space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              {slotHint}
            </span>
            {!isEnabled && (
              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                Not offered here
              </span>
            )}
          </div>
          <input
            type="text"
            value={band.name ?? defaultTitle}
            disabled={disabled || !isEnabled}
            aria-label={`${slotHint} category name`}
            placeholder={defaultTitle}
            onChange={(e) => onChange({ ...band, name: e.target.value })}
            className="w-full sm:max-w-sm rounded-lg border border-[var(--color-line)] bg-white px-3 py-1.5 text-sm font-semibold text-[var(--color-ink)] disabled:opacity-60"
          />
          {isEnabled && (
            <input
              type="text"
              value={band.description ?? ''}
              disabled={disabled}
              placeholder={defaultDescription}
              aria-label={`${slotHint} description`}
              onChange={(e) => onChange({ ...band, description: e.target.value })}
              className="w-full rounded-lg border border-[var(--color-line)] bg-white/80 px-3 py-1.5 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 disabled:opacity-60"
            />
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-ink)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isEnabled}
              disabled={disabled}
              onChange={(e) => onChange({ ...band, enabled: e.target.checked })}
              className="h-4 w-4 rounded accent-[var(--color-accent)]"
            />
            <span>Offered at this branch</span>
          </label>
          {onRemove && !disabled && (
            <button
              type="button"
              onClick={onRemove}
              className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 transition"
            >
              Remove
            </button>
          )}
        </div>
      </div>

      {isEnabled && (
        <>
          <div className="flex flex-wrap gap-3 border-t border-[var(--color-line)] pt-3">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-[var(--color-muted)]">Full day / Overnight</span>
              <div className="flex items-center gap-1">
                <span className="text-[var(--color-muted)]">₵</span>
                <input
                  type="number"
                  min={0}
                  value={band.fullDay ?? 0}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({ ...band, fullDay: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-28 rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-sm font-medium disabled:opacity-60"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-[var(--color-muted)]">Extra hour rate</span>
              <div className="flex items-center gap-1">
                <span className="text-[var(--color-muted)]">₵</span>
                <input
                  type="number"
                  min={0}
                  value={extraRate}
                  disabled={disabled}
                  onChange={(e) =>
                    commitTiers(tiers, Math.max(0, Number(e.target.value)))
                  }
                  className="w-24 rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-sm disabled:opacity-60"
                />
                <span className="text-[var(--color-muted)]">/hr</span>
              </div>
            </label>
          </div>

      <div className="space-y-2 border-t border-[var(--color-line)] pt-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--color-muted)]">
            Short-stay hour tiers (1–23 hours)
          </span>
          {!disabled && (
            <button
              type="button"
              onClick={() => addTier()}
              className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-accent)] transition"
            >
              + Add hour tier
            </button>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {tiers.map((tier, idx) => (
            <div
              key={`${tier.hours}-${idx}`}
              className="flex flex-col gap-2 rounded-lg border border-[var(--color-line)] bg-white p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={23}
                    value={tier.hours}
                    disabled={disabled}
                    aria-label="Hours"
                    onChange={(e) =>
                      updateTier(idx, {
                        hours: Math.max(1, Math.min(23, Math.round(Number(e.target.value) || 1))),
                      })
                    }
                    className="w-14 rounded-md border border-[var(--color-line)] bg-[var(--color-cream)] px-2 py-1 text-xs font-semibold text-center disabled:opacity-60"
                  />
                  <span className="text-xs text-[var(--color-muted)]">
                    {tier.hours === 1 ? 'hour' : 'hours'}
                  </span>
                </div>
                {!disabled && tiers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeTier(idx)}
                    title="Remove tier"
                    className="rounded px-1.5 py-0.5 text-xs text-[var(--color-muted)] hover:bg-rose-50 hover:text-rose-700 transition"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-[var(--color-muted)]">₵</span>
                <input
                  type="number"
                  min={0}
                  value={tier.price}
                  disabled={disabled}
                  aria-label="Tier price"
                  onChange={(e) =>
                    updateTier(idx, { price: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full rounded-md border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-sm font-medium disabled:opacity-60"
                />
              </div>

              <input
                type="text"
                value={tier.label ?? ''}
                disabled={disabled}
                placeholder="Optional label (e.g. Half day)"
                onChange={(e) => updateTier(idx, { label: e.target.value })}
                className="w-full rounded-md border border-[var(--color-line)] bg-[var(--color-cream)]/50 px-2 py-1 text-[11px] text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 disabled:opacity-60"
              />
            </div>
          ))}
        </div>

        {!disabled && availablePresets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] text-[var(--color-muted)]">Quick add:</span>
            {availablePresets.map((preset) => (
              <button
                key={preset.hours}
                type="button"
                onClick={() => addTier(preset.hours, preset.label)}
                className="rounded-full border border-[var(--color-line)] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-ink)] transition"
              >
                + {preset.hours}h{preset.label ? ` (${preset.label})` : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="text-[11px] text-[var(--color-muted)]">
        Full day: {formatMoney(band.fullDay ?? 0)} · Any unlisted duration uses the closest lower tier + {formatMoney(extraRate)}/extra hr.
      </p>
        </>
      )}
    </div>
  )
}

function getRateTierWarnings(rates: PropertySettings['rates']): string[] {
  if (!rates) return []
  const warnings: string[] = []
  for (const [category, cfg] of Object.entries(rates)) {
    if (!cfg || typeof cfg !== 'object' || !('shortStayTiers' in cfg) || !Array.isArray(cfg.shortStayTiers)) {
      continue
    }
    const tiers = [...cfg.shortStayTiers].sort((a, b) => a.hours - b.hours)
    const seenHours = new Set<number>()
    const seenPrices = new Map<number, number>()
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i]
      if (seenHours.has(t.hours)) {
        warnings.push(`${category}: duplicate ${t.hours}h tier`)
      }
      seenHours.add(t.hours)

      if (t.price <= 0) {
        warnings.push(`${category}: ${t.hours}h tier has ₵0 price`)
      } else if (seenPrices.has(t.price)) {
        warnings.push(`${category}: ${seenPrices.get(t.price)}h and ${t.hours}h share the same price (₵${t.price})`)
      } else {
        seenPrices.set(t.price, t.hours)
      }

      if (i > 0 && t.hours > tiers[i - 1].hours && t.price < tiers[i - 1].price) {
        warnings.push(`${category}: ${t.hours}h (₵${t.price}) is cheaper than ${tiers[i - 1].hours}h (₵${tiers[i - 1].price})`)
      }
      if ('daily' in cfg && typeof cfg.daily === 'number' && cfg.daily > 0 && t.price > cfg.daily) {
        warnings.push(`${category}: ${t.hours}h (₵${t.price}) is pricier than Full day (₵${cfg.daily})`)
      }
    }
  }
  return warnings
}

export function SettingsPage() {
  const { can } = useRbac()
  const { user, profile } = useAuth()
  const { currentProperty, currentPropertyId, properties, organization, isOrgAdmin, isSuperAdmin } = useTenant()
  const { settings, updateSettings } = useGuestplace()
  const canEdit = can('rooms.update') || isSuperAdmin || isOrgAdmin
  const canChangeModel = isOrgAdmin || isSuperAdmin

  const otherBranches = properties.filter((p) => p.id !== currentPropertyId)
  const canSyncToOtherBranches = canEdit && canChangeModel && otherBranches.length > 0

  const [form, setForm] = useState<PropertySettings>(settings)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingCategorySwitch, setPendingCategorySwitch] = useState<PropertyCategory | null>(null)

  const [applyToOthers, setApplyToOthers] = useState(false)
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([])
  const [syncSections, setSyncSections] = useState<BranchSyncSections>({
    rates: true,
    schedule: true,
    theme: true,
    operatingModel: false,
  })

  const { hash } = useLocation()

  useEffect(() => {
    setForm(settings)
  }, [settings])

  // Keep selectedBranchIds valid when switching branches
  useEffect(() => {
    setApplyToOthers(false)
    setSelectedBranchIds(otherBranches.map((b) => b.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPropertyId])

  useEffect(() => {
    if (!hash) return
    const targetId = hash.replace(/^#/, '')
    const el = document.getElementById(targetId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [hash])

  const updateRates = (rates: PropertyRates) => {
    setForm((f) => ({ ...f, rates }))
  }

  const hasAnySectionSelected =
    syncSections.rates || syncSections.schedule || syncSections.theme || syncSections.operatingModel
  const validTargetBranchIds = selectedBranchIds.filter((id) =>
    otherBranches.some((b) => b.id === id),
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canEdit) return

    const rateWarnings = getRateTierWarnings(form.rates)
    if (rateWarnings.length > 0) {
      const ok = window.confirm(
        `Please review these rate warnings:\n\n• ${rateWarnings.join('\n• ')}\n\nDo you still want to save these rates?`,
      )
      if (!ok) return
    }

    setSaving(true)
    setError(null)
    setSavedMessage(null)

    const nextSettings: PropertySettings = JSON.parse(
      JSON.stringify({
        ...form,
        ratesConfigured: true,
        showPublicRates: form.showPublicRates ?? Boolean(form.ratesConfigured),
      }),
    )

    try {
      await updateSettings(nextSettings)

      if (currentPropertyId) {
        addDoc(collection(db, 'auditLogs'), {
          propertyId: currentPropertyId,
          action: 'rates_and_settings_updated',
          actorUid: user?.uid || null,
          actorName: profile?.displayName || user?.email || 'Staff',
          actorEmail: user?.email || null,
          warnings: rateWarnings,
          createdAt: new Date().toISOString(),
        }).catch(() => {})
      }

      if (
        canSyncToOtherBranches &&
        applyToOthers &&
        validTargetBranchIds.length > 0 &&
        hasAnySectionSelected
      ) {
        const res = await applySettingsToBranches(validTargetBranchIds, nextSettings, syncSections)
        if (res.failed.length > 0) {
          setError(
            `Saved for this branch and ${res.updated} other ${res.updated === 1 ? 'branch' : 'branches'}, but ${res.failed.length} failed to update.`,
          )
        } else {
          setSavedMessage(
            `Settings saved and applied to ${res.updated} other ${res.updated === 1 ? 'branch' : 'branches'}.`,
          )
        }
        setApplyToOthers(false)
      } else {
        setSavedMessage('Settings saved.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  const branchDisplayName = currentProperty?.name || form.name || 'Branch'
  const branchDisplayCode = currentProperty?.code
  const branchDisplayLocation = formatBranchLocation({
    region: form.region || currentProperty?.region,
    address: form.address || currentProperty?.address,
  })

  return (
    <div>
      <PageHeader
        title="Branch Settings"
        subtitle={`Configure details and rates for ${branchDisplayName}${branchDisplayCode ? ` (${branchDisplayCode})` : ''}`}
      />

      <Panel>
        {/* Branch Context Banner */}
        <div className="mb-6 rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--color-ink)]">Current Branch:</span>
            <span className="font-medium text-[var(--color-ink)]">{branchDisplayName}</span>
            {branchDisplayCode && (
              <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] border border-[var(--color-line)] text-[var(--color-muted)]">
                {branchDisplayCode}
              </span>
            )}
            {branchDisplayLocation && (
              <span className="rounded bg-white px-2 py-0.5 text-[11px] border border-[var(--color-line)] text-[var(--color-muted)]">
                {branchDisplayLocation}
              </span>
            )}
            {organization?.name && (
              <span className="text-[var(--color-accent)] font-medium">· {organization.name}</span>
            )}
          </div>
          <span className="text-[11px] text-[var(--color-muted)]">
            Rates and settings configured here apply uniquely to this branch.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Operating Model / Property Category */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[var(--color-ink)] uppercase tracking-wider">
                Operating Model / Category
              </label>
              <span className="text-[11px] text-[var(--color-muted)]">
                {canChangeModel
                  ? 'Click a category to change (Owner only)'
                  : 'Fixed category (Account Owner only)'}
              </span>
            </div>

            {!canChangeModel ? (
              // Read-only locked view for regular staff
              <div className="flex items-center justify-between p-3.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)]">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[var(--color-line)] text-[var(--color-accent)]">
                    <PropertyTypeIcon type={form.propertyType || 'guesthouse'} className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--color-ink)]">
                        {CATEGORY_OPTIONS.find((c) => c.id === (form.propertyType || 'guesthouse'))?.label || 'Guest House / Lodge'}
                      </span>
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.2 text-[10px] font-medium text-emerald-800">
                        Active Model
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      {CATEGORY_OPTIONS.find((c) => c.id === (form.propertyType || 'guesthouse'))?.desc}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-[var(--color-muted)] hidden sm:inline-flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span>Locked for staff</span>
                </span>
              </div>
            ) : (
              // Editable category selector with confirmation guard for Account Owner / Super Admin
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {CATEGORY_OPTIONS.map((cat) => {
                  const isSelected = (form.propertyType || 'guesthouse') === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        if (!isSelected) {
                          setPendingCategorySwitch(cat.id)
                        }
                      }}
                      className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition ${
                        isSelected
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-ink)] font-semibold shadow-xs'
                          : 'border-[var(--color-line)] bg-white text-[var(--color-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-ink)] cursor-pointer'
                      }`}
                    >
                      <div className={`mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg ${isSelected ? 'text-[var(--color-accent)]' : 'text-[var(--color-muted)]'}`}>
                        <PropertyTypeIcon type={cat.id} className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-medium">{cat.label}</span>
                      <span className="text-[10px] text-[var(--color-muted)] mt-0.5 leading-tight">{cat.desc}</span>
                      {isSelected && (
                        <span className="mt-1.5 text-[9px] font-semibold text-[var(--color-accent)] uppercase tracking-wider">
                          Active
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div id="profile" className="space-y-4 pt-2 border-t border-[var(--color-line)] scroll-mt-6">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">Property Profile</h2>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Property name</span>
              <input
                value={form.name ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                disabled={!canEdit}
                required
                className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2.5 disabled:opacity-60"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">Region</span>
                <input
                  list="settings-branch-regions"
                  value={form.region ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                  disabled={!canEdit}
                  placeholder="e.g. Greater Accra, Ashanti"
                  className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2.5 disabled:opacity-60"
                />
                <datalist id="settings-branch-regions">
                  {GHANA_REGIONS.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </label>

              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">City / Street address</span>
                <input
                  value={form.address ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  disabled={!canEdit}
                  placeholder="Street, neighborhood, town"
                  className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2.5 disabled:opacity-60"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Phone</span>
              <input
                value={form.phone ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                disabled={!canEdit}
                placeholder="+233 ..."
                className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2.5 disabled:opacity-60"
              />
            </label>

            <label id="guest-info" className="flex flex-col gap-1.5 text-sm scroll-mt-6">
              <span className="font-medium">WiFi password</span>
              <input
                value={form.wifiPassword ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, wifiPassword: e.target.value }))}
                disabled={!canEdit}
                placeholder="Shown on guest folio links & receipts"
                className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2.5 disabled:opacity-60"
              />
            </label>

            {form.propertyType === 'airbnb' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-medium">Default Door / Keybox PIN</span>
                  <input
                    value={form.defaultDoorCode ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, defaultDoorCode: e.target.value }))}
                    disabled={!canEdit}
                    placeholder="e.g. 4829# or Lockbox 1234"
                    className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2.5 disabled:opacity-60"
                  />
                  <span className="text-[11px] text-[var(--color-muted)]">Sent automatically in WhatsApp check-in receipt</span>
                </label>

                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-medium">Self Check-in Instructions</span>
                  <input
                    value={form.checkInInstructions ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, checkInInstructions: e.target.value }))}
                    disabled={!canEdit}
                    placeholder="Gate entry, parking bay, elevator info..."
                    className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2.5 disabled:opacity-60"
                  />
                  <span className="text-[11px] text-[var(--color-muted)]">Included in self-service guest folio</span>
                </label>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">Check-in time</span>
                <input
                  type="time"
                  value={form.checkInTime ?? '14:00'}
                  onChange={(e) => setForm((f) => ({ ...f, checkInTime: e.target.value }))}
                  disabled={!canEdit}
                  className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2.5 disabled:opacity-60"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">Check-out time</span>
                <input
                  type="time"
                  value={form.checkOutTime ?? '11:00'}
                  onChange={(e) => setForm((f) => ({ ...f, checkOutTime: e.target.value }))}
                  disabled={!canEdit}
                  className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2.5 disabled:opacity-60"
                />
              </label>
            </div>
          </div>

          {/* Theme & Brand Color */}
          <div className="pt-2 border-t border-[var(--color-line)]">
            <ThemeSelector
              valueThemeId={form.colorThemeId}
              valueAccentColor={form.accentColor}
              disabled={!canEdit}
              onChange={(colorThemeId, accentColor) => {
                setForm((f) => ({ ...f, colorThemeId, accentColor }))
                applyThemeToDocument(accentColor, colorThemeId)
              }}
            />
          </div>

          {/* Category-Specific Rates Configuration */}
          <div id="rates" className="scroll-mt-6 space-y-4">
          {(() => {
            const showPublic = form.showPublicRates ?? Boolean(form.ratesConfigured)
            return (
              <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-4 space-y-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[var(--color-ink)]">
                      Public Guest Page Rate Visibility
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">
                      Choose whether guests visiting your public link see your prices or an
                      “Available on Request” inquiry card.
                    </p>
                  </div>
                  <span
                    className={`w-fit shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                      showPublic
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-900 border-amber-200'
                    }`}
                  >
                    {showPublic ? 'Rates visible publicly' : 'Hidden · Available on Request'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setForm((f) => ({ ...f, showPublicRates: true }))}
                    className={`rounded-xl border px-3.5 py-2.5 text-left transition disabled:opacity-60 ${
                      showPublic
                        ? 'border-[var(--color-accent)] bg-white ring-1 ring-[var(--color-accent)] shadow-xs'
                        : 'border-[var(--color-line)] bg-white/60 hover:bg-white'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      Show rates publicly
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                      Display your configured room categories &amp; prices on your public page.
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setForm((f) => ({ ...f, showPublicRates: false }))}
                    className={`rounded-xl border px-3.5 py-2.5 text-left transition disabled:opacity-60 ${
                      !showPublic
                        ? 'border-[var(--color-accent)] bg-white ring-1 ring-[var(--color-accent)] shadow-xs'
                        : 'border-[var(--color-line)] bg-white/60 hover:bg-white'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      Keep rates private (“Available on Request”)
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                      Hide prices publicly and ask guests to WhatsApp or call the front desk.
                    </p>
                  </button>
                </div>
              </div>
            )
          })()}
          {form.propertyType === 'airbnb' ? (
            <div className="space-y-4 pt-2 border-t border-[var(--color-line)]">
              <div>
                <h2 className="text-sm font-semibold text-[var(--color-ink)]">Airbnb & Apartment Rates (₵)</h2>
                <p className="text-xs text-[var(--color-muted)] mt-0.5">
                  Standard nightly pricing and turnover cleaning fees applied to short-stay apartments.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="flex flex-col gap-1.5 text-sm rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-4">
                  <span className="font-medium text-[var(--color-ink)]">Nightly rate (₵)</span>
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-[var(--color-muted)]">₵</span>
                    <input
                      type="number"
                      min={0}
                      value={form.airbnbRates?.nightlyRate ?? DEFAULT_AIRBNB_RATES.nightlyRate}
                      disabled={!canEdit}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          airbnbRates: {
                            ...(f.airbnbRates ?? DEFAULT_AIRBNB_RATES),
                            nightlyRate: Math.max(0, Number(e.target.value)),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 disabled:opacity-60"
                    />
                  </div>
                  <span className="text-xs text-[var(--color-muted)] mt-1">Base rate per night</span>
                </label>

                <label className="flex flex-col gap-1.5 text-sm rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-4">
                  <span className="font-medium text-[var(--color-ink)]">Weekend rate (₵)</span>
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-[var(--color-muted)]">₵</span>
                    <input
                      type="number"
                      min={0}
                      value={form.airbnbRates?.weekendRate ?? DEFAULT_AIRBNB_RATES.weekendRate ?? 750}
                      disabled={!canEdit}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          airbnbRates: {
                            ...(f.airbnbRates ?? DEFAULT_AIRBNB_RATES),
                            weekendRate: Math.max(0, Number(e.target.value)),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 disabled:opacity-60"
                    />
                  </div>
                  <span className="text-xs text-[var(--color-muted)] mt-1">Fri – Sun rate</span>
                </label>

                <label className="flex flex-col gap-1.5 text-sm rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-4">
                  <span className="font-medium text-[var(--color-ink)]">Turnover cleaning fee (₵)</span>
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-[var(--color-muted)]">₵</span>
                    <input
                      type="number"
                      min={0}
                      value={form.airbnbRates?.cleaningFee ?? DEFAULT_AIRBNB_RATES.cleaningFee}
                      disabled={!canEdit}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          airbnbRates: {
                            ...(f.airbnbRates ?? DEFAULT_AIRBNB_RATES),
                            cleaningFee: Math.max(0, Number(e.target.value)),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 disabled:opacity-60"
                    />
                  </div>
                  <span className="text-xs text-[var(--color-muted)] mt-1">One-time per stay</span>
                </label>

                <label className="flex flex-col gap-1.5 text-sm rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-4">
                  <span className="font-medium text-[var(--color-ink)]">Security deposit (₵)</span>
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-[var(--color-muted)]">₵</span>
                    <input
                      type="number"
                      min={0}
                      value={form.airbnbRates?.securityDeposit ?? DEFAULT_AIRBNB_RATES.securityDeposit ?? 200}
                      disabled={!canEdit}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          airbnbRates: {
                            ...(f.airbnbRates ?? DEFAULT_AIRBNB_RATES),
                            securityDeposit: Math.max(0, Number(e.target.value)),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 disabled:opacity-60"
                    />
                  </div>
                  <span className="text-xs text-[var(--color-muted)] mt-1">Refundable deposit</span>
                </label>
              </div>
            </div>
          ) : form.propertyType === 'hotel' || form.propertyType === 'resort' ? (
            <div className="space-y-4 pt-2 border-t border-[var(--color-line)]">
              <div>
                <h2 className="text-sm font-semibold text-[var(--color-ink)]">
                  {form.propertyType === 'resort' ? 'Resort Villa & Room Nightly Rates (₵)' : 'Hotel Room Nightly Rates (₵)'}
                </h2>
                <p className="text-xs text-[var(--color-muted)] mt-0.5">
                  Customize each category heading, description, and nightly rate. Uncheck any tier your branch does not offer.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    {
                      key: 'standard' as const,
                      priceField: 'standardNightly' as const,
                      defaultName:
                        form.propertyType === 'resort' ? 'Standard Chalet / Room' : 'Standard Room',
                      defaultDesc:
                        form.propertyType === 'resort'
                          ? 'Peaceful retreat room with private bath and resort access.'
                          : 'Comfortable air-conditioned hotel room with en-suite bath and workspace.',
                    },
                    {
                      key: 'deluxe' as const,
                      priceField: 'deluxeNightly' as const,
                      defaultName:
                        form.propertyType === 'resort' ? 'Deluxe Villa / Oceanfront' : 'Deluxe Room',
                      defaultDesc:
                        form.propertyType === 'resort'
                          ? 'Upgraded private villa with scenic views and premium amenities.'
                          : 'Spacious upgraded room with plush bedding and seating area.',
                    },
                    {
                      key: 'suite' as const,
                      priceField: 'suiteNightly' as const,
                      defaultName:
                        form.propertyType === 'resort'
                          ? 'Executive Suite / Presidential Villa'
                          : 'Executive Suite',
                      defaultDesc:
                        form.propertyType === 'resort'
                          ? 'Signature luxury accommodation with private lounge and king bed.'
                          : 'Expansive king-size executive suite with separate lounge area.',
                    },
                  ]
                ).map((tier) => {
                  const hotelRates = { ...DEFAULT_HOTEL_RATES, ...form.hotelRates }
                  const meta = hotelRates[tier.key] ?? {}
                  const enabled = meta.enabled !== false
                  const price = hotelRates[tier.priceField]

                  return (
                    <div
                      key={tier.key}
                      className={`flex flex-col gap-2.5 text-sm rounded-xl border border-[var(--color-line)] p-4 transition ${
                        enabled ? 'bg-[var(--color-cream)]' : 'bg-[var(--color-cream)]/40 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                          {tier.key} tier
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-ink)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={enabled}
                            disabled={!canEdit}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                hotelRates: {
                                  ...(f.hotelRates ?? DEFAULT_HOTEL_RATES),
                                  [tier.key]: {
                                    ...(f.hotelRates?.[tier.key] ?? {}),
                                    enabled: e.target.checked,
                                  },
                                },
                              }))
                            }
                            className="h-3.5 w-3.5 rounded accent-[var(--color-accent)]"
                          />
                          <span>Offered</span>
                        </label>
                      </div>

                      <input
                        type="text"
                        value={meta.name ?? tier.defaultName}
                        disabled={!canEdit || !enabled}
                        placeholder={tier.defaultName}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            hotelRates: {
                              ...(f.hotelRates ?? DEFAULT_HOTEL_RATES),
                              [tier.key]: {
                                ...(f.hotelRates?.[tier.key] ?? {}),
                                name: e.target.value,
                              },
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] disabled:opacity-60"
                      />

                      {enabled && (
                        <>
                          <div className="flex items-center gap-1">
                            <span className="text-[var(--color-muted)]">₵</span>
                            <input
                              type="number"
                              min={0}
                              value={price}
                              disabled={!canEdit}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  hotelRates: {
                                    ...(f.hotelRates ?? DEFAULT_HOTEL_RATES),
                                    [tier.priceField]: Math.max(0, Number(e.target.value)),
                                  },
                                }))
                              }
                              className="w-full rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 disabled:opacity-60"
                            />
                            <span className="text-xs text-[var(--color-muted)] shrink-0">/night</span>
                          </div>

                          <input
                            type="text"
                            value={meta.description ?? ''}
                            disabled={!canEdit}
                            placeholder={tier.defaultDesc}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                hotelRates: {
                                  ...(f.hotelRates ?? DEFAULT_HOTEL_RATES),
                                  [tier.key]: {
                                    ...(f.hotelRates?.[tier.key] ?? {}),
                                    description: e.target.value,
                                  },
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-[var(--color-line)] bg-white/80 px-2.5 py-1.5 text-[11px] text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 disabled:opacity-60"
                          />
                          <span className="text-xs text-[var(--color-muted)]">{formatMoney(price)} / night</span>
                        </>
                      )}
                    </div>
                  )
                })}

                {(form.hotelRates?.custom ?? []).map((customTier) => {
                  const enabled = customTier.enabled !== false
                  const updateCustomTier = (patch: Partial<CustomHotelTier>) =>
                    setForm((f) => ({
                      ...f,
                      hotelRates: {
                        ...(f.hotelRates ?? DEFAULT_HOTEL_RATES),
                        custom: (f.hotelRates?.custom ?? []).map((c) =>
                          c.id === customTier.id ? { ...c, ...patch } : c,
                        ),
                      },
                    }))
                  const removeCustomTier = () =>
                    setForm((f) => ({
                      ...f,
                      hotelRates: {
                        ...(f.hotelRates ?? DEFAULT_HOTEL_RATES),
                        custom: (f.hotelRates?.custom ?? []).filter((c) => c.id !== customTier.id),
                      },
                    }))

                  return (
                    <div
                      key={customTier.id}
                      className={`flex flex-col gap-2.5 text-sm rounded-xl border border-[var(--color-line)] p-4 transition ${
                        enabled ? 'bg-[var(--color-cream)]' : 'bg-[var(--color-cream)]/40 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-accent)]">
                          Custom tier
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-ink)] cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={enabled}
                              disabled={!canEdit}
                              onChange={(e) => updateCustomTier({ enabled: e.target.checked })}
                              className="h-3.5 w-3.5 rounded accent-[var(--color-accent)]"
                            />
                            <span>Offered</span>
                          </label>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={removeCustomTier}
                              title="Remove custom tier"
                              className="rounded px-1.5 py-0.5 text-xs text-rose-700 hover:bg-rose-50"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>

                      <input
                        type="text"
                        value={customTier.name}
                        disabled={!canEdit || !enabled}
                        placeholder="e.g. Family Suite"
                        onChange={(e) => updateCustomTier({ name: e.target.value })}
                        className="w-full rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] disabled:opacity-60"
                      />

                      {enabled && (
                        <>
                          <div className="flex items-center gap-1">
                            <span className="text-[var(--color-muted)]">₵</span>
                            <input
                              type="number"
                              min={0}
                              value={customTier.nightlyRate}
                              disabled={!canEdit}
                              onChange={(e) =>
                                updateCustomTier({ nightlyRate: Math.max(0, Number(e.target.value)) })
                              }
                              className="w-full rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 disabled:opacity-60"
                            />
                            <span className="text-xs text-[var(--color-muted)] shrink-0">/night</span>
                          </div>

                          <input
                            type="text"
                            value={customTier.description ?? ''}
                            disabled={!canEdit}
                            placeholder="Short description for guests"
                            onChange={(e) => updateCustomTier({ description: e.target.value })}
                            className="w-full rounded-lg border border-[var(--color-line)] bg-white/80 px-2.5 py-1.5 text-[11px] text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 disabled:opacity-60"
                          />
                          <span className="text-xs text-[var(--color-muted)]">
                            {formatMoney(customTier.nightlyRate)} / night
                          </span>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const newTier: CustomHotelTier = {
                        id: `tier_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                        name: 'VIP / Family Room',
                        nightlyRate: form.hotelRates?.deluxeNightly ?? DEFAULT_HOTEL_RATES.deluxeNightly,
                        description: '',
                        enabled: true,
                      }
                      setForm((f) => ({
                        ...f,
                        hotelRates: {
                          ...(f.hotelRates ?? DEFAULT_HOTEL_RATES),
                          custom: [...(f.hotelRates?.custom ?? []), newTier],
                        },
                      }))
                    }}
                    className="rounded-xl border border-dashed border-[var(--color-accent)] bg-white px-4 py-2 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] transition"
                  >
                    + Add custom room tier
                  </button>
                  <span className="text-[11px] text-[var(--color-muted)]">
                    Assign custom tiers to individual rooms under Rooms → Add/Edit Room.
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 pt-2 border-t border-[var(--color-line)]">
              <div>
                <h2 className="text-sm font-semibold text-[var(--color-ink)]">Guest House Hourly & Daily Rates (₵)</h2>
                <p className="text-xs text-[var(--color-muted)] mt-0.5">
                  Rename any room category, customize short-stay hour tiers, turn off unused categories, or add extra custom categories.
                </p>
              </div>
              <RateBandFields
                slotHint="Standard AC Rooms"
                defaultTitle="Deluxe AC Room"
                defaultDescription="Comfortable air-conditioned room with private bath, desk, and TV."
                band={form.rates.ac}
                disabled={!canEdit}
                onChange={(ac) => updateRates({ ...form.rates, ac })}
              />
              <RateBandFields
                slotHint="AC Suites / King Rooms"
                defaultTitle="Executive AC Suite"
                defaultDescription="Spacious king-size room with cooling and lounge area."
                band={form.rates.acKing}
                disabled={!canEdit}
                onChange={(acKing) => updateRates({ ...form.rates, acKing })}
              />
              <RateBandFields
                slotHint="Non-AC / Fan Rooms"
                defaultTitle="Standard Non-AC"
                defaultDescription="Clean, airy room equipped with ceiling fan and private bathroom."
                band={form.rates.nonAc}
                disabled={!canEdit}
                onChange={(nonAc) => updateRates({ ...form.rates, nonAc })}
              />

              {(form.rates.custom ?? []).map((customBand) => (
                <RateBandFields
                  key={customBand.id}
                  slotHint="Custom Room Category"
                  defaultTitle={customBand.name || 'Custom Category'}
                  defaultDescription="Add a short description for guests."
                  band={customBand}
                  disabled={!canEdit}
                  onChange={(updated) => {
                    const nextCustom: CustomRateCategory[] = (form.rates.custom ?? []).map((c) =>
                      c.id === customBand.id
                        ? { ...c, ...updated, id: customBand.id, name: updated.name ?? c.name }
                        : c,
                    )
                    updateRates({ ...form.rates, custom: nextCustom })
                  }}
                  onRemove={() => {
                    const nextCustom = (form.rates.custom ?? []).filter(
                      (c) => c.id !== customBand.id,
                    )
                    updateRates({ ...form.rates, custom: nextCustom })
                  }}
                />
              ))}

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const newCategory: CustomRateCategory = {
                        id: `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                        name: 'VIP Room',
                        description: '',
                        enabled: true,
                        fullDay: form.rates.acKing.fullDay || 350,
                        oneHour: form.rates.acKing.oneHour || 100,
                        twoHours: form.rates.acKing.twoHours || 180,
                        threeHours: form.rates.acKing.threeHours || 250,
                        extraHourRate: form.rates.acKing.extraHourRate ?? 50,
                        hourlyTiers: getHourlyTiers(form.rates.acKing),
                      }
                      updateRates({
                        ...form.rates,
                        custom: [...(form.rates.custom ?? []), newCategory],
                      })
                    }}
                    className="rounded-xl border border-dashed border-[var(--color-accent)] bg-white px-4 py-2 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] transition"
                  >
                    + Add custom room category
                  </button>
                  <span className="text-[11px] text-[var(--color-muted)]">
                    Assign custom categories to specific rooms when adding or editing rooms.
                  </span>
                </div>
              )}
            </div>
          )}
          </div>

          {/* Taxes, Service Charge, Long-Stay Discounts & House Rules */}
          <div className="space-y-4 pt-2 border-t border-[var(--color-line)]">
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-ink)]">
                Taxes, Service Charge &amp; Long-Stay Discounts
              </h2>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">
                Optional percentages automatically applied to new bookings (leave at 0 if not applicable).
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-1 text-xs rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-3">
                <span className="font-medium text-[var(--color-ink)]">Tax / VAT / Levy (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={form.taxRatePercent ?? 0}
                  disabled={!canEdit}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      taxRatePercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    }))
                  }
                  className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-sm disabled:opacity-60"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-3">
                <span className="font-medium text-[var(--color-ink)]">Service Charge (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={form.serviceChargePercent ?? 0}
                  disabled={!canEdit}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      serviceChargePercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    }))
                  }
                  className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-sm disabled:opacity-60"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-3">
                <span className="font-medium text-[var(--color-ink)]">7+ Night Discount (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.weeklyDiscountPercent ?? 0}
                  disabled={!canEdit}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      weeklyDiscountPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    }))
                  }
                  className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-sm disabled:opacity-60"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-3">
                <span className="font-medium text-[var(--color-ink)]">28+ Night Discount (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.monthlyDiscountPercent ?? 0}
                  disabled={!canEdit}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      monthlyDiscountPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    }))
                  }
                  className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1.5 text-sm disabled:opacity-60"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">House Rules (Optional)</span>
              <textarea
                rows={2}
                value={form.houseRules ?? ''}
                disabled={!canEdit}
                onChange={(e) => setForm((f) => ({ ...f, houseRules: e.target.value }))}
                placeholder="e.g. No smoking indoors · Quiet hours after 10 PM · Valid ID required at check-in"
                className="rounded-lg border border-[var(--color-line)] bg-[var(--color-cream)] px-3 py-2 text-sm disabled:opacity-60"
              />
              <span className="text-[11px] text-[var(--color-muted)]">
                Shown on your Public Guest Page so guests know your policies before booking.
              </span>
            </label>
          </div>

          {/* Multi-Branch Sync Controls (Org Admins / Super Admins with 2+ branches) */}
          {canSyncToOtherBranches && (
            <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)]/80 p-4 space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyToOthers}
                  onChange={(e) => {
                    const checked = e.target.checked
                    setApplyToOthers(checked)
                    if (checked && selectedBranchIds.length === 0) {
                      setSelectedBranchIds(otherBranches.map((b) => b.id))
                    }
                  }}
                  className="mt-0.5 h-4 w-4 rounded accent-[var(--color-accent)]"
                />
                <div>
                  <span className="text-sm font-semibold text-[var(--color-ink)]">
                    Also apply changes to other branches ({otherBranches.length})
                  </span>
                  <p className="text-xs text-[var(--color-muted)] mt-0.5">
                    Copy selected settings below to other branches in your organization. Each
                    branch’s own name, address, phone, and Wi-Fi password always stay untouched.
                  </p>
                </div>
              </label>

              {applyToOthers && (
                <div className="space-y-4 border-t border-[var(--color-line)] pt-3">
                  {/* What to copy */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                      Settings to copy
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(
                        [
                          {
                            key: 'rates' as const,
                            label: 'Room rates, categories & public visibility',
                          },
                          {
                            key: 'schedule' as const,
                            label: 'Check-in & check-out times',
                          },
                          {
                            key: 'theme' as const,
                            label: 'Brand theme & accent color',
                          },
                          {
                            key: 'operatingModel' as const,
                            label: 'Operating model (Hotel / Guest House / Airbnb / Resort)',
                          },
                        ]
                      ).map((item) => (
                        <label
                          key={item.key}
                          className="flex items-center gap-2 rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={syncSections[item.key]}
                            onChange={(e) =>
                              setSyncSections((prev) => ({
                                ...prev,
                                [item.key]: e.target.checked,
                              }))
                            }
                            className="h-3.5 w-3.5 rounded accent-[var(--color-accent)]"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Which branches */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                        Target branches ({validTargetBranchIds.length} of {otherBranches.length} selected)
                      </p>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setSelectedBranchIds(otherBranches.map((b) => b.id))}
                          className="font-medium text-[var(--color-accent)] hover:underline"
                        >
                          Select all
                        </button>
                        <span className="text-[var(--color-line)]">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedBranchIds([])}
                          className="text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {otherBranches.map((branch) => {
                        const checked = validTargetBranchIds.includes(branch.id)
                        const branchLoc = formatBranchLocation(branch)
                        return (
                          <label
                            key={branch.id}
                            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition ${
                              checked
                                ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                                : 'border-[var(--color-line)] bg-white text-[var(--color-muted)]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedBranchIds((prev) => [...prev, branch.id])
                                } else {
                                  setSelectedBranchIds((prev) =>
                                    prev.filter((id) => id !== branch.id),
                                  )
                                }
                              }}
                              className="h-3.5 w-3.5 rounded accent-[var(--color-accent)]"
                            />
                            <span>{branch.name}</span>
                            {branchLoc && (
                              <span className="text-[11px] opacity-80">· {branchLoc}</span>
                            )}
                            {branch.code && (
                              <span className="font-mono text-[10px] opacity-75">
                                ({branch.code})
                              </span>
                            )}
                          </label>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
          )}
          {savedMessage && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {savedMessage}
            </p>
          )}

          {canEdit ? (
            <button
              type="submit"
              disabled={
                saving ||
                (applyToOthers &&
                  (validTargetBranchIds.length === 0 || !hasAnySectionSelected))
              }
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {saving
                ? 'Saving…'
                : applyToOthers && validTargetBranchIds.length > 0
                  ? `Save & apply to ${validTargetBranchIds.length} other ${validTargetBranchIds.length === 1 ? 'branch' : 'branches'}`
                  : 'Save settings'}
            </button>
          ) : (
            <p className="text-sm text-[var(--color-muted)]">
              Ask a manager or administrator of {branchDisplayName} to update property settings.
              {profile?.displayName && ` (Signed in as ${profile.displayName})`}
            </p>
          )}
        </form>
      </Panel>

      {currentPropertyId && (
        <div className="mt-6">
          <SuggestionQRPanel propertyId={currentPropertyId} settings={settings} />
        </div>
      )}

      {/* Confirmation Modal when Account Owner switches Operating Model */}
      {pendingCategorySwitch && (() => {
        const currentCat = CATEGORY_OPTIONS.find((c) => c.id === (form.propertyType || 'guesthouse'))
        const targetCat = CATEGORY_OPTIONS.find((c) => c.id === pendingCategorySwitch)

        return createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[var(--color-line)] space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[var(--color-ink)]">
                    Change Operating Model?
                  </h3>
                  <p className="text-xs text-[var(--color-muted)] mt-0.5">
                    This will reconfigure this branch's pricing engine and front-desk workflows.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)] p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-muted)]">Current Model:</span>
                  <span className="font-semibold text-[var(--color-ink)] flex items-center gap-1.5">
                    <PropertyTypeIcon type={currentCat?.id} className="w-4 h-4 text-[var(--color-muted)]" />
                    <span>{currentCat?.label}</span>
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--color-line)] pt-1.5">
                  <span className="text-[var(--color-muted)]">New Model:</span>
                  <span className="font-semibold text-[var(--color-accent)] flex items-center gap-1.5">
                    <PropertyTypeIcon type={targetCat?.id} className="w-4 h-4 text-[var(--color-accent)]" />
                    <span>{targetCat?.label}</span>
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-[var(--color-muted)] bg-amber-50/70 border border-amber-200/60 rounded-xl p-3">
                <p className="font-medium text-amber-900">What will change:</p>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-800">
                  <li>Your rates panel will switch to {targetCat?.label} pricing structures.</li>
                  <li>Front-desk Walk-in & Reservation forms will adapt to {targetCat?.label} standards.</li>
                  <li>Digital folio links and WhatsApp receipts will update accordingly.</li>
                </ul>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingCategorySwitch(null)}
                  className="rounded-lg px-4 py-2 text-xs text-[var(--color-muted)] hover:bg-gray-100 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({ ...f, propertyType: pendingCategorySwitch }))
                    setPendingCategorySwitch(null)
                  }}
                  className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 transition shadow-xs"
                >
                  Confirm & Switch to {targetCat?.label}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      })()}
    </div>
  )
}
