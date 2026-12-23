import { Calendar, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getLocalTodayIsoDate } from '../utils/thaiValidation';

interface ThaiDateInputProps {
  value: string; // ISO YYYY-MM-DD or ''
  onChange: (isoDate: string) => void;
  disabled?: boolean;
  compact?: boolean;
  showTodayButton?: boolean;
  allowClear?: boolean;
  minYearBE?: number;
  maxYearBE?: number;
  ariaLabel?: string;
}

interface DraftDateParts {
  day: number | '';
  month: number | '';
  yearBE: number | '';
}

const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

function parseIsoToParts(iso: string): DraftDateParts {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return { day: '', month: '', yearBE: '' };
  }
  const [y, m, d] = iso.split('-').map(Number);
  return {
    day: d,
    month: m,
    yearBE: y + 543,
  };
}

function getDaysInMonthBE(yearBE: number | '', month: number | ''): number {
  if (!month) return 31;
  const ceYear = yearBE ? yearBE - 543 : 2024; // 2024 is leap year if year not picked yet
  return new Date(ceYear, month, 0).getDate();
}

function formatPartsToIso(day: number, month: number, yearBE: number): string {
  const ceYear = yearBE - 543;
  return `${String(ceYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(
    day,
  ).padStart(2, '0')}`;
}

export function ThaiDateInput({
  value,
  onChange,
  disabled = false,
  compact = false,
  showTodayButton = false,
  allowClear = true,
  minYearBE,
  maxYearBE,
  ariaLabel,
}: ThaiDateInputProps) {
  const currentYearBE = new Date().getFullYear() + 543;
  const effectiveMinBE = minYearBE ?? currentYearBE - 110;
  const effectiveMaxBE = maxYearBE ?? currentYearBE + 5;

  const [draft, setDraft] = useState<DraftDateParts>(() => parseIsoToParts(value));
  const lastEmittedRef = useRef<string>(value);

  useEffect(() => {
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      setDraft(parseIsoToParts(value));
    }
  }, [value]);

  const yearsBE = useMemo(() => {
    const list: number[] = [];
    for (let y = effectiveMaxBE; y >= effectiveMinBE; y--) {
      list.push(y);
    }
    return list;
  }, [effectiveMinBE, effectiveMaxBE]);

  const maxDays = getDaysInMonthBE(draft.yearBE, draft.month);
  const days = useMemo(() => {
    const list: number[] = [];
    for (let d = 1; d <= maxDays; d++) {
      list.push(d);
    }
    return list;
  }, [maxDays]);

  const months = compact ? THAI_MONTHS_SHORT : THAI_MONTHS_FULL;
  const hasAnyPart = draft.day !== '' || draft.month !== '' || draft.yearBE !== '';

  function commitDraft(next: DraftDateParts) {
    const allowedDays = getDaysInMonthBE(next.yearBE, next.month);
    const safeDay =
      next.day !== '' && next.day > allowedDays ? allowedDays : next.day;
    const normalized: DraftDateParts = {
      day: safeDay,
      month: next.month,
      yearBE: next.yearBE,
    };
    setDraft(normalized);

    if (normalized.day !== '' && normalized.month !== '' && normalized.yearBE !== '') {
      const iso = formatPartsToIso(normalized.day, normalized.month, normalized.yearBE);
      lastEmittedRef.current = iso;
      if (iso !== value) {
        onChange(iso);
      }
    } else {
      lastEmittedRef.current = '';
      if (value !== '') {
        onChange('');
      }
    }
  }

  function handleSetToday() {
    const todayIso = getLocalTodayIsoDate();
    const parts = parseIsoToParts(todayIso);
    setDraft(parts);
    lastEmittedRef.current = todayIso;
    if (todayIso !== value) {
      onChange(todayIso);
    }
  }

  function handleClear() {
    setDraft({ day: '', month: '', yearBE: '' });
    lastEmittedRef.current = '';
    if (value !== '') {
      onChange('');
    }
  }

  const selectClass = compact
    ? 'px-2 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-sm sm:text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600'
    : 'px-2.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white border border-slate-200 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600';

  return (
    <div className="space-y-1 w-full" aria-label={ariaLabel}>
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
        <select
          aria-label={ariaLabel ? `${ariaLabel} (วัน)` : 'วัน'}
          disabled={disabled}
          value={draft.day}
          onChange={(e) =>
            commitDraft({
              ...draft,
              day: e.target.value ? Number(e.target.value) : '',
            })
          }
          className={`${selectClass} ${compact ? 'w-[62px] sm:w-[58px]' : 'w-[70px]'} font-mono-tabular shrink-0`}
        >
          <option value="">วัน</option>
          {days.map((d) => (
            <option key={d} value={d}>
              {String(d).padStart(2, '0')}
            </option>
          ))}
        </select>

        <select
          aria-label={ariaLabel ? `${ariaLabel} (เดือน)` : 'เดือน'}
          disabled={disabled}
          value={draft.month}
          onChange={(e) =>
            commitDraft({
              ...draft,
              month: e.target.value ? Number(e.target.value) : '',
            })
          }
          className={`${selectClass} ${compact ? 'flex-1 min-w-[78px] sm:flex-none sm:w-[78px]' : 'flex-1 min-w-[104px]'}`}
        >
          <option value="">เดือน</option>
          {months.map((label, idx) => (
            <option key={label} value={idx + 1}>
              {label}
            </option>
          ))}
        </select>

        <select
          aria-label={ariaLabel ? `${ariaLabel} (ปี พ.ศ.)` : 'ปี พ.ศ.'}
          disabled={disabled}
          value={draft.yearBE}
          onChange={(e) =>
            commitDraft({
              ...draft,
              yearBE: e.target.value ? Number(e.target.value) : '',
            })
          }
          className={`${selectClass} ${compact ? 'w-[80px] sm:w-[76px]' : 'w-[92px]'} font-mono-tabular shrink-0`}
        >
          <option value="">พ.ศ.</option>
          {yearsBE.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        {!disabled && (showTodayButton || (allowClear && hasAnyPart)) && (
          <div className="flex items-center gap-1.5 shrink-0">
            {showTodayButton && (
              <button
                type="button"
                onClick={handleSetToday}
                title="เลือกวันที่วันนี้ (พ.ศ.)"
                className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[40px] sm:min-h-0 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>วันนี้</span>
              </button>
            )}

            {allowClear && hasAnyPart && (
              <button
                type="button"
                onClick={handleClear}
                title="ล้างวันที่"
                aria-label="ล้างวันที่"
                className={`${
                  compact ? 'p-2 sm:p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0' : 'p-2.5 sm:p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0'
                } inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0`}
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
