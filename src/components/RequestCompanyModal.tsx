import React, { useEffect, useState } from 'react';
import { Check, Send, X } from 'lucide-react';
import type {
  AppLanguage,
  CompanyProfile,
  CompanyRequest,
  WeeklyOffDay,
} from '../types/payroll';
import { getWeeklyOffLabel, t } from '../lib/i18n';

interface RequestCompanyModalProps {
  open: boolean;
  lang: AppLanguage;
  initialCompanyName?: string;
  userRequests: CompanyRequest[];
  companies: CompanyProfile[];
  onClose: () => void;
  onSubmitRequest: (input: {
    companyName: string;
    suggestedCycleStartDay: number;
    suggestedWeeklyOffDay: WeeklyOffDay;
    note: string;
  }) => Promise<void>;
  onSelectApprovedCompany: (company: CompanyProfile) => void;
}

export const RequestCompanyModal: React.FC<RequestCompanyModalProps> = ({
  open,
  lang,
  initialCompanyName = '',
  userRequests,
  companies,
  onClose,
  onSubmitRequest,
  onSelectApprovedCompany,
}) => {
  const [companyName, setCompanyName] = useState(initialCompanyName);
  const [cycleStartDay, setCycleStartDay] = useState(1);
  const [weeklyOffDay, setWeeklyOffDay] = useState<WeeklyOffDay>('FRIDAY');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    if (open) {
      setCompanyName(initialCompanyName);
      setNote('');
      setError(null);
      setSubmittedOk(false);
    }
  }, [open, initialCompanyName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = companyName.trim();
    if (cleaned.length < 2) {
      setError(
        lang === 'bn'
          ? 'প্রতিষ্ঠানের নাম অন্তত ২ অক্ষরের হতে হবে।'
          : 'Enter your company name (at least 2 characters).'
      );
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmitRequest({
        companyName: cleaned,
        suggestedCycleStartDay: cycleStartDay,
        suggestedWeeklyOffDay: weeklyOffDay,
        note: note.trim(),
      });
      setCompanyName('');
      setNote('');
      setSubmittedOk(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit company request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'requestMyCompany')}
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 md:p-4"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-slate-900 border-t md:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 sm:px-6 pt-4 pb-3 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(lang, 'requestMyCompany')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(lang, 'requestCompanySubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'closePreview')}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 pb-safe space-y-6">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'company')} *
              </span>
              <input
                type="text"
                required
                maxLength={100}
                value={companyName}
                onChange={(e) => {
                  setCompanyName(e.target.value);
                  if (error) setError(null);
                  if (submittedOk) setSubmittedOk(false);
                }}
                placeholder={
                  lang === 'bn' ? 'যেমন: স্কয়ার টেক্সটাইলস লি.' : 'e.g. Square Textiles Ltd.'
                }
                className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'payCycle')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { day: 1, label: '1st–End' },
                    { day: 26, label: '26th–25th' },
                  ].map((opt) => (
                    <button
                      key={opt.day}
                      type="button"
                      onClick={() => setCycleStartDay(opt.day)}
                      className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                        cycleStartDay === opt.day
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'weeklyOffDay')}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['FRIDAY', 'SATURDAY', 'SUNDAY'] as WeeklyOffDay[]).map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setWeeklyOffDay(day)}
                      className={`min-h-[44px] px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                        weeklyOffDay === day
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {getWeeklyOffLabel(day, lang)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'noteOptional')}
              </span>
              <textarea
                rows={2}
                maxLength={400}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'ওটি হার, টিফিন/যাতায়াত ভাতা বা হাজিরা বোনাসের তথ্য লিখুন'
                    : 'Share OT formula, food/transport allowance, or attendance bonus rules'
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600 resize-none"
              />
            </label>

            {error && (
              <p
                role="alert"
                className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5"
              >
                {error}
              </p>
            )}

            {submittedOk && (
              <p
                role="status"
                className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-900/60 rounded-xl px-3.5 py-2.5 flex items-center gap-2"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'requestSubmitted')}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>{submitting ? t(lang, 'pleaseWait') : t(lang, 'submitRequest')}</span>
            </button>
          </form>

          {userRequests.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t(lang, 'yourRequests')}
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {userRequests.map((req) => {
                  const approvedCompany =
                    req.status === 'APPROVED' && req.linkedCompanyId
                      ? companies.find((c) => c.id === req.linkedCompanyId)
                      : undefined;
                  return (
                    <div
                      key={req.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {req.companyName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {req.status === 'APPROVED'
                            ? t(lang, 'statusApproved')
                            : req.status === 'REJECTED'
                              ? t(lang, 'statusRejected')
                              : t(lang, 'statusPending')}
                        </p>
                      </div>
                      {approvedCompany && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectApprovedCompany(approvedCompany);
                            onClose();
                          }}
                          className="min-h-[40px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 whitespace-nowrap shrink-0"
                        >
                          {t(lang, 'useApprovedCompany')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
