import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { PendingApprovalScreen } from './components/auth/PendingApprovalScreen'
import { OrgStatusScreen } from './components/auth/OrgStatusScreen'
import { LoadingScreen } from './components/ui/LoadingScreen'
import { AppLayout } from './components/layout/AppLayout'
import { AuthProvider } from './context/AuthContext'
import { TenantProvider, useTenant } from './context/TenantContext'
import { RbacProvider, useRbac } from './context/RbacContext'
import { GuestplaceProvider } from './context/GuestplaceContext'
import { OperationsProvider } from './context/OperationsContext'
import { AccessPage } from './pages/AccessPage'
import { BookingsPage } from './pages/BookingsPage'
import { DashboardPage } from './pages/DashboardPage'
import { GuestsPage } from './pages/GuestsPage'
import { LoginPage } from './pages/LoginPage'
import { MessagesPage } from './pages/MessagesPage'
import { SettingsPage } from './pages/SettingsPage'
import { RoomsPage } from './pages/RoomsPage'
import { HousekeepingPage } from './pages/HousekeepingPage'
import { ReportsPage } from './pages/ReportsPage'
import { FolioPage } from './pages/FolioPage'
import { SuggestionPage } from './pages/SuggestionPage'
import { PublicStayPage } from './pages/PublicStayPage'
import { InviteAcceptancePage } from './pages/InviteAcceptancePage'
import { TermsPage } from './pages/TermsPage'
import { PrivacyPage } from './pages/PrivacyPage'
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
  const { organization, orgLoading, isSuperAdmin, isPendingApproval, isSuspended, isRejected } =
    useTenant()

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

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/invite/:token" element={<InviteAcceptancePage />} />
          <Route path="/folio/:token" element={<FolioPage />} />
          <Route path="/suggestions/:token" element={<SuggestionPage />} />
          <Route path="/stay/:identifier" element={<PublicStayPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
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
                <Route path="reports" element={<ReportsGuard />} />
                <Route path="access" element={<AccessGuard />} />
              </Route>
            </Route>
          </Route>
          <Route path="users" element={<Navigate to="/access" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
