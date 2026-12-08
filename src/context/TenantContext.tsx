import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from './AuthContext'
import {
  createOrgProperty,
  subscribeToOrgProperties,
  subscribeToOrganization,
  subscribeToPropertiesByIds,
} from '../lib/tenants'
import {
  DEFAULT_PROPERTY_FEATURES,
  type CreatePropertyInput,
  type Organization,
  type PropertyFeatures,
  type PropertyItem,
} from '../types/tenant'

interface TenantContextValue {
  organization: Organization | null
  properties: PropertyItem[]
  currentPropertyId: string
  currentProperty: PropertyItem | null
  setCurrentPropertyId: (id: string) => void
  addProperty: (input: CreatePropertyInput) => Promise<string>
  loading: boolean
  orgLoading: boolean
  isSuperAdmin: boolean
  isOrgAdmin: boolean
  isPendingApproval: boolean
  isSuspended: boolean
  isRejected: boolean
  effectiveFeatures: Required<PropertyFeatures>
}

const TenantContext = createContext<TenantContextValue | null>(null)

const STORAGE_KEY = 'guestplace_active_property_id'

export function TenantProvider({ children }: { children: ReactNode }) {
  const { profile, refreshProfile } = useAuth()
  const [organization, setOrganization] = useState<Organization | null>(null)
  const [orgLoading, setOrgLoading] = useState<boolean>(Boolean(profile?.organizationId))
  const [properties, setProperties] = useState<PropertyItem[]>([])
  const [currentPropertyId, setCurrentPropertyIdState] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEY) || profile?.propertyId || ''
  })
  const [loading, setLoading] = useState(true)

  const isSuperAdmin = Boolean(profile?.isSuperAdmin || profile?.userType === 'super_admin')
  const isOrgAdmin = Boolean(profile?.userType === 'org_admin' || isSuperAdmin)
  const isPendingApproval = Boolean(profile?.pendingApproval || organization?.status === 'pending_approval')
  const isSuspended = Boolean(!isSuperAdmin && organization?.status === 'suspended')
  const isRejected = Boolean(!isSuperAdmin && organization?.status === 'rejected')

  // Subscribe to organization in real time so suspension/plan updates take effect immediately
  useEffect(() => {
    if (!profile?.organizationId) {
      setOrganization(null)
      setOrgLoading(false)
      return
    }

    setOrgLoading(true)
    const unsub = subscribeToOrganization(
      profile.organizationId,
      (org) => {
        setOrganization(org)
        setOrgLoading(false)
      },
      (err) => {
        console.error('Failed to subscribe to organization:', err)
        setOrgLoading(false)
      },
    )

    return unsub
  }, [profile?.organizationId])

  // Subscribe to properties for this organization
  useEffect(() => {
    if (!profile) {
      setProperties([])
      setLoading(false)
      return
    }

    if (profile.organizationId && isOrgAdmin) {
      const unsub = subscribeToOrgProperties(
        profile.organizationId,
        (items) => {
          setProperties(items)
          setLoading(false)
        },
        (err) => {
          console.error('Failed to subscribe to organization properties:', err)
          setLoading(false)
        },
      )
      return unsub
    }

    const allowedIds = Array.from(
      new Set([
        ...(profile.propertyId ? [profile.propertyId] : []),
        ...(Array.isArray(profile.accessibleProperties) ? profile.accessibleProperties : []),
      ]),
    )

    if (allowedIds.length > 0) {
      const unsub = subscribeToPropertiesByIds(
        allowedIds,
        (items) => {
          if (items.length > 0) {
            setProperties(items)
          } else if (profile.propertyId) {
            setProperties([
              {
                id: profile.propertyId,
                organizationId: profile.organizationId || 'default',
                name: 'Main Property',
                createdAt: profile.createdAt,
              },
            ])
          } else {
            setProperties([])
          }
          setLoading(false)
        },
        (err) => {
          console.error('Failed to load assigned properties:', err)
          setLoading(false)
        },
      )
      return unsub
    }

    setProperties([])
    setLoading(false)
  }, [profile, isOrgAdmin])

  // Sync active property ID
  useEffect(() => {
    if (properties.length === 0) {
      if (profile?.propertyId) {
        setCurrentPropertyIdState(profile.propertyId)
      }
      return
    }

    // If currentPropertyId is not in properties, or not set, default to first or profile.propertyId
    const exists = properties.some((p) => p.id === currentPropertyId)
    if (!exists) {
      const preferred =
        properties.find((p) => p.id === profile?.propertyId)?.id || properties[0].id
      setCurrentPropertyIdState(preferred)
      localStorage.setItem(STORAGE_KEY, preferred)
    }
  }, [properties, currentPropertyId, profile?.propertyId])

  const setCurrentPropertyId = useCallback((id: string) => {
    setCurrentPropertyIdState(id)
    localStorage.setItem(STORAGE_KEY, id)
  }, [])

  const currentProperty = useMemo(() => {
    return properties.find((p) => p.id === currentPropertyId) || null
  }, [properties, currentPropertyId])

  const addProperty = useCallback(
    async (input: CreatePropertyInput) => {
      if (!profile?.organizationId) {
        throw new Error('No organization found to add property to')
      }
      const maxProps = organization?.maxProperties ?? 1
      if (!isSuperAdmin && properties.length >= maxProps) {
        throw new Error(
          `Branch limit reached (${properties.length}/${maxProps}). Contact your platform administrator to upgrade your plan quota.`,
        )
      }
      const newId = await createOrgProperty(
        profile.organizationId,
        input,
        properties.length,
        { creatorUid: profile.uid, isSuperAdmin },
      )
      await refreshProfile()
      setCurrentPropertyId(newId)
      return newId
    },
    [
      profile?.organizationId,
      profile?.uid,
      organization?.maxProperties,
      isSuperAdmin,
      properties.length,
      refreshProfile,
      setCurrentPropertyId,
    ],
  )

  const effectiveFeatures = useMemo<Required<PropertyFeatures>>(
    () => ({
      ...DEFAULT_PROPERTY_FEATURES,
      ...(organization?.features ?? {}),
      ...(currentProperty?.features ?? {}),
    }),
    [organization?.features, currentProperty?.features],
  )

  const value = useMemo(
    () => ({
      organization,
      properties,
      currentPropertyId,
      currentProperty,
      setCurrentPropertyId,
      addProperty,
      loading,
      orgLoading,
      effectiveFeatures,
      isSuperAdmin,
      isOrgAdmin,
      isPendingApproval,
      isSuspended,
      isRejected,
    }),
    [
      organization,
      properties,
      currentPropertyId,
      currentProperty,
      setCurrentPropertyId,
      addProperty,
      loading,
      orgLoading,
      effectiveFeatures,
      isSuperAdmin,
      isOrgAdmin,
      isPendingApproval,
      isSuspended,
      isRejected,
    ],
  )

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>
}

export function useTenant() {
  const ctx = useContext(TenantContext)
  if (!ctx) throw new Error('useTenant must be used within TenantProvider')
  return ctx
}
