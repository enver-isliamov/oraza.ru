import { createClient } from '@supabase/supabase-js'
import type { AppLanguage } from './crhTranslit'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export const supabase = createClient(
  SUPABASE_URL || 'https://placeholder.supabase.co',
  SUPABASE_ANON_KEY || 'placeholder',
  { 
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
    realtime: {
      params: {
        eventsPerSecond: 10
      }
    }
  }
)

export type ProfileBadge = {
  id: string
  name?: string
  icon?: string
  desc?: string
  description?: string
  count?: number
}

export type Profile = {
  id: string; name: string; username?: string | null; avatar_url?: string | null
  role: 'user' | 'moderator' | 'admin'; provider?: string
  language?: AppLanguage | 'crh'; phone?: string | null
  bio?: string | null; village?: string | null; village_id?: string | null
  created_at: string; last_login?: string
  trust_score?: number; badges?: ProfileBadge[] | null
}

export type PrayerTimeRow = {
  id: number; date: string; fajr: string; sunrise: string
  dhuhr: string; asr: string; maghrib: string; isha: string
}

export type EthnoEventRow = {
  id: string; event_date: string; title: string; title_crh?: string
  description?: string; description_crh?: string
  type: 'holiday' | 'memorial' | 'custom'; is_recurring: boolean
}

export type RitualRow = {
  id: string; title: string; title_crh?: string
  subtitle?: string; subtitle_crh?: string
  icon?: string; sort_order?: number
}

export type RitualStepRow = {
  id: number; ritual_id: string; step_order: number
  title: string; title_crh?: string
  description?: string; description_crh?: string
}

export type HelpRequestCommentRow = {
  id: string; request_id: string; author_id: string
  parent_id?: string | null; content: string; created_at: string
  author?: { name: string; avatar_url: string | null; role: string; username?: string | null }
}

export type HelpRequestRow = {
  id: string; author_id?: string
  type: 'blood' | 'money' | 'other'
  urgency: 'urgent' | 'normal'; title: string
  location: string; description: string
  contact_phone?: string
  cloudtips_url?: string | null
  village_id?: string | null
  fund_verified?: boolean
  fund_verified_by?: string | null
  fund_verified_at?: string | null
  fund_verification_note?: string | null
  photo_reports_count?: number
  organizer_verified?: boolean
  status: 'active' | 'completed' | 'cancelled' | 'pending' | 'rejected'
  created_at: string; updated_at: string
  responses_count?: number
}

export type ReportRow = {
  id: string; reporter_id: string
  target_type: 'help_request' | 'comment' | 'profile' | 'village_data' | 'prayer_time'
  target_id: string; reason: string; description?: string
  status: 'pending' | 'reviewed' | 'dismissed'
  created_at: string
}

export type AuditLogRow = {
  id: string; admin_id: string; action: string
  target_type: string; target_id: string; details?: any
  created_at: string
  admin?: { name: string; email?: string }
}

export type MeetingCommentRow = {
  id: string; meeting_id: string; author_id: string
  parent_id?: string | null; content: string; created_at: string
  author?: { name: string; avatar_url: string | null; role: string; username?: string | null }
}

export type MeetingRow = {
  id: string; author_id?: string
  village: string; village_crh?: string; village_id?: string | null
  organizer: string; organizer_phone?: string | null
  organizer_email?: string | null; location?: string | null
  meeting_date: string; meeting_time?: string | null
  description?: string | null; fund_purpose?: string | null
  fund_goal?: number | null; fund_current?: number | null
  fund_progress?: number | null
  fund_cloudtips_url?: string | null
  fund_instructions?: string | null
  fund_verified?: boolean
  fund_verified_by?: string | null
  fund_verified_at?: string | null
  fund_verification_note?: string | null
  photo_reports_count?: number
  organizer_verified?: boolean
  cover_image_url?: string | null; is_public?: boolean
  status: 'upcoming' | 'completed' | 'cancelled'
  created_at: string
  attendees_count?: number; subscribers_count?: number
}

export type FundPhotoReportRow = {
  id: string
  target_type: 'meeting' | 'help_request'
  target_id: string
  author_id: string
  storage_path: string
  image_url: string
  caption: string
  amount_rub: number | null
  created_at: string
}

export type MasterCategory =
  | 'catering'
  | 'venue'
  | 'photo_video'
  | 'clothing'
  | 'decor'
  | 'ritual_services'
  | 'halal_market'
  | 'education'
  | 'umrah'
  | 'crafts'

export type CommunityMasterRow = {
  id: string
  author_id: string | null
  title: string
  category: MasterCategory
  city: string
  village_id: string | null
  description: string
  price_hint: string | null
  contact_phone: string | null
  telegram_handle: string | null
  website_url: string | null
  ritual_tags: string[]
  halal_verified: boolean
  is_verified: boolean
  is_featured: boolean
  is_founder?: boolean
  status: 'pending' | 'approved' | 'rejected'
  verification_note: string | null
  verified_by: string | null
  verified_at: string | null
  created_at: string
  updated_at: string
  rating_avg?: number
  reviews_count?: number
  photos_count?: number
}

export type MasterPortfolioPhotoRow = {
  id: string
  master_id: string
  author_id: string
  storage_path: string
  image_url: string
  caption: string
  sort_order: number
  created_at: string
}

export type MasterReviewRow = {
  id: string
  master_id: string
  author_id: string
  rating: number
  comment: string
  status: 'pending' | 'approved' | 'rejected'
  moderator_note: string | null
  moderated_by: string | null
  moderated_at: string | null
  created_at: string
  updated_at: string
  author?: { name: string; avatar_url: string | null } | null
  master?: { id: string; title: string; city: string } | null
}

export type PrayerReminderSettingsRow = {
  user_id: string
  city_id: string
  suhur_enabled: boolean
  iftar_enabled: boolean
  prayers_enabled: boolean
  lead_minutes: number
  only_during_ramadan: boolean
  language: AppLanguage
  updated_at?: string
}

