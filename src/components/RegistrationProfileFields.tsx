import React, { useState } from 'react';
import type { AppLanguage, RegistrationEmployeeDetails } from '../types/payroll';
import { t } from '../lib/i18n';

interface RegistrationProfileFieldsProps {
  values: RegistrationEmployeeDetails;
  presetPayGroups?: string[];
  lang: AppLanguage;
  onChange: (next: RegistrationEmployeeDetails) => void;
}

export const RegistrationProfileFields: React.FC<
  RegistrationProfileFieldsProps
> = ({ values, presetPayGroups = [], lang, onChange }) => {
  const hasPresets = presetPayGroups.length > 0;
  const isPresetMatch =
    hasPresets && presetPayGroups.includes(values.payGroup.trim());
  const [customGroupActive, setCustomGroupActive] = useState(
    Boolean(values.payGroup.trim() && hasPresets && !isPresetMatch)
  );

  const update = (patch: Partial<RegistrationEmployeeDetails>) => {
    onChange({ ...values, ...patch });
  };

  return (
    <div className="space-y-3.5">
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {t(lang, 'fullNameLabel')} *
        </span>
        <input
          type="text"
          required
          maxLength={100}
          autoComplete="name"
          value={values.employeeName}
          onChange={(e) => update({ employeeName: e.target.value })}
          placeholder={lang === 'bn' ? 'যেমন: মোঃ রহিম উদ্দিন' : 'e.g. Md. Rahim Uddin'}
          className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
        />
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {t(lang, 'employeeIdLabel')} *
          </span>
          <input
            type="text"
            required
            maxLength={60}
            value={values.employeeId}
            onChange={(e) => update({ employeeId: e.target.value })}
            placeholder="e.g. EMP-1042"
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3.5 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {t(lang, 'sectionLabel')} *
          </span>
          <input
            type="text"
            required
            maxLength={80}
            value={values.section}
            onChange={(e) => update({ section: e.target.value })}
            placeholder={
              lang === 'bn' ? 'যেমন: সুইং লাইন ৪, কিউসি' : 'e.g. Sewing Line 4, QC'
            }
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
          />
        </label>
      </div>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {t(lang, 'designationLabel')} *
        </span>
        <input
          type="text"
          required
          maxLength={100}
          value={values.designation}
          onChange={(e) => update({ designation: e.target.value })}
          placeholder={
            lang === 'bn' ? 'যেমন: সিনিয়র অপারেটর, এক্সিকিউটিভ' : 'e.g. Senior Operator, Executive'
          }
          className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
        />
      </label>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {t(lang, 'payGroupLabel')} *
        </span>

        {hasPresets && (
          <div className="flex flex-wrap gap-1.5">
            {presetPayGroups.map((group) => {
              const active = !customGroupActive && values.payGroup === group;
              return (
                <button
                  key={group}
                  type="button"
                  onClick={() => {
                    setCustomGroupActive(false);
                    update({ payGroup: group });
                  }}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {group}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setCustomGroupActive(true);
                if (presetPayGroups.includes(values.payGroup)) {
                  update({ payGroup: '' });
                }
              }}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                customGroupActive
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {t(lang, 'customPayGroupOther')}
            </button>
          </div>
        )}

        {(!hasPresets || customGroupActive) && (
          <input
            type="text"
            required
            maxLength={80}
            aria-label={t(lang, 'payGroupLabel')}
            value={values.payGroup}
            onChange={(e) => update({ payGroup: e.target.value })}
            placeholder={
              hasPresets
                ? t(lang, 'enterCustomPayGroup')
                : lang === 'bn'
                  ? 'যেমন: ওয়ার্কার, স্টাফ, অফিসার'
                  : 'e.g. Worker, Staff, Officer'
            }
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
          />
        )}
      </div>
    </div>
  );
};
