import { useState, useEffect, lazy, Suspense } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { WifiOff } from 'lucide-react'
import { AuthProvider } from './contexts/AuthContext'
import { useAuth } from './hooks/useAuth'
import Layout from './components/Layout'
import Home from './pages/Home'
import YandexMetrika from './components/YandexMetrika'
import ErrorBoundary from './components/ErrorBoundary'
import { Toaster } from 'sonner'
import './index.css'

const PrayerTimes = lazy(() => import('./pages/PrayerTimes'))
const Ramadan = lazy(() => import('./pages/Ramadan'))
const EthnoCalendar = lazy(() => import('./pages/EthnoCalendar'))
const Rituals = lazy(() => import('./pages/Rituals'))
const RitualDetail = lazy(() => import('./pages/RitualDetail'))
const MicroYardym = lazy(() => import('./pages/MicroYardym'))
const YardymDetail = lazy(() => import('./pages/YardymDetail'))
const VillageMeetings = lazy(() => import('./pages/VillageMeetings'))
const MeetingDetail = lazy(() => import('./pages/MeetingDetail'))
const MeetingEdit = lazy(() => import('./pages/MeetingEdit'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Sections = lazy(() => import('./pages/Sections'))
const Profile = lazy(() => import('./pages/Profile'))
const PublicProfile = lazy(() => import('./pages/PublicProfile'))
const Login = lazy(() => import('./pages/Login'))
const AuthCallback = lazy(() => import('./pages/AuthCallback'))
const Support = lazy(() => import('./pages/Support'))
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'))
const TermsOfUse = lazy(() => import('./pages/TermsOfUse'))
const Admin = lazy(() => import('./pages/Admin'))
const NotFound = lazy(() => import('./pages/NotFound'))

function PageLoader() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

function ProtectedRoute({ children, requireStaff = false }: { children: React.ReactNode; requireStaff?: boolean }) {
  const { isAuthenticated, profile, loading } = useAuth()
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (requireStaff && profile?.role !== 'admin' && profile?.role !== 'moderator') return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  const [isOffline, setIsOffline] = useState(!navigator.onLine)

  useEffect(() => {
    const handleOnline = () => setIsOffline(false)
    const handleOffline = () => setIsOffline(true)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  return (
    <ErrorBoundary>
      <AuthProvider>
        <Toaster position="top-center" richColors />
        <Router>
        <YandexMetrika />
        {isOffline && (
          <div className="bg-rose-500 text-white px-4 py-2 flex items-center justify-center gap-2 text-sm font-medium sticky top-0 z-50">
            <WifiOff className="w-4 h-4" />
            Нет подключения к интернету
          </div>
        )}
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/login"         element={<Login />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/" element={<Layout />}>
              <Route index                    element={<Home />} />
              <Route path="prayer-times"      element={<PrayerTimes />} />
              <Route path="ramadan"           element={<Ramadan />} />
              <Route path="ethno-calendar"    element={<EthnoCalendar />} />
              <Route path="rituals"           element={<Rituals />} />
              <Route path="rituals/:id"       element={<RitualDetail />} />
              <Route path="micro-yardym"      element={<MicroYardym />} />
              <Route path="yardym/:id"        element={<YardymDetail />} />
              <Route path="micro-yardym/:id"  element={<YardymDetail />} />
              <Route path="village-meetings"  element={<VillageMeetings />} />
              <Route path="meetings/:id"      element={<MeetingDetail />} />
              <Route path="meetings/:id/edit" element={
                <ProtectedRoute><MeetingEdit /></ProtectedRoute>
              } />
              <Route path="notifications"     element={<Notifications />} />
              <Route path="sections"          element={<Sections />} />
              <Route path="support"           element={<Support />} />
              <Route path="privacy"           element={<PrivacyPolicy />} />
              <Route path="terms"             element={<TermsOfUse />} />
              <Route path="profile"           element={<Profile />} />
              <Route path="user/:id"          element={<PublicProfile />} />
              <Route path="admin"             element={
                <ProtectedRoute requireStaff><Admin /></ProtectedRoute>
              } />
              <Route path="*"                 element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
        </Router>
      </AuthProvider>
    </ErrorBoundary>
  )
}
