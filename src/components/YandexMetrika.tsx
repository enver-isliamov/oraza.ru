import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { trackPageHit } from '../lib/analytics'

export default function YandexMetrika() {
  const location = useLocation()

  useEffect(() => {
    trackPageHit(window.location.href)
  }, [location])

  return null
}
