import React, { useEffect, useState } from 'react';
import {
  parseNonNegativeNumber,
  sanitizeNumericDraft,
} from '../lib/uxHelpers';

interface BufferedNumberInputProps {
  label?: string;
  ariaLabel?: string;
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  allowDecimal?: boolean;
  integer?: boolean;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}

/**
 * Mobile-friendly string-buffered numeric input that lets users clear the field
 * completely while typing without sticky leading zeros, then commits clean
 * clamped numbers on change and blur.
 */
export const BufferedNumberInput: React.FC<BufferedNumberInputProps> = ({
  label,
  ariaLabel,
  value,
  onChange,
  min = 0,
  max,
  allowDecimal = true,
  integer = false,
  placeholder = '0',
  className = '',
  inputClassName,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() =>
    Number.isFinite(value) ? String(value) : ''
  );

  // Keep draft synchronized with external state changes when not actively typing
  useEffect(() => {
    if (!focused) {
      setDraft(Number.isFinite(value) ? String(value) : String(min));
    }
  }, [value, focused, min]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = sanitizeNumericDraft(e.target.value, allowDecimal && !integer);
    setDraft(sanitized);

    if (sanitized === '') {
      onChange(min);
      return;
    }

    const parsed = parseNonNegativeNumber(sanitized, { min, max, integer });
    onChange(parsed);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    // Select all when value is 0 so typing immediately replaces 0 on mobile & desktop
    if (draft === '0' || value === 0) {
      e.currentTarget.select();
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const committed = parseNonNegativeNumber(draft, { min, max, integer });
    setDraft(String(committed));
    if (committed !== value) {
      onChange(committed);
    }
  };

  const inputEl = (
    <input
      type="text"
      inputMode={allowDecimal && !integer ? 'decimal' : 'numeric'}
      aria-label={!label ? ariaLabel : undefined}
      placeholder={placeholder}
      value={draft}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={
        inputClassName ||
        'w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono tabular-nums text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600'
      }
    />
  );

  if (!label) {
    return inputEl;
  }

  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {label}
      </span>
      {inputEl}
    </label>
  );
};
