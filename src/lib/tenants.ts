import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore'
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { auth, db } from './firebase'
import { seedDefaultRoles, ensureSystemAdminRole } from './accessControl'
import { syncPublicPropertyListing } from './publicListings'
import { DEFAULT_PROPERTY_SETTINGS } from '../types'
import type {
  CreateOrganizationInput,
  CreatePropertyInput,
  Organization,
  OrganizationPlan,
  PropertyItem,
  PublicInvite,
  RegisterOrgInput,
} from '../types/tenant'

const ORGS_COLLECTION = 'organizations'
const PROPERTIES_COLLECTION = 'properties'
const PUBLIC_INVITES_COLLECTION = 'publicInvites'

const PLAN_DEFAULT_MAX_PROPERTIES: Record<OrganizationPlan, number> = {
  starter: 1,
  growth: 5,
  enterprise: 25,
}

function generateInviteToken(): string {
  return `inv_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36)}`
}

async function writePublicInvite(invite: PublicInvite): Promise<void> {
  await setDoc(doc(db, PUBLIC_INVITES_COLLECTION, invite.token), cleanUndefined(invite))
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function cleanUndefined<T extends Record<string, any>>(obj: T): T {
  const result: any = {}
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      result[key] = val
    }
  }
  return result
}

/**
 * Self-service waitlist / invitation request:
 * Records the prospective organization details for review and invitation.
 * Does NOT create a Firebase Auth user upfront.
 */
export async function registerOrganization(input: RegisterOrgInput): Promise<{ orgId: string }> {
  const orgRef = doc(collection(db, ORGS_COLLECTION))
  const orgId = orgRef.id
  const now = new Date().toISOString()
  const slug = `${slugify(input.organizationName)}-${orgId.slice(0, 5)}`

  const newOrg: Organization = {
    id: orgId,
    name: input.organizationName,
    slug,
    status: 'pending_approval',
    contactEmail: input.email.trim().toLowerCase(),
    contactPhone: input.phone || '',
    ownerUid: '',
    ownerName: input.ownerName,
    plan: 'starter',
    createdAt: now,
    notes: input.notes || '',
    propertiesCount: 0,
    maxProperties: input.estimatedProperties || 1,
    location: input.location || '',
    region: input.region || '',
    imageUrl: input.imageUrl || '',
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    propertyType: input.propertyType || 'guesthouse',
    unitsRange: input.unitsRange || '',
  }

  await setDoc(orgRef, cleanUndefined(newOrg))
  return { orgId }
}

/**
 * Super Admin subscribes to all organizations (with real-time updates)
 */
export function subscribeToAllOrganizations(
  onData: (orgs: Organization[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, ORGS_COLLECTION))
  return onSnapshot(
    q,
    (snap) => {
      const orgs: Organization[] = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Organization))
      // Sort newest first
      orgs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      onData(orgs)
    },
    (err) => {
      onError?.(err)
    },
  )
}

/**
 * Approves a pending organization from the waitlist
 */
/**
 * Approves a pending organization from the waitlist
 * Generates an onboarding invite token if the owner hasn't registered a password yet.
 */
export async function approveOrganization(
  orgId: string,
  approvedByUid: string,
): Promise<{ inviteToken?: string; propertyId: string }> {
  const orgSnap = await getDoc(doc(db, ORGS_COLLECTION, orgId))
  if (!orgSnap.exists()) throw new Error('Organization not found')
  const org = orgSnap.data() as Organization

  const now = new Date().toISOString()
  const propRef = doc(collection(db, PROPERTIES_COLLECTION))
  const initialPropId = propRef.id
  const initialPropName = `${org.name} - Main Branch`

  const propertySettings = {
    ...DEFAULT_PROPERTY_SETTINGS,
    name: initialPropName,
    address: org.location || '',
    region: org.region || '',
    phone: org.contactPhone || '',
    propertyType: (org.propertyType === 'hotel' || org.propertyType === 'airbnb' || org.propertyType === 'resort'
      ? org.propertyType
      : 'guesthouse') as 'guesthouse' | 'hotel' | 'airbnb' | 'resort',
  }

  // 1. Create the default primary property
  await setDoc(propRef, cleanUndefined({
    id: initialPropId,
    organizationId: orgId,
    name: initialPropName,
    code: 'HQ-1',
    address: org.location || '',
    region: org.region || '',
    phone: org.contactPhone || '',
    imageUrl: org.imageUrl || '',
    latitude: org.latitude ?? null,
    longitude: org.longitude ?? null,
    createdAt: now,
    settings: propertySettings,
  }))

  // 1b. Publish sanitized public stay listing
  await syncPublicPropertyListing(initialPropId, {
    name: initialPropName,
    code: 'HQ-1',
    address: org.location || '',
    region: org.region || '',
    phone: org.contactPhone || '',
    imageUrl: org.imageUrl || '',
    latitude: org.latitude ?? null,
    longitude: org.longitude ?? null,
    settings: propertySettings,
    rooms: [],
  })

  // 2. Initialize roles for the new property
  await seedDefaultRoles(initialPropId)
  await ensureSystemAdminRole(initialPropId)

  // 3. Generate onboarding invite token if owner hasn't registered yet
  let inviteToken: string | undefined = undefined
  if (!org.ownerUid) {
    inviteToken = org.inviteToken || generateInviteToken()
    await writePublicInvite({
      token: inviteToken,
      organizationId: orgId,
      organizationName: org.name,
      ownerName: org.ownerName || 'Property Admin',
      contactEmail: org.contactEmail.trim().toLowerCase(),
      propertyId: initialPropId,
      propertyName: initialPropName,
      propertyType: org.propertyType || 'guesthouse',
      location: org.location || '',
      region: org.region || '',
      unitsRange: org.unitsRange || '',
      accepted: false,
      createdAt: now,
    })
  }

  // 4. Activate the organization
  await updateDoc(
    doc(db, ORGS_COLLECTION, orgId),
    cleanUndefined({
      status: 'active',
      approvedAt: now,
      approvedBy: approvedByUid,
      propertiesCount: 1,
      primaryPropertyId: initialPropId,
      inviteToken: inviteToken || null,
    }),
  )

  // 5. Update the owner's staff profile if already set
  if (org.ownerUid) {
    await updateDoc(doc(db, 'staff', org.ownerUid), {
      propertyId: initialPropId,
      accessibleProperties: [initialPropId],
      pendingApproval: false,
    })
  }

  return { inviteToken, propertyId: initialPropId }
}

/**
 * Ensures an existing organization's invite token has a matching `publicInvites/{token}` doc
 * (or generates a new token if missing).
 */
export async function ensureOrgInviteToken(orgId: string): Promise<string> {
  const orgSnap = await getDoc(doc(db, ORGS_COLLECTION, orgId))
  if (!orgSnap.exists()) throw new Error('Organization not found')
  const org = { id: orgSnap.id, ...orgSnap.data() } as Organization

  if (!org.inviteToken) {
    return generateOrRefreshInviteToken(orgId)
  }

  const inviteSnap = await getDoc(doc(db, PUBLIC_INVITES_COLLECTION, org.inviteToken))
  if (!inviteSnap.exists()) {
    let primaryPropertyName = `${org.name} - Main Branch`
    if (org.primaryPropertyId) {
      const pSnap = await getDoc(doc(db, PROPERTIES_COLLECTION, org.primaryPropertyId))
      if (pSnap.exists()) {
        primaryPropertyName = (pSnap.data().name as string) || primaryPropertyName
      }
    }
    await writePublicInvite({
      token: org.inviteToken,
      organizationId: org.id,
      organizationName: org.name,
      ownerName: org.ownerName || 'Property Admin',
      contactEmail: org.contactEmail.trim().toLowerCase(),
      propertyId: org.primaryPropertyId || '',
      propertyName: primaryPropertyName,
      propertyType: org.propertyType || 'guesthouse',
      location: org.location || '',
      region: org.region || '',
      unitsRange: org.unitsRange || '',
      accepted: Boolean(org.inviteAcceptedAt && org.ownerUid),
      ...(org.inviteAcceptedAt ? { acceptedAt: org.inviteAcceptedAt } : {}),
      ...(org.ownerUid ? { acceptedByUid: org.ownerUid } : {}),
      createdAt: org.createdAt || new Date().toISOString(),
    })
  }

  return org.inviteToken
}

/**
 * Generate or refresh an onboarding invitation token for an organization
 */
export async function generateOrRefreshInviteToken(orgId: string): Promise<string> {
  const orgSnap = await getDoc(doc(db, ORGS_COLLECTION, orgId))
  if (!orgSnap.exists()) throw new Error('Organization not found')
  const org = { id: orgSnap.id, ...orgSnap.data() } as Organization

  let primaryPropertyId = org.primaryPropertyId || ''
  let primaryPropertyName = `${org.name} - Main Branch`

  if (primaryPropertyId) {
    const pSnap = await getDoc(doc(db, PROPERTIES_COLLECTION, primaryPropertyId))
    if (pSnap.exists()) {
      primaryPropertyName = (pSnap.data().name as string) || primaryPropertyName
    }
  }

  const oldToken = org.inviteToken
  const token = generateInviteToken()

  await updateDoc(doc(db, ORGS_COLLECTION, orgId), {
    inviteToken: token,
  })

  await writePublicInvite({
    token,
    organizationId: org.id,
    organizationName: org.name,
    ownerName: org.ownerName || 'Property Admin',
    contactEmail: org.contactEmail.trim().toLowerCase(),
    propertyId: primaryPropertyId,
    propertyName: primaryPropertyName,
    propertyType: org.propertyType || 'guesthouse',
    location: org.location || '',
    region: org.region || '',
    unitsRange: org.unitsRange || '',
    accepted: false,
    createdAt: new Date().toISOString(),
  })

  if (oldToken && oldToken !== token) {
    await deleteDoc(doc(db, PUBLIC_INVITES_COLLECTION, oldToken)).catch(() => {})
  }

  return token
}

/**
 * Super Admin updates an organization's plan and max branch quota
 */
export async function updateOrganizationPlanAndQuota(
  orgId: string,
  plan: OrganizationPlan,
  maxProperties: number,
): Promise<void> {
  await updateDoc(doc(db, ORGS_COLLECTION, orgId), {
    plan,
    maxProperties: Number(maxProperties) || 1,
  })
}

/**
 * Lookup sanitized invitation details via `publicInvites/{token}` (no read of `organizations` required).
 */
export async function getPublicInvite(token: string): Promise<PublicInvite> {
  if (!token) throw new Error('Invalid invite link.')
  const snap = await getDoc(doc(db, PUBLIC_INVITES_COLLECTION, token))
  if (!snap.exists()) {
    throw new Error('This invitation link is invalid or has expired.')
  }
  return { token: snap.id, ...snap.data() } as PublicInvite
}

/**
 * Prospective owner accepts an onboarding invite:
 * Creates their auth account and staff record, granting primary admin access to their property.
 */
export async function acceptOrganizationInvite(
  token: string,
  password: string,
  ownerName?: string,
): Promise<{ userUid: string; orgId: string }> {
  const invite = await getPublicInvite(token)

  if (invite.accepted && invite.acceptedByUid) {
    throw new Error('This workspace invitation has already been accepted. Please sign in directly.')
  }

  const primaryPropId = invite.propertyId
  if (!primaryPropId) {
    throw new Error('This invitation is missing an assigned branch. Please ask your administrator for a fresh link.')
  }

  const displayName = (ownerName || invite.ownerName || 'Property Admin').trim()
  const email = invite.contactEmail.trim().toLowerCase()

  // Sign out any active user first to avoid session conflict
  if (auth.currentUser) {
    await signOut(auth)
  }

  // Create Firebase Auth user
  const userCredential = await createUserWithEmailAndPassword(auth, email, password)
  const user = userCredential.user
  const now = new Date().toISOString()

  // Create staff document (includes `inviteToken` so Firestore rules validate against `publicInvites/{token}`)
  const staffData = {
    uid: user.uid,
    email,
    displayName,
    propertyId: primaryPropId,
    organizationId: invite.organizationId,
    organizationName: invite.organizationName,
    assignmentType: 'direct',
    roleId: 'system-admin',
    isSuperAdmin: false,
    userType: 'org_admin',
    accessibleProperties: [primaryPropId],
    inviteToken: token,
    createdAt: now,
    createdBy: 'invitation_link',
  }

  await setDoc(doc(db, 'staff', user.uid), staffData)

  // Update organization with ownerUid and mark accepted
  await updateDoc(doc(db, ORGS_COLLECTION, invite.organizationId), {
    ownerUid: user.uid,
    ownerName: displayName,
    inviteAcceptedAt: now,
  })

  // Mark public invite as accepted so it cannot be reused
  await updateDoc(doc(db, PUBLIC_INVITES_COLLECTION, token), {
    accepted: true,
    acceptedAt: now,
    acceptedByUid: user.uid,
  })

  return { userUid: user.uid, orgId: invite.organizationId }
}


/**
 * Rejects a pending organization request
 */
export async function rejectOrganization(orgId: string, reason?: string): Promise<void> {
  const orgSnap = await getDoc(doc(db, ORGS_COLLECTION, orgId))
  if (!orgSnap.exists()) throw new Error('Organization not found')

  const now = new Date().toISOString()
  await updateDoc(doc(db, ORGS_COLLECTION, orgId), {
    status: 'rejected',
    rejectedAt: now,
    rejectionReason: reason || 'Application not accepted at this time.',
  })
}

/**
 * Suspends an active organization
 */
export async function suspendOrganization(orgId: string): Promise<void> {
  await updateDoc(doc(db, ORGS_COLLECTION, orgId), {
    status: 'suspended',
  })
}

/**
 * Reactivates a suspended organization
 */
export async function activateOrganization(orgId: string): Promise<void> {
  await updateDoc(doc(db, ORGS_COLLECTION, orgId), {
    status: 'active',
  })
}

/**
 * Super Admin manually provisions a new organization directly
 */
export async function createOrganizationDirectly(
  input: CreateOrganizationInput,
  adminUid: string,
): Promise<string> {
  const orgRef = doc(collection(db, ORGS_COLLECTION))
  const orgId = orgRef.id
  const now = new Date().toISOString()
  const slug = `${slugify(input.name)}-${orgId.slice(0, 5)}`

  const propRef = doc(collection(db, PROPERTIES_COLLECTION))
  const propId = propRef.id
  const propName = input.initialPropertyName?.trim() || `${input.name} - Branch 1`

  const propertySettings = {
    ...DEFAULT_PROPERTY_SETTINGS,
    name: propName,
    address: input.location || '',
    region: input.region || '',
    phone: input.phone || '',
    accentColor: input.accentColor || '#3d6b4f',
    colorThemeId: input.colorThemeId || 'sage',
  }

  // 1. Create property
  await setDoc(propRef, {
    id: propId,
    organizationId: orgId,
    name: propName,
    code: 'B-1',
    address: input.location || '',
    region: input.region || '',
    phone: input.phone || '',
    imageUrl: input.imageUrl || '',
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    createdAt: now,
    settings: propertySettings,
  })

  // 1b. Publish sanitized public stay listing
  await syncPublicPropertyListing(propId, {
    name: propName,
    code: 'B-1',
    address: input.location || '',
    region: input.region || '',
    phone: input.phone || '',
    imageUrl: input.imageUrl || '',
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    settings: propertySettings,
    rooms: [],
  })

  // 2. Initialize roles for property
  await seedDefaultRoles(propId)
  await ensureSystemAdminRole(propId)

  // 3. Generate initial onboarding invite token
  const inviteToken = generateInviteToken()
  const normalizedEmail = input.ownerEmail.trim().toLowerCase()
  const maxProperties = PLAN_DEFAULT_MAX_PROPERTIES[input.plan] ?? 1

  // 4. Create active organization
  const newOrg: Organization = {
    id: orgId,
    name: input.name,
    slug,
    status: 'active',
    contactEmail: normalizedEmail,
    contactPhone: input.phone || '',
    ownerUid: '',
    ownerName: input.ownerName,
    plan: input.plan,
    createdAt: now,
    approvedAt: now,
    approvedBy: adminUid,
    notes: input.notes || '',
    propertiesCount: 1,
    maxProperties,
    primaryPropertyId: propId,
    inviteToken,
    propertyType: 'guesthouse',
    imageUrl: input.imageUrl || '',
    location: input.location || '',
    region: input.region || '',
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
  }

  await setDoc(orgRef, cleanUndefined(newOrg))

  await writePublicInvite({
    token: inviteToken,
    organizationId: orgId,
    organizationName: input.name,
    ownerName: input.ownerName || 'Property Admin',
    contactEmail: normalizedEmail,
    propertyId: propId,
    propertyName: propName,
    propertyType: 'guesthouse',
    location: input.location || '',
    region: input.region || '',
    accepted: false,
    createdAt: now,
  })

  return orgId
}

/**
 * Subscribes to all properties for an organization
 */
export function subscribeToOrgProperties(
  organizationId: string,
  onData: (properties: PropertyItem[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, PROPERTIES_COLLECTION), where('organizationId', '==', organizationId))
  return onSnapshot(
    q,
    (snap) => {
      const items: PropertyItem[] = snap.docs.map((d) => {
        const data = d.data()
        return {
          id: d.id,
          organizationId: data.organizationId || organizationId,
          name: data.name || (data.settings?.name as string) || 'Unnamed Property',
          code: data.code,
          address: data.address || (data.settings?.address as string),
          region: data.region || (data.settings?.region as string),
          phone: data.phone || (data.settings?.phone as string),
          imageUrl: data.imageUrl,
          latitude: data.latitude,
          longitude: data.longitude,
          createdAt: data.createdAt || new Date().toISOString(),
          settings: data.settings,
        }
      })
      onData(items)
    },
    (err) => onError?.(err),
  )
}

/**
 * Creates an additional property under an active organization
 */
export async function createOrgProperty(
  organizationId: string,
  input: CreatePropertyInput,
  currentOrgPropertiesCount = 1,
  options?: { creatorUid?: string; isSuperAdmin?: boolean },
): Promise<string> {
  const orgSnap = await getDoc(doc(db, ORGS_COLLECTION, organizationId))
  if (!orgSnap.exists()) {
    throw new Error('Organization not found')
  }
  const org = orgSnap.data() as Organization
  const maxProperties = org.maxProperties ?? PLAN_DEFAULT_MAX_PROPERTIES[org.plan] ?? 1
  if (!options?.isSuperAdmin && currentOrgPropertiesCount >= maxProperties) {
    throw new Error(
      `Branch limit reached (${currentOrgPropertiesCount}/${maxProperties}). Contact your platform administrator to upgrade your plan quota.`,
    )
  }

  const propRef = doc(collection(db, PROPERTIES_COLLECTION))
  const propId = propRef.id
  const now = new Date().toISOString()
  const code = input.code || `B-${currentOrgPropertiesCount + 1}`
  const propertyType = (
    input.propertyType === 'hotel' ||
    input.propertyType === 'airbnb' ||
    input.propertyType === 'resort'
      ? input.propertyType
      : 'guesthouse'
  ) as 'guesthouse' | 'hotel' | 'airbnb' | 'resort'

  const propertySettings = {
    ...DEFAULT_PROPERTY_SETTINGS,
    name: input.name,
    address: input.address || '',
    region: input.region || '',
    phone: input.phone || '',
    propertyType,
    accentColor: input.accentColor || '#3d6b4f',
    colorThemeId: input.colorThemeId || 'sage',
  }

  await setDoc(propRef, {
    id: propId,
    organizationId,
    name: input.name,
    code,
    address: input.address || '',
    region: input.region || '',
    phone: input.phone || '',
    imageUrl: input.imageUrl || '',
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    createdAt: now,
    settings: propertySettings,
  })

  await syncPublicPropertyListing(propId, {
    name: input.name,
    code,
    address: input.address || '',
    region: input.region || '',
    phone: input.phone || '',
    imageUrl: input.imageUrl || '',
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    settings: propertySettings,
    rooms: [],
  })

  await seedDefaultRoles(propId)
  await ensureSystemAdminRole(propId)

  // Increment org properties count
  await updateDoc(doc(db, ORGS_COLLECTION, organizationId), {
    propertiesCount: currentOrgPropertiesCount + 1,
  })

  return propId
}

/**
 * Get organization by ID
 */
export async function getOrganization(orgId: string): Promise<Organization | null> {
  const snap = await getDoc(doc(db, ORGS_COLLECTION, orgId))
  if (!snap.exists()) return null
  return { id: snap.id, ...snap.data() } as Organization
}

/**
 * Subscribes directly to specific property documents by ID (for regular staff who do not list all org properties)
 */
export function subscribeToPropertiesByIds(
  propertyIds: string[],
  onData: (properties: PropertyItem[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const uniqueIds = Array.from(new Set(propertyIds.filter(Boolean)))
  if (uniqueIds.length === 0) {
    onData([])
    return () => {}
  }

  const byId = new Map<string, PropertyItem>()
  let loadedCount = 0
  const seen = new Set<string>()

  const emit = () => {
    const ordered: PropertyItem[] = []
    for (const id of uniqueIds) {
      const item = byId.get(id)
      if (item) ordered.push(item)
    }
    onData(ordered)
  }

  const unsubs = uniqueIds.map((id) =>
    onSnapshot(
      doc(db, PROPERTIES_COLLECTION, id),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data()
          byId.set(id, {
            id: snap.id,
            organizationId: data.organizationId || 'default',
            name: data.name || (data.settings?.name as string) || 'Unnamed Property',
            code: data.code,
            address: data.address || (data.settings?.address as string),
            region: data.region || (data.settings?.region as string),
            phone: data.phone || (data.settings?.phone as string),
            imageUrl: data.imageUrl,
            latitude: data.latitude,
            longitude: data.longitude,
            createdAt: data.createdAt || new Date().toISOString(),
            settings: data.settings,
          })
        } else {
          byId.delete(id)
        }
        if (!seen.has(id)) {
          seen.add(id)
          loadedCount += 1
        }
        if (loadedCount >= uniqueIds.length) {
          emit()
        }
      },
      (err) => onError?.(err),
    ),
  )

  return () => {
    for (const unsub of unsubs) unsub()
  }
}

/**
 * Subscribe to a single organization in real time (so suspension/plan updates take effect immediately)
 */
export function subscribeToOrganization(
  orgId: string,
  onData: (org: Organization | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, ORGS_COLLECTION, orgId),
    (snap) => {
      if (!snap.exists()) {
        onData(null)
      } else {
        onData({ id: snap.id, ...snap.data() } as Organization)
      }
    },
    (err) => onError?.(err),
  )
}
