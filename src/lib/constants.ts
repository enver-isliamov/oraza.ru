import { Shield, Heart, Star, Activity, Award, BadgeCheck } from 'lucide-react';

export const ICON_MAP: Record<string, any> = {
  Shield,
  Heart,
  Star,
  Activity,
  Award,
  BadgeCheck,
};

export const BADGE_COLORS: Record<string, string> = {
  trusted: 'text-emerald-500 bg-emerald-50 border-emerald-200',
  helper: 'text-rose-500 bg-rose-50 border-rose-200',
  activist: 'text-amber-500 bg-amber-50 border-amber-200',
  veteran: 'text-purple-500 bg-purple-50 border-purple-200',
  helper_1: 'text-rose-500 bg-rose-50 border-rose-200',
  helper_5: 'text-emerald-500 bg-emerald-50 border-emerald-200',
  organizer: 'text-amber-500 bg-amber-50 border-amber-200',
  active: 'text-blue-500 bg-blue-50 border-blue-200',
  patron: 'text-amber-700 bg-amber-50 border-amber-200',
  verified_organizer: 'text-sky-700 bg-sky-50 border-sky-200',
};
