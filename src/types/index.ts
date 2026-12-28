export interface DailyPrayers {
  date: string; fajr: string; sunrise: string;
  dhuhr: string; asr: string; maghrib: string; isha: string;
}
export interface EthnoEvent {
  id: string; date: string; day: number;
  month: string; monthCrh: string;
  title: string; titleCrh: string;
  description: string; descriptionCrh: string;
  type: 'holiday' | 'memorial' | 'custom';
}

export type RitualCategory = 'family' | 'wedding' | 'memorial' | 'holidays';

export interface RitualChecklistItem {
  id: string;
  textRu: string;
  textCrh: string;
}

export interface RitualDua {
  id: string;
  titleRu: string;
  titleCrh: string;
  arabic: string;
  translitRu: string;
  translitCrh: string;
  translationRu: string;
  translationCrh: string;
}

export interface Ritual {
  id: string;
  title: string;
  titleCrh: string;
  subtitle: string;
  subtitleCrh: string;
  icon: string;
  category: RitualCategory;
  durationRu: string;
  durationCrh: string;
  steps: RitualStep[];
  checklist: RitualChecklistItem[];
  duas: RitualDua[];
  masterCategories: string[];
  reviewedNoteRu: string;
  reviewedNoteCrh: string;
}

export interface RitualStep {
  title: string; titleCrh: string;
  description: string; descriptionCrh: string;
}

export interface User {
  id: string;
  name?: string;
  [key: string]: any;
}

export interface HelpRequest {
  id: string;
  title?: string;
  [key: string]: any;
}

export interface VillageMeeting {
  id: string;
  title?: string;
  [key: string]: any;
}

export interface Notification {
  id: string;
  message?: string;
  [key: string]: any;
}
