import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { PendingApprovalScreen } from './components/auth/PendingApprovalScreen'
import { OrgStatusScreen } from './components/auth/OrgStatusScreen'
import { LoadingScreen } from './components/ui/LoadingScreen'
import { AppLayout } from './components/layout/AppLayout'
import { AuthProvider, useAuth } from './context/AuthContext'
import { LandingPage } from './pages/LandingPage'
import { TenantProvider, useTenant } from './context/TenantContext'
import { RbacProvider, useRbac } from './context/RbacContext'
import { GuestplaceProvider } from './context/GuestplaceContext'
import { OperationsProvider } from './context/OperationsContext'
const AccessPage = lazy(() => import('./pages/AccessPage').then((m) => ({ default: m.AccessPage })))
import { BookingsPage } from './pages/BookingsPage'
import { DashboardPage } from './pages/DashboardPage'
import { GuestsPage } from './pages/GuestsPage'
import { LoginPage } from './pages/LoginPage'
import { MessagesPage } from './pages/MessagesPage'
import { SettingsPage } from './pages/SettingsPage'
import { RoomsPage } from './pages/RoomsPage'
import { HousekeepingPage } from './pages/HousekeepingPage'
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })))
import { FolioPage } from './pages/FolioPage'
import { SuggestionPage } from './pages/SuggestionPage'
const PublicStayPage = lazy(() => import('./pages/PublicStayPage').then((m) => ({ default: m.PublicStayPage })))
import { InviteAcceptancePage } from './pages/InviteAcceptancePage'
const RegisterPage = lazy(() => import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })))
const ExplorePage = lazy(() => import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage })))
const ServiceRequestsPage = lazy(() => import('./pages/ServiceRequestsPage').then((m) => ({ default: m.ServiceRequestsPage })))
const GuestServicePage = lazy(() => import('./pages/GuestServicePage').then((m) => ({ default: m.GuestServicePage })))
const TermsPage = lazy(() => import('./pages/TermsPage').then((m) => ({ default: m.TermsPage })))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })))
import { AdminGuard } from './pages/admin/AdminGuard'

function AccessGuard() {
  const { can, loading } = useRbac()
  if (loading) return null
  if (!can('roles.view') && !can('groups.view') && !can('users.view')) {
    return <Navigate to="/" replace />
  }
  return <AccessPage />
}

function ReportsGuard() {
  const { can, loading } = useRbac()
  if (loading) return null
  if (!can('reports.view')) {
    return <Navigate to="/" replace />
  }
  return <ReportsPage />
}

function TenantStatusGate() {
  const {
    organization,
    orgLoading,
    isSuperAdmin,
    currentPropertyId,
    isPendingApproval,
    isSuspended,
    isRejected,
  } = useTenant()

  if (orgLoading) {
    return <LoadingScreen message="Loading workspace…" />
  }

  if (!isSuperAdmin) {
    if (isPendingApproval) {
      return <PendingApprovalScreen />
    }
    if (isSuspended) {
      return <OrgStatusScreen status="suspended" organizationName={organization?.name} />
    }
    if (isRejected) {
      return (
        <OrgStatusScreen
          status="rejected"
          organizationName={organization?.name}
          reason={organization?.rejectionReason}
        />
      )
    }
  }

  const { pathname } = useLocation()
  if (isSuperAdmin && !currentPropertyId && pathname !== '/admin') {
    return <Navigate to="/admin" replace />
  }

  return <Outlet />
}

function TenantShell() {
  return (
    <TenantProvider>
      <TenantStatusGate />
    </TenantProvider>
  )
}

function AppShell() {
  return (
    <RbacProvider>
      <GuestplaceProvider>
        <OperationsProvider>
          <AppLayout />
        </OperationsProvider>
      </GuestplaceProvider>
    </RbacProvider>
  )
}

function RootGate() {
  const { user, profile, loading, profileError } = useAuth()
  if (loading) return <LoadingScreen message="Loading…" />
  if (!user || !profile || profileError) {
    return <LandingPage />
  }
  return (
    <TenantProvider>
      <TenantStatusGate />
    </TenantProvider>
  )
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<LoadingScreen message="Loading…" />}>
          <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/invite/:token" element={<InviteAcceptancePage />} />
          <Route path="/folio/:token" element={<FolioPage />} />
          <Route path="/suggestions/:token" element={<SuggestionPage />} />
          <Route path="/stay/:identifier" element={<PublicStayPage />} />
          <Route path="/guest-service/:propertyId" element={<GuestServicePage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/" element={<RootGate />}>
            <Route element={<AppShell />}>
              <Route index element={<DashboardPage />} />
            </Route>
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route element={<TenantShell />}>
              <Route path="admin" element={<AdminGuard />} />
              <Route element={<AppShell />}>
                <Route index element={<DashboardPage />} />
                <Route path="rooms" element={<RoomsPage />} />
                <Route path="bookings" element={<BookingsPage />} />
                <Route path="guests" element={<GuestsPage />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="housekeeping" element={<HousekeepingPage />} />
                <Route path="services" element={<ServiceRequestsPage />} />
                <Route path="reports" element={<ReportsGuard />} />
                <Route path="access" element={<AccessGuard />} />
              </Route>
            </Route>
          </Route>
          <Route path="users" element={<Navigate to="/access" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
