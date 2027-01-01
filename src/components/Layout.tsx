import { Outlet, useLocation } from 'react-router-dom'
import Header from './Header'
import OfflineBanner from './OfflineBanner'
import SectionTabs from './SectionTabs'
import BottomNavigation from './BottomNavigation'

const SECTION_TAB_PATHS = new Set([
  '/',
  '/village-meetings',
  '/micro-yardym',
  '/rituals',
  '/ethno-calendar',
])

export default function Layout() {
  const location = useLocation()
  const isAdmin = location.pathname.startsWith('/admin')
  const showSectionTabs = SECTION_TAB_PATHS.has(location.pathname)

  return (
    <div className="min-h-screen bg-gray-100/80 print:bg-white">
      <div className={`${isAdmin ? 'max-w-5xl' : 'max-w-md md:max-w-2xl'} mx-auto min-h-screen bg-gray-50 flex flex-col shadow-xl md:border-x md:border-gray-200/70 print:max-w-none print:shadow-none print:border-0 print:bg-white`}>
        <div className="sticky top-0 z-50 shadow-sm print:static print:shadow-none">
          <Header />
          <OfflineBanner />
          {showSectionTabs && <SectionTabs />}
        </div>
        <main className="flex-1 pb-20 print:pb-0">
          <Outlet />
        </main>
        <BottomNavigation />
      </div>
    </div>
  )
}
