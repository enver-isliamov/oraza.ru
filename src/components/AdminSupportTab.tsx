import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { mutate } from 'swr'
import { Plus, Save, Edit, Trash2, ExternalLink, FileText, Eye, EyeOff } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { isValidOptionalProofUrl, isValidOptionalSupportUrl, normalizeProofUrl, normalizeSupportUrl } from '../lib/urlValidation'
import {
  useSupportConfig,
  useSupportReports,
  useActivePatronsCount,
  SUPPORT_REPORTS_PUBLIC_SWR_KEY,
  SupportConfig,
  SupportBudgetItem,
  SupportReport,
  SupportReportBreakdownItem,
} from '../hooks/useSupportConfig'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from './ui/dialog'
import { Button } from './ui/button'

type Props = {
  userId?: string | null
  logAudit: (action: string, targetType: string, targetId: string) => Promise<void>
}

type ReportDraft = {
  id?: string
  period_code: string
  title: string
  title_crh: string
  summary: string
  summary_crh: string
  collected_rub: string
  spent_rub: string
  proof_url: string
  is_published: boolean
  breakdown: SupportReportBreakdownItem[]
}

const EMPTY_REPORT_DRAFT: ReportDraft = {
  period_code: '',
  title: '',
  title_crh: '',
  summary: '',
  summary_crh: '',
  collected_rub: '0',
  spent_rub: '0',
  proof_url: '',
  is_published: false,
  breakdown: [],
}

const PERIOD_RE = /^[0-9]{4}-Q[1-4]$/

export default function AdminSupportTab({ userId, logAudit }: Props) {
  const { t } = useTranslation()
  const { config, saveSupportConfig } = useSupportConfig()
  const { reports, loading: reportsLoading, revalidate: revalidateReports } = useSupportReports(true)
  const { count: dbPatronsCount } = useActivePatronsCount()

  const [form, setForm] = useState<SupportConfig>(config)
  const [configDirty, setConfigDirty] = useState(false)
  const [savingConfig, setSavingConfig] = useState(false)
  const [reportDraft, setReportDraft] = useState<ReportDraft | null>(null)
  const [savingReport, setSavingReport] = useState(false)
  const [deletingReportId, setDeletingReportId] = useState<string | null>(null)

  useEffect(() => {
    if (!configDirty) {
      setForm(config)
    }
  }, [config, configDirty])

  const updateForm = (updater: (prev: SupportConfig) => SupportConfig) => {
    setConfigDirty(true)
    setForm(updater)
  }

  const budgetSum = form.budgetItems.reduce((sum, item) => sum + (Number.isFinite(item.amountRub) ? item.amountRub : 0), 0)

  const handleBudgetItemChange = (index: number, patch: Partial<SupportBudgetItem>) => {
    updateForm((prev) => ({
      ...prev,
      budgetItems: prev.budgetItems.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }))
  }

  const handleAddBudgetItem = () => {
    updateForm((prev) => ({
      ...prev,
      budgetItems: [
        ...prev.budgetItems,
        { id: `item_${Date.now()}`, title: '', title_crh: '', amountRub: 0 },
      ],
    }))
  }

  const handleRemoveBudgetItem = (index: number) => {
    updateForm((prev) => ({
      ...prev,
      budgetItems: prev.budgetItems.filter((_, idx) => idx !== index),
    }))
  }

  const handleSaveConfig = async () => {
    if (savingConfig) return
    if (!Number.isFinite(form.monthlyGoalRub) || form.monthlyGoalRub <= 0) {
      toast.error('Ежемесячная цель должна быть больше 0')
      return
    }
    if (!isValidOptionalSupportUrl(form.oneTimeUrl) || !form.oneTimeUrl.trim()) {
      toast.error('Укажите корректную https-ссылку разовой поддержки (из разрешённых платёжных сервисов)')
      return
    }
    if (!isValidOptionalSupportUrl(form.recurringUrl)) {
      toast.error('Некорректная ссылка для регулярной подписки (проверьте домен и https://)')
      return
    }
    if (!isValidOptionalSupportUrl(form.diasporaUrl)) {
      toast.error('Некорректная ссылка канала для диаспоры (проверьте домен и https://)')
      return
    }
    const cleanedItems = form.budgetItems.filter((item) => item.title.trim().length > 0 && item.amountRub >= 0)
    if (cleanedItems.length === 0) {
      toast.error('Добавьте хотя бы одну статью расходов')
      return
    }

    setSavingConfig(true)
    try {
      const { error } = await saveSupportConfig(
        {
          ...form,
          oneTimeUrl: normalizeSupportUrl(form.oneTimeUrl) ?? form.oneTimeUrl.trim(),
          recurringUrl: normalizeSupportUrl(form.recurringUrl) ?? '',
          diasporaUrl: normalizeSupportUrl(form.diasporaUrl) ?? '',
          budgetItems: cleanedItems,
        },
        userId
      )

      if (error) {
        toast.error('Не удалось сохранить настройки поддержки')
        return
      }
      setConfigDirty(false)
      await logAudit('update', 'app_settings', 'support_config')
      toast.success(t('admin.support_saved'))
    } catch {
      toast.error('Не удалось сохранить настройки поддержки')
    } finally {
      setSavingConfig(false)
    }
  }

  const openEditReport = (report: SupportReport) => {
    setReportDraft({
      id: report.id,
      period_code: report.period_code,
      title: report.title,
      title_crh: report.title_crh ?? '',
      summary: report.summary,
      summary_crh: report.summary_crh ?? '',
      collected_rub: String(report.collected_rub),
      spent_rub: String(report.spent_rub),
      proof_url: report.proof_url ?? '',
      is_published: report.is_published,
      breakdown: report.breakdown.map((b) => ({ ...b })),
    })
  }

  const handleSaveReport = async () => {
    if (!reportDraft || savingReport) return
    const period = reportDraft.period_code.trim().toUpperCase()
    if (!PERIOD_RE.test(period)) {
      toast.error('Период должен быть в формате YYYY-Q1..Q4 (например, 2026-Q4)')
      return
    }
    if (!reportDraft.title.trim()) {
      toast.error('Укажите заголовок отчёта')
      return
    }
    const collected = Number(reportDraft.collected_rub)
    const spent = Number(reportDraft.spent_rub)
    if (!Number.isFinite(collected) || collected < 0 || !Number.isFinite(spent) || spent < 0) {
      toast.error('Суммы поступлений и расходов должны быть неотрицательными числами')
      return
    }
    if (!isValidOptionalProofUrl(reportDraft.proof_url)) {
      toast.error('Ссылка на подтверждение должна начинаться с https:// и не содержать пробелов')
      return
    }

    const breakdown = reportDraft.breakdown
      .filter((entry) => entry.label.trim().length > 0 && Number.isFinite(entry.amountRub) && entry.amountRub >= 0)
      .map((entry) => ({
        label: entry.label.trim(),
        ...(entry.label_crh?.trim() ? { label_crh: entry.label_crh.trim() } : {}),
        amountRub: Math.round(entry.amountRub),
      }))

    const payload = {
      period_code: period,
      title: reportDraft.title.trim(),
      title_crh: reportDraft.title_crh.trim() || null,
      summary: reportDraft.summary.trim(),
      summary_crh: reportDraft.summary_crh.trim() || null,
      collected_rub: Math.round(collected),
      spent_rub: Math.round(spent),
      breakdown,
      proof_url: normalizeProofUrl(reportDraft.proof_url),
      is_published: reportDraft.is_published,
      published_at: reportDraft.is_published ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    }

    setSavingReport(true)
    try {
      if (reportDraft.id) {
        const { error } = await supabase.from('support_reports').update(payload).eq('id', reportDraft.id)
        if (error) throw error
        await logAudit('update', 'support_reports', reportDraft.id)
      } else {
        const { data, error } = await supabase
          .from('support_reports')
          .insert({ ...payload, created_by: userId ?? null })
          .select('id')
          .single()
        if (error) throw error
        if (data?.id) await logAudit('create', 'support_reports', String(data.id))
      }
      await revalidateReports()
      await mutate(SUPPORT_REPORTS_PUBLIC_SWR_KEY)
      setReportDraft(null)
      toast.success(t('admin.support_report_saved'))
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code === '23505') {
        toast.error('Отчёт за этот квартал уже существует')
      } else {
        toast.error('Не удалось сохранить отчёт')
      }
    } finally {
      setSavingReport(false)
    }
  }

  const handleDeleteReport = async (report: SupportReport) => {
    if (deletingReportId) return
    if (!window.confirm(`Удалить отчёт «${report.period_code} — ${report.title}»?`)) return
    setDeletingReportId(report.id)
    try {
      const { error } = await supabase.from('support_reports').delete().eq('id', report.id)
      if (error) throw error
      await logAudit('delete', 'support_reports', report.id)
      await revalidateReports()
      await mutate(SUPPORT_REPORTS_PUBLIC_SWR_KEY)
      toast.success(t('admin.success_delete'))
    } catch {
      toast.error(t('admin.error_delete'))
    } finally {
      setDeletingReportId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Support config form */}
      <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-semibold text-gray-800">{t('admin.support_config_title')}</h2>
          <span className="text-xs text-gray-500">
            Активных попечителей в БД: <strong className="text-gray-800">{dbPatronsCount}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Цель в месяц (₽)</label>
            <input
              type="number"
              min={1}
              value={form.monthlyGoalRub}
              onChange={(e) => updateForm((v) => ({ ...v, monthlyGoalRub: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Собрано за месяц (₽)</label>
            <input
              type="number"
              min={0}
              value={form.currentMonthRub}
              onChange={(e) => updateForm((v) => ({ ...v, currentMonthRub: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Подпись месяца</label>
            <input
              type="text"
              value={form.currentMonthLabel}
              onChange={(e) => updateForm((v) => ({ ...v, currentMonthLabel: e.target.value }))}
              placeholder="Декабрь 2026"
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Попечителей (отображение)</label>
            <input
              type="number"
              min={0}
              value={form.activePatronsCount}
              onChange={(e) => updateForm((v) => ({ ...v, activePatronsCount: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-gray-100">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Ссылка разовой поддержки (CloudTips / др.)</label>
            <input
              type="url"
              value={form.oneTimeUrl}
              onChange={(e) => updateForm((v) => ({ ...v, oneTimeUrl: e.target.value }))}
              placeholder="https://pay.cloudtips.ru/p/..."
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Ссылка регулярной подписки (пусто — скрыто)</label>
            <input
              type="url"
              value={form.recurringUrl}
              onChange={(e) => updateForm((v) => ({ ...v, recurringUrl: e.target.value }))}
              placeholder="https://yookassa.ru/... или https://boosty.to/..."
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Канал для диаспоры (пусто — карточка скрыта)</label>
            <input
              type="url"
              value={form.diasporaUrl}
              onChange={(e) => updateForm((v) => ({ ...v, diasporaUrl: e.target.value }))}
              placeholder="https://buymeacoffee.com/... или https://ko-fi.com/..."
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-gray-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-sm font-medium text-gray-800">
              Статьи сметы (сумма: <strong className={budgetSum === form.monthlyGoalRub ? 'text-emerald-700' : 'text-amber-700'}>{budgetSum} ₽</strong>)
            </span>
            <button
              type="button"
              onClick={handleAddBudgetItem}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              <Plus className="w-3.5 h-3.5" /> Добавить статью
            </button>
          </div>

          <div className="space-y-2">
            {form.budgetItems.map((item, idx) => (
              <div key={item.id || idx} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_120px_auto] gap-2 items-center bg-gray-50 p-2.5 rounded-lg">
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => handleBudgetItemChange(idx, { title: e.target.value })}
                  placeholder="Название (RU)"
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs"
                />
                <input
                  type="text"
                  value={item.title_crh ?? ''}
                  onChange={(e) => handleBudgetItemChange(idx, { title_crh: e.target.value })}
                  placeholder="Название (CRH, опц.)"
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={item.amountRub}
                  onChange={(e) => handleBudgetItemChange(idx, { amountRub: Math.max(0, Number(e.target.value) || 0) })}
                  placeholder="₽"
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveBudgetItem(idx)}
                  className="p-1.5 hover:bg-rose-50 rounded-lg text-rose-500 justify-self-end"
                  title="Удалить статью"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSaveConfig}
          disabled={savingConfig}
          className="inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {savingConfig ? 'Сохранение...' : t('admin.save')}
        </button>
      </div>

      {/* Quarterly reports */}
      <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            <h2 className="font-semibold text-gray-800">{t('admin.support_reports_title')}</h2>
          </div>
          <button
            type="button"
            onClick={() => setReportDraft({ ...EMPTY_REPORT_DRAFT, breakdown: [] })}
            className="inline-flex items-center gap-1.5 bg-emerald-600 text-white px-3.5 py-2 rounded-xl text-xs font-semibold hover:bg-emerald-700"
          >
            <Plus className="w-4 h-4" />
            {t('admin.support_add_report')}
          </button>
        </div>

        {reportsLoading ? (
          <div className="h-16 bg-gray-100 rounded-xl animate-pulse" />
        ) : reports.length === 0 ? (
          <div className="text-center py-6 bg-gray-50 rounded-xl border border-dashed border-gray-200 text-sm text-gray-500">
            Отчёты ещё не добавлены. Первый отчёт можно создать черновиком и опубликовать по итогам квартала.
          </div>
        ) : (
          <div className="space-y-2.5">
            {reports.map((report) => (
              <div key={report.id} className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-gray-200 bg-gray-50/50">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      {report.period_code}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      report.is_published ? 'bg-blue-50 text-blue-700' : 'bg-gray-200 text-gray-700'
                    }`}>
                      {report.is_published ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      {report.is_published ? 'Опубликован' : 'Черновик'}
                    </span>
                  </div>
                  <p className="font-semibold text-sm text-gray-900 truncate">{report.title}</p>
                  <p className="text-xs text-gray-500">
                    Поступило: {report.collected_rub} ₽ · Израсходовано: {report.spent_rub} ₽
                  </p>
                  {report.proof_url && (
                    <a
                      href={report.proof_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline mt-0.5"
                    >
                      Подтверждение <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditReport(report)}
                    className="p-2 hover:bg-gray-200 rounded-lg text-gray-600"
                    title="Редактировать"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingReportId === report.id}
                    onClick={() => handleDeleteReport(report)}
                    className="p-2 hover:bg-rose-50 rounded-lg text-rose-500 disabled:opacity-50"
                    title="Удалить"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Report editor dialog */}
      <Dialog open={Boolean(reportDraft)} onOpenChange={(open) => { if (!open) setReportDraft(null) }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{reportDraft?.id ? 'Редактировать квартальный отчёт' : 'Новый квартальный отчёт'}</DialogTitle>
            <DialogDescription>
              Опубликованные отчёты видны всем пользователям на странице /support.
            </DialogDescription>
          </DialogHeader>

          {reportDraft && (
            <div className="space-y-3 py-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Период (YYYY-Q1..Q4)</label>
                  <input
                    type="text"
                    value={reportDraft.period_code}
                    onChange={(e) => setReportDraft({ ...reportDraft, period_code: e.target.value })}
                    placeholder="2026-Q4"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700 self-end pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportDraft.is_published}
                    onChange={(e) => setReportDraft({ ...reportDraft, is_published: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>Опубликовать на сайте</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Заголовок (RU)</label>
                <input
                  type="text"
                  value={reportDraft.title}
                  onChange={(e) => setReportDraft({ ...reportDraft, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Заголовок (CRH, опц.)</label>
                <input
                  type="text"
                  value={reportDraft.title_crh}
                  onChange={(e) => setReportDraft({ ...reportDraft, title_crh: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Поступило (₽)</label>
                  <input
                    type="number"
                    min={0}
                    value={reportDraft.collected_rub}
                    onChange={(e) => setReportDraft({ ...reportDraft, collected_rub: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Израсходовано (₽)</label>
                  <input
                    type="number"
                    min={0}
                    value={reportDraft.spent_rub}
                    onChange={(e) => setReportDraft({ ...reportDraft, spent_rub: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Комментарий (RU)</label>
                <textarea
                  rows={3}
                  value={reportDraft.summary}
                  onChange={(e) => setReportDraft({ ...reportDraft, summary: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Комментарий (CRH, опц.)</label>
                <textarea
                  rows={2}
                  value={reportDraft.summary_crh}
                  onChange={(e) => setReportDraft({ ...reportDraft, summary_crh: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Ссылка на подтверждение (https://, опц.)</label>
                <input
                  type="url"
                  value={reportDraft.proof_url}
                  onChange={(e) => setReportDraft({ ...reportDraft, proof_url: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-700">Разбивка расходов</span>
                  <button
                    type="button"
                    onClick={() =>
                      setReportDraft({
                        ...reportDraft,
                        breakdown: [...reportDraft.breakdown, { label: '', label_crh: '', amountRub: 0 }],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"
                  >
                    <Plus className="w-3.5 h-3.5" /> Добавить строку
                  </button>
                </div>
                {reportDraft.breakdown.map((entry, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_90px_auto] gap-2 items-center">
                    <input
                      type="text"
                      value={entry.label}
                      onChange={(e) =>
                        setReportDraft({
                          ...reportDraft,
                          breakdown: reportDraft.breakdown.map((b, i) => (i === idx ? { ...b, label: e.target.value } : b)),
                        })
                      }
                      placeholder="Статья расхода"
                      className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs"
                    />
                    <input
                      type="text"
                      value={entry.label_crh ?? ''}
                      onChange={(e) =>
                        setReportDraft({
                          ...reportDraft,
                          breakdown: reportDraft.breakdown.map((b, i) => (i === idx ? { ...b, label_crh: e.target.value } : b)),
                        })
                      }
                      placeholder="Статья расхода (CRH, опц.)"
                      className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      value={entry.amountRub}
                      onChange={(e) =>
                        setReportDraft({
                          ...reportDraft,
                          breakdown: reportDraft.breakdown.map((b, i) =>
                            i === idx ? { ...b, amountRub: Math.max(0, Number(e.target.value) || 0) } : b
                          ),
                        })
                      }
                      placeholder="₽"
                      className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setReportDraft({
                          ...reportDraft,
                          breakdown: reportDraft.breakdown.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setReportDraft(null)}>
              {t('admin.cancel')}
            </Button>
            <Button onClick={handleSaveReport} disabled={savingReport} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              {savingReport ? 'Сохранение...' : t('admin.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
