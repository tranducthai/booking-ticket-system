import { lazy, Suspense } from "react";
import { Route, Routes, Navigate } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
import { BareLayout } from "./components/layout/BareLayout";
import { Layout } from "./components/layout/Layout";
import { AREA, AREA_HOME } from "./lib/area";
import { PageSpinner } from "./components/ui/Spinner";
import { AdminCategoriesPage } from "./pages/admin/AdminCategoriesPage";
import { AdminPromotionsPage } from "./pages/admin/AdminPromotionsPage";
import { AdminArtistsPage } from "./pages/admin/AdminArtistsPage";
import { AdminEventsApprovalPage } from "./pages/admin/AdminEventsApprovalPage";
import { AdminLayout } from "./pages/admin/AdminLayout";
import { AdminReportsPage } from "./pages/admin/AdminReportsPage";
import { AdminUsersPage } from "./pages/admin/AdminUsersPage";
import { AdminUserDetailPage } from "./pages/admin/AdminUserDetailPage";
import { AdminArtistDetailPage } from "./pages/admin/AdminArtistDetailPage";
import { AdminEventsPage } from "./pages/admin/AdminEventsPage";
import { AdminRefundsPage } from "./pages/admin/AdminRefundsPage";
import { AcceptInvitePage } from "./pages/AcceptInvitePage";
import { ArtistDetailPage } from "./pages/ArtistDetailPage";
import { ArtistsPage } from "./pages/ArtistsPage";
import { OrganizersPage } from "./pages/OrganizersPage";
import { OrganizerDetailPage } from "./pages/OrganizerDetailPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { EventDetailPage } from "./pages/EventDetailPage";
import { EventsPage } from "./pages/EventsPage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OAuthCallbackPage } from "./pages/OAuthCallbackPage";
import { OrderDetailPage } from "./pages/OrderDetailPage";
import { OrganizerDashboardPage } from "./pages/organizer/OrganizerDashboardPage";
import { OrganizerEventDetailPage } from "./pages/organizer/OrganizerEventDetailPage";
import { EventWizardPage } from "./pages/organizer/EventWizardPage";
import { OrganizerEventsPage } from "./pages/organizer/OrganizerEventsPage";
import { OrganizerLayout } from "./pages/organizer/OrganizerLayout";
import { OrganizerEventActivityPage } from "./pages/organizer/OrganizerEventActivityPage";
import { ProfilePage } from "./pages/ProfilePage";
import { MembershipsPage } from "./pages/MembershipsPage";
import { OrganizerArtistsPage } from "./pages/organizer/OrganizerArtistsPage";
import { OrganizerArtistDetailPage } from "./pages/organizer/OrganizerArtistDetailPage";
import { CheckerHistoryPage } from "./pages/checker/CheckerHistoryPage";
import { CheckerLayout } from "./pages/checker/CheckerLayout";
import { RegisterPage } from "./pages/RegisterPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { RestoreAccountPage } from "./pages/RestoreAccountPage";
import { TicketsPage } from "./pages/TicketsPage";
import { ChangeEmailPage } from "./pages/ChangeEmailPage";
import { ContactPage, FaqPage } from "./pages/SupportPages";
import { CancelPolicyPage, PrivacyPage, TermsPage } from "./pages/LegalPages";

// Needs the jsqr package (camera QR decoding): loaded only when the gate screen opens.
const CheckerScanPage = lazy(() => import("./pages/checker/CheckerScanPage"));

export default function App() {
  return (
    <Routes>
      {AREA === "customer" && (
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="events/:id" element={<EventDetailPage />} />
        <Route path="artists" element={<ArtistsPage />} />
        <Route path="artists/:id" element={<ArtistDetailPage />} />
        <Route path="organizers" element={<OrganizersPage />} />
        <Route path="organizers/:id" element={<OrganizerDetailPage />} />
        <Route path="change-email" element={<ChangeEmailPage />} />
        <Route path="faq" element={<FaqPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="terms" element={<TermsPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="cancel-policy" element={<CancelPolicyPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="register/verify" element={<VerifyEmailPage />} />
        {/* links from the short-lived email-first sign-up: told to register again */}
        <Route path="register/complete" element={<VerifyEmailPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route path="restore-account" element={<RestoreAccountPage />} />
        <Route path="accept-invite" element={<AcceptInvitePage />} />
        <Route path="oauth/callback" element={<OAuthCallbackPage />} />

        <Route path="checkout/:orderId" element={<RequireAuth><CheckoutPage /></RequireAuth>} />
        <Route path="orders" element={<Navigate to="/my-tickets" replace />} />
        <Route path="orders/:id" element={<RequireAuth><OrderDetailPage /></RequireAuth>} />
        <Route path="my-tickets" element={<RequireAuth><TicketsPage /></RequireAuth>} />
        <Route path="favorites" element={<RequireAuth><FavoritesPage /></RequireAuth>} />
        <Route path="profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
        <Route path="memberships" element={<RequireAuth><MembershipsPage /></RequireAuth>} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
      )}

      {/* The other sites (organizer / admin / gate staff) only have their own console plus sign-in pages. */}
      {AREA !== "customer" && (
        <>
          <Route element={<BareLayout />}>
            <Route path="login" element={<LoginPage />} />
            <Route path="forgot-password" element={<ForgotPasswordPage />} />
            <Route path="reset-password" element={<ResetPasswordPage />} />
            {AREA === "organization" && <Route path="register" element={<RegisterPage />} />}
            {AREA === "organization" && <Route path="register/verify" element={<VerifyEmailPage />} />}
            {AREA === "organization" && <Route path="register/complete" element={<VerifyEmailPage />} />}
            {AREA === "organization" && <Route path="accept-invite" element={<AcceptInvitePage />} />}
          </Route>
          <Route index element={<Navigate to={AREA_HOME[AREA]} replace />} />
        </>
      )}

      {/* Organizer channel — own back-office shell (ConsoleShell), like the admin console. */}
      {AREA === "organization" && (
      <Route
        path="organization"
        element={
          <RequireAuth roles={["ORGANIZER"]}>
            <OrganizerLayout />
          </RequireAuth>
        }
      >
        <Route index element={<OrganizerDashboardPage />} />
        <Route path="events" element={<OrganizerEventsPage />} />
        <Route path="events/new" element={<EventWizardPage />} />
        <Route path="events/:id/setup" element={<EventWizardPage />} />
        <Route path="events/:id" element={<OrganizerEventDetailPage />} />
        <Route path="events/:id/activity" element={<OrganizerEventActivityPage />} />
        <Route path="artists" element={<OrganizerArtistsPage />} />
        <Route path="artists/:id" element={<OrganizerArtistDetailPage />} />
        <Route path="profile" element={<ProfilePage embedded />} />
      </Route>
      )}

      {/* Gate staff — own shell, camera scanning + their scan history. */}
      {AREA === "checker" && (
      <Route
        path="checker"
        element={
          <RequireAuth roles={["CHECKER"]}>
            <CheckerLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Suspense fallback={<PageSpinner />}><CheckerScanPage /></Suspense>} />
        <Route path="history" element={<CheckerHistoryPage />} />
      </Route>
      )}

      {/* The admin console has its own shell (AdminLayout) — no storefront header, category bar or footer. */}
      {AREA === "admin" && (
      <Route
        path="admin"
        element={
          <RequireAuth roles={["ADMIN"]}>
            <AdminLayout />
          </RequireAuth>
        }
      >
        <Route index element={<AdminReportsPage />} />
        <Route path="events" element={<AdminEventsPage />} />
        <Route path="events/new" element={<EventWizardPage asAdmin />} />
        <Route path="events/:id/setup" element={<EventWizardPage asAdmin />} />
        <Route path="events/:id" element={<OrganizerEventDetailPage asAdmin />} />
        <Route path="approvals" element={<AdminEventsApprovalPage />} />
        <Route path="refunds" element={<AdminRefundsPage />} />
        <Route path="partners" element={<Navigate to="/admin/users" replace />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="users/:id" element={<AdminUserDetailPage />} />
        <Route path="categories" element={<AdminCategoriesPage />} />
        <Route path="promotions" element={<AdminPromotionsPage />} />
        <Route path="artists" element={<AdminArtistsPage />} />
        <Route path="artists/:id" element={<AdminArtistDetailPage />} />
        <Route path="reports" element={<Navigate to="/admin" replace />} />
      </Route>
      )}

      {/* Anything else on a back-office site goes back to its console. */}
      {AREA !== "customer" && <Route path="*" element={<Navigate to={AREA_HOME[AREA]} replace />} />}
    </Routes>
  );
}
