import {
  BookOpen,
  Heart,
  Users,
  Baby,
  Gift,
  Flame,
  Moon,
  Sunset,
  Home as HomeIcon,
  Sun,
  Wheat,
  Sparkles,
} from 'lucide-react';

export const RITUAL_ICON_OPTIONS = [
  { value: 'ring', label: 'Кольцо / Никях' },
  { value: 'users', label: 'Община / Дженазе' },
  { value: 'heart', label: 'Сердце / Суннат' },
  { value: 'baby', label: 'Колыбель / Бешик той' },
  { value: 'gift', label: 'Подарок / Акика' },
  { value: 'flame', label: 'Память / Дуа' },
  { value: 'moon', label: 'Полумесяц / Курбан' },
  { value: 'sunset', label: 'Закат / Ифтар' },
  { value: 'book', label: 'Книга / Мевлид' },
  { value: 'home', label: 'Дом / Эв дуасы' },
  { value: 'sun', label: 'Солнце / Хыдырлез' },
  { value: 'wheat', label: 'Урожай / Дервиза' },
] as const;

export type RitualIconName = (typeof RITUAL_ICON_OPTIONS)[number]['value'];

export function RitualIcon({
  iconName,
  className = 'w-6 h-6',
}: {
  iconName?: string | null;
  className?: string;
}) {
  switch (iconName) {
    case 'ring':
      return <Sparkles className={`${className} text-rose-500`} />;
    case 'users':
      return <Users className={`${className} text-slate-600`} />;
    case 'heart':
      return <Heart className={`${className} text-emerald-600`} />;
    case 'baby':
      return <Baby className={`${className} text-sky-600`} />;
    case 'gift':
      return <Gift className={`${className} text-amber-600`} />;
    case 'flame':
      return <Flame className={`${className} text-amber-700`} />;
    case 'moon':
      return <Moon className={`${className} text-indigo-600`} />;
    case 'sunset':
      return <Sunset className={`${className} text-orange-500`} />;
    case 'book':
      return <BookOpen className={`${className} text-emerald-700`} />;
    case 'home':
      return <HomeIcon className={`${className} text-teal-600`} />;
    case 'sun':
      return <Sun className={`${className} text-amber-500`} />;
    case 'wheat':
      return <Wheat className={`${className} text-amber-700`} />;
    default:
      if (iconName && iconName.trim().length > 0 && iconName.trim().length <= 4 && !/^[a-z0-9_-]+$/i.test(iconName.trim())) {
        return <span className="text-xl leading-none">{iconName.trim()}</span>;
      }
      return <BookOpen className={`${className} text-emerald-600`} />;
  }
}
