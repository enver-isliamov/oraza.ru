import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import {
  format, startOfMonth, endOfMonth, eachDayOfInterval,
  isSameMonth, isSameDay, addMonths, subMonths, getDay,
} from 'date-fns';
import { getDateFnsLocale } from '../lib/dateLocales';
import { isCrhLanguage, pickLocalizedText } from '../lib/crhTranslit';
import { useEthnoEvents } from '../hooks/useEthnoEvents';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { STATIC_SEO_ROUTES } from '../lib/seo';
import { EthnoEventRow } from '../lib/supabase';
import SectionTabs from '../components/SectionTabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Button } from '../components/ui/button';

function parseDateOnly(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
  }
  return new Date(dateStr);
}

function EthnoCalendar() {
  const { t, i18n } = useTranslation();
  const seo = STATIC_SEO_ROUTES['/ethno-calendar'];
  useSeoMeta({ title: seo.title, description: seo.description, canonicalPath: seo.path, ogImage: seo.ogImage });
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedEvents, setSelectedEvents] = useState<EthnoEventRow[]>([]);
  const { events, loading, upcoming } = useEthnoEvents();

  const currentLocale = getDateFnsLocale(i18n.language);
  const isCrh = isCrhLanguage(i18n.language);

  const monthStart = startOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: endOfMonth(monthStart) });

  const startDay = getDay(monthStart);
  const emptyBefore = startDay === 0 ? 6 : startDay - 1;

  const getEventsForDay = (day: Date) => {
    const ds = format(day, 'yyyy-MM-dd');
    return events.filter(e => e.event_date === ds);
  };

  const weekDays = [
    t('calendar.mon'), t('calendar.tue'), t('calendar.wed'),
    t('calendar.thu'), t('calendar.fri'), t('calendar.sat'), t('calendar.sun')
  ];

  const firstSelectedEvent = selectedEvents[0] ?? null;

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <SectionTabs />

      <div className="bg-white px-4 py-3 border-b border-gray-200 mt-4">
        <div className="flex items-center justify-between">
          <button onClick={() => setCurrentMonth(m => subMonths(m, 1))} className="p-2 hover:bg-gray-100 rounded-lg touch-feedback">
            <ChevronLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-emerald-600" />
            <span className="font-semibold text-gray-800 capitalize">
              {format(currentMonth, 'MMMM yyyy', { locale: currentLocale })}
            </span>
          </div>
          <button onClick={() => setCurrentMonth(m => addMonths(m, 1))} className="p-2 hover:bg-gray-100 rounded-lg touch-feedback">
            <ChevronRight className="w-5 h-5 text-gray-600" />
          </button>
        </div>
      </div>

      <div className="p-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="grid grid-cols-7 bg-gray-50 border-b border-gray-100">
            {weekDays.map(d => (
              <div key={d} className="py-2 text-center text-xs font-medium text-gray-500">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: emptyBefore }).map((_, i) => (
              <div key={`e${i}`} className="aspect-square border-b border-r border-gray-100" />
            ))}
            {days.map(day => {
              const dayEvents = getEventsForDay(day);
              const hasEvent = dayEvents.length > 0;
              const isToday = isSameDay(day, new Date());
              const isCurrentMonth = isSameMonth(day, currentMonth);

              return (
                <div
                  key={day.toISOString()}
                  onClick={() => hasEvent && setSelectedEvents(dayEvents)}
                  className={`aspect-square border-b border-r border-gray-100 p-1 relative ${
                    hasEvent ? 'cursor-pointer hover:bg-emerald-50' : ''
                  } ${!isCurrentMonth ? 'bg-gray-50' : ''}`}
                >
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm ${
                    isToday ? 'bg-emerald-500 text-white' : !isCurrentMonth ? 'text-gray-400' : 'text-gray-700'
                  }`}>
                    {format(day, 'd')}
                  </div>
                  {hasEvent && (
                    <div className="absolute bottom-1 left-1 right-1 flex justify-center gap-0.5">
                      {dayEvents.map((e, i) => (
                        <div key={i} className={`w-1.5 h-1.5 rounded-full ${
                          e.type === 'holiday' ? 'bg-emerald-500' :
                          e.type === 'memorial' ? 'bg-rose-500' : 'bg-amber-500'
                        }`} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 mt-4 text-xs">
          <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-emerald-500" /><span className="text-gray-600">{t('calendar.holiday')}</span></div>
          <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-rose-500" /><span className="text-gray-600">{t('calendar.memorial')}</span></div>
          <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-amber-500" /><span className="text-gray-600">{t('calendar.other')}</span></div>
        </div>
      </div>

      <div className="px-4 pb-20">
        <h2 className="text-lg font-bold text-gray-800 mb-3">{t('calendar.upcoming')}</h2>
        {loading ? (
          <div className="space-y-3">{[...Array(3)].map((_, i) => <div key={i} className="h-20 bg-white rounded-xl animate-pulse border border-gray-100" />)}</div>
        ) : upcoming(5).length === 0 ? (
          <div className="bg-white border border-dashed border-gray-200 rounded-xl p-12 text-center">
            <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <CalendarIcon className="w-8 h-8 text-gray-300" />
            </div>
            <p className="text-gray-800 font-semibold text-lg">{t('calendar.no_upcoming')}</p>
            <p className="text-gray-500 mt-2 max-w-[240px] mx-auto">
              {t('calendar.no_upcoming_desc')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {upcoming(5).map(event => {
              const d = parseDateOnly(event.event_date);
              return (
                <div
                  key={event.id}
                  onClick={() => setSelectedEvents([event])}
                  className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 cursor-pointer touch-feedback"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 text-center bg-emerald-50 rounded-lg p-2 min-w-[60px]">
                      <div className="text-2xl font-bold text-emerald-600">{d.getDate()}</div>
                      <div className="text-xs text-emerald-600 font-medium uppercase">
                        {format(d, 'MMM', { locale: currentLocale })}
                      </div>
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-800">{pickLocalizedText(event.title, event.title_crh, i18n.language)}</h3>
                      <p className="text-sm text-gray-500 mt-1 line-clamp-2">{pickLocalizedText(event.description || '', event.description_crh, i18n.language)}</p>
                      <span className={`inline-block mt-2 text-xs px-2 py-0.5 rounded ${
                        event.type === 'holiday' ? 'bg-emerald-100 text-emerald-700' :
                        event.type === 'memorial' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {event.type === 'holiday' ? t('calendar.holiday') : event.type === 'memorial' ? t('calendar.memorial') : t('calendar.other')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={selectedEvents.length > 0} onOpenChange={(open) => !open && setSelectedEvents([])}>
        <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
          {firstSelectedEvent && (() => {
            const firstDate = parseDateOnly(firstSelectedEvent.event_date);
            return (
              <>
                <DialogHeader className="pr-8">
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 text-center bg-emerald-50 rounded-xl p-3">
                      <div className="text-3xl font-bold text-emerald-600">{firstDate.getDate()}</div>
                      <div className="text-sm text-emerald-600 font-medium uppercase">
                        {format(firstDate, 'MMM', { locale: currentLocale })}
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <DialogTitle className="text-xl font-bold text-gray-800 leading-snug">
                        {pickLocalizedText(firstSelectedEvent.title, firstSelectedEvent.title_crh, i18n.language)}
                      </DialogTitle>
                      {isCrh && firstSelectedEvent.title_crh ? (
                        <p className="text-sm text-gray-500 mt-1">{firstSelectedEvent.title}</p>
                      ) : (
                        firstSelectedEvent.title_crh && <p className="text-sm text-gray-500 mt-1">{pickLocalizedText(firstSelectedEvent.title, firstSelectedEvent.title_crh, 'crh-Latn')}</p>
                      )}
                    </div>
                  </div>
                </DialogHeader>
                <div className="space-y-4">
                  {selectedEvents.map((ev, idx) => {
                    const evDate = parseDateOnly(ev.event_date);
                    return (
                      <div key={ev.id} className={idx > 0 ? 'pt-4 border-t border-gray-100 space-y-3' : 'space-y-3'}>
                        {idx > 0 && (
                          <div>
                            <h3 className="text-lg font-bold text-gray-800 leading-snug">
                              {pickLocalizedText(ev.title, ev.title_crh, i18n.language)}
                            </h3>
                            {isCrh && ev.title_crh ? (
                              <p className="text-sm text-gray-500 mt-0.5">{ev.title}</p>
                            ) : (
                              ev.title_crh && <p className="text-sm text-gray-500 mt-0.5">{pickLocalizedText(ev.title, ev.title_crh, 'crh-Latn')}</p>
                            )}
                          </div>
                        )}
                        {pickLocalizedText(ev.description || '', ev.description_crh, i18n.language) && (
                          <div>
                            <h3 className="font-semibold text-gray-700 mb-1">{t('calendar.description')}</h3>
                            <p className="text-gray-600">{pickLocalizedText(ev.description || '', ev.description_crh, i18n.language)}</p>
                          </div>
                        )}
                        {!isCrh && ev.description_crh && (
                          <div>
                            <h3 className="font-semibold text-gray-700 mb-1">{t('calendar.crh_desc')}</h3>
                            <p className="text-gray-600 italic">{pickLocalizedText(ev.description || '', ev.description_crh, 'crh-Latn')}</p>
                          </div>
                        )}
                        {isCrh && ev.description && (
                          <div>
                            <h3 className="font-semibold text-gray-700 mb-1">{pickLocalizedText('По-русски', 'Rusça', i18n.language)}</h3>
                            <p className="text-gray-600 italic">{ev.description}</p>
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <Info className="w-4 h-4 text-emerald-600" />
                          <span className="text-sm text-gray-500">
                            {format(evDate, 'd MMMM yyyy', { locale: currentLocale })}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <Button onClick={() => setSelectedEvents([])} className="w-full bg-emerald-500 hover:bg-emerald-600 text-white">
                  {t('common.close')}
                </Button>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default EthnoCalendar;
