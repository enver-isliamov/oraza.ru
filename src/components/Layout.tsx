import { Outlet, useLocation } from 'react-router-dom'
import Header from './Header'
import OfflineBanner from './OfflineBanner'
import BottomNavigation from './BottomNavigation'

export default function Layout() {
  const location = useLocation()
  const isAdmin = location.pathname.startsWith('/admin')

  return (
    <div className="min-h-screen bg-gray-100/80">
      <div className={`${isAdmin ? 'max-w-5xl' : 'max-w-md md:max-w-2xl'} mx-auto min-h-screen bg-gray-50 flex flex-col shadow-xl md:border-x md:border-gray-200/70`}>
        <Header />
        <OfflineBanner />
        <main className="flex-1 overflow-y-auto pb-20">
          <Outlet />
        </main>
        <BottomNavigation />
      </div>
    </div>
  )
}
