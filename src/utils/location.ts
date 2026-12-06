export const GHANA_REGIONS = [
  'Greater Accra',
  'Ashanti',
  'Western',
  'Western North',
  'Central',
  'Eastern',
  'Volta',
  'Oti',
  'Northern',
  'Savannah',
  'North East',
  'Upper East',
  'Upper West',
  'Bono',
  'Bono East',
  'Ahafo',
] as const

export function formatBranchLocation(branch?: {
  region?: string | null
  address?: string | null
  location?: string | null
  settings?: { region?: string | null; address?: string | null }
} | null): string {
  if (!branch) return ''
  const region = (branch.region || branch.settings?.region || '').trim()
  const address = (branch.address || branch.location || branch.settings?.address || '').trim()

  if (region && address) {
    if (address.toLowerCase().includes(region.toLowerCase())) {
      return address
    }
    return `${address}, ${region}`
  }
  return region || address
}
