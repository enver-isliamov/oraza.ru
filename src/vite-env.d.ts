/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_SUPPORT_URL?: string
  readonly VITE_VAPID_PUBLIC_KEY?: string
  readonly VITE_TELEGRAM_CHANNEL_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
