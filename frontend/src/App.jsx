import { Routes, Route } from 'react-router-dom';
import Header from './components/layout/Header/Header.jsx';
import Footer from './components/layout/Footer/Footer.jsx';
import ChatWidget from './components/chat/ChatWidget.jsx';
import ProtectedRoute from './components/layout/ProtectedRoute.jsx';
import RoleRoute from './components/layout/RoleRoute.jsx';

import Home from './pages/Home/Home.jsx';
import Schedules from './pages/Schedules/Schedules.jsx';
import RoutesPage from './pages/Routes/Routes.jsx';
import Announcements from './pages/Announcements/Announcements.jsx';
import About from './pages/About/About.jsx';
import Contact from './pages/Contact/Contact.jsx';
import Services from './pages/Services/Services.jsx';
import Booking from './pages/Booking/Booking.jsx';
import Admin from './pages/Admin/Admin.jsx';
import AdminLogin from './pages/AdminLogin/AdminLogin.jsx';
import Auth from './pages/Auth/Auth.jsx';
import ForgotPassword from './pages/Auth/ForgotPassword.jsx';
import ResetPassword from './pages/Auth/ResetPassword.jsx';
import VerifyAccount from './pages/Auth/VerifyAccount.jsx';
import DriverRegister from './pages/Auth/DriverRegister.jsx';
import Dashboard from './pages/Dashboard/Dashboard.jsx';
import DriverDashboard from './pages/Dashboards/DriverDashboard.jsx';
import LostFoundOfficerDashboard from './pages/Dashboards/LostFoundOfficerDashboard.jsx';
import TicketOfficerDashboard from './pages/Dashboards/TicketOfficerDashboard.jsx';
import ComplaintOfficerDashboard from './pages/Dashboards/ComplaintOfficerDashboard.jsx';
import Complaints from './pages/Complaints/Complaints.jsx';
import LostFound from './pages/LostFound/LostFound.jsx';
import Notifications from './pages/Notifications/Notifications.jsx';
import WalkIn from './pages/WalkIn/WalkIn.jsx';
import './App.css';

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Routes>
          {/* PUBLIC ROUTES */}
          <Route path="/" element={<Home />} />
          <Route path="/schedules" element={<Schedules />} />
          <Route path="/routes" element={<RoutesPage />} />
          <Route path="/announcements" element={<Announcements />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/services" element={<Services />} />
          <Route path="/complaints" element={<Complaints />} />
          <Route path="/lost-found" element={<LostFound />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-account" element={<VerifyAccount />} />
          <Route path="/verify-account/:token" element={<VerifyAccount />} />
          <Route path="/driver-register/:token" element={<DriverRegister />} />
          <Route path="/admin-login" element={<AdminLogin />} />

          {/* AUTHENTICATION REQUIRED FOR BOOKING */}
          <Route element={<ProtectedRoute />}>
            <Route path="/booking" element={<Booking />} />
          </Route>

          {/* ROLE-BASED PROTECTED DASHBOARDS */}
          <Route element={<RoleRoute allowedRoles={['Passenger', 'Admin']} />}>
            <Route path="/dashboard" element={<Dashboard />} />
          </Route>
          <Route element={<RoleRoute allowedRoles={['Driver']} />}>
            <Route path="/driver-dashboard" element={<DriverDashboard />} />
          </Route>
          <Route element={<RoleRoute allowedRoles={['LostFoundOfficer']} />}>
            <Route path="/lost-found-dashboard" element={<LostFoundOfficerDashboard />} />
          </Route>
          <Route element={<RoleRoute allowedRoles={['TicketOfficer']} />}>
            <Route path="/ticket-officer-dashboard" element={<TicketOfficerDashboard />} />
          </Route>
          <Route element={<RoleRoute allowedRoles={['ComplaintOfficer']} />}>
            <Route path="/complaint-officer-dashboard" element={<ComplaintOfficerDashboard />} />
          </Route>
          <Route element={<RoleRoute allowedRoles={['TicketOfficer', 'Admin']} />}>
            <Route path="/walk-in" element={<WalkIn />} />
          </Route>
          <Route element={<RoleRoute allowedRoles={['Admin']} />}>
            <Route path="/admin" element={<Admin />} />
          </Route>
        </Routes>
      </main>
      <Footer />
      <ChatWidget />
    </>
  );
}
