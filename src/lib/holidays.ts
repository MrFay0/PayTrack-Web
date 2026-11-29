import type { GovtHoliday } from '../types/payroll';

/**
 * Offline-first Bangladesh Government public holidays Gazette (fixed recurring + lunar/executive schedule)
 * with optional online enrichment from Nager.Date v3 API when online.
 */
export function getOfflineBangladeshHolidays(year: number): Record<string, GovtHoliday> {
  const list: GovtHoliday[] = [
    { dateKey: `${year}-02-21`, name: "Shaheed Day & Int'l Mother Language Day", type: 'General Holiday' },
    { dateKey: `${year}-03-26`, name: 'Independence & National Day', type: 'General Holiday' },
    { dateKey: `${year}-04-14`, name: 'Pohela Boishakh (Bengali New Year)', type: 'General Holiday' },
    { dateKey: `${year}-05-01`, name: 'May Day', type: 'General Holiday' },
    { dateKey: `${year}-08-05`, name: 'July Uprising Day', type: 'General Holiday' },
    { dateKey: `${year}-12-16`, name: 'Victory Day', type: 'General Holiday' },
    { dateKey: `${year}-12-25`, name: 'Christmas Day', type: 'General Holiday' },
  ];

  if (year === 2025) {
    list.push(
      { dateKey: '2025-02-15', name: 'Shab-e-Barat', type: 'Executive Order' },
      { dateKey: '2025-03-28', name: 'Jumatul Bida & Shab-e-Qadr', type: 'General Holiday' },
      { dateKey: '2025-03-29', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2025-03-30', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2025-03-31', name: 'Eid-ul-Fitr', type: 'General Holiday' },
      { dateKey: '2025-04-01', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2025-04-02', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2025-05-11', name: 'Buddha Purnima', type: 'General Holiday' },
      { dateKey: '2025-06-05', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2025-06-06', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2025-06-07', name: 'Eid-ul-Adha', type: 'General Holiday' },
      { dateKey: '2025-06-08', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2025-06-09', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2025-07-06', name: 'Ashura', type: 'Executive Order' },
      { dateKey: '2025-08-16', name: 'Janmashtami', type: 'General Holiday' },
      { dateKey: '2025-09-05', name: 'Eid-e-Miladunnabi (Sa.)', type: 'General Holiday' },
      { dateKey: '2025-10-01', name: 'Durga Puja (Mahanabami)', type: 'Executive Order' },
      { dateKey: '2025-10-02', name: 'Durga Puja (Bijoya Dashami)', type: 'General Holiday' }
    );
  } else if (year === 2026) {
    list.push(
      { dateKey: '2026-02-04', name: 'Shab-e-Barat', type: 'Executive Order' },
      { dateKey: '2026-03-17', name: 'Shab-e-Qadr', type: 'Executive Order' },
      { dateKey: '2026-03-19', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2026-03-20', name: 'Jumatul Bida & Eid-ul-Fitr Holiday', type: 'General Holiday' },
      { dateKey: '2026-03-21', name: 'Eid-ul-Fitr', type: 'General Holiday' },
      { dateKey: '2026-03-22', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2026-03-23', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2026-05-01', name: 'May Day & Buddha Purnima', type: 'General Holiday' },
      { dateKey: '2026-05-26', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2026-05-27', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2026-05-28', name: 'Eid-ul-Adha', type: 'General Holiday' },
      { dateKey: '2026-05-29', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2026-05-30', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2026-06-26', name: 'Ashura (10th Muharram)', type: 'Executive Order' },
      { dateKey: '2026-08-26', name: 'Eid-e-Miladunnabi (Sa.)', type: 'General Holiday' },
      { dateKey: '2026-09-04', name: 'Janmashtami', type: 'General Holiday' },
      { dateKey: '2026-10-20', name: 'Durga Puja (Mahanabami)', type: 'Executive Order' },
      { dateKey: '2026-10-21', name: 'Durga Puja (Bijoya Dashami)', type: 'General Holiday' }
    );
  } else if (year === 2027) {
    list.push(
      { dateKey: '2027-01-24', name: 'Shab-e-Barat', type: 'Executive Order' },
      { dateKey: '2027-03-06', name: 'Shab-e-Qadr', type: 'Executive Order' },
      { dateKey: '2027-03-09', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2027-03-10', name: 'Eid-ul-Fitr', type: 'General Holiday' },
      { dateKey: '2027-03-11', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2027-05-16', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2027-05-17', name: 'Eid-ul-Adha', type: 'General Holiday' },
      { dateKey: '2027-05-18', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2027-05-20', name: 'Buddha Purnima', type: 'General Holiday' },
      { dateKey: '2027-06-15', name: 'Ashura', type: 'Executive Order' },
      { dateKey: '2027-08-15', name: 'Eid-e-Miladunnabi (Sa.)', type: 'General Holiday' },
      { dateKey: '2027-08-25', name: 'Janmashtami', type: 'General Holiday' },
      { dateKey: '2027-10-10', name: 'Durga Puja (Bijoya Dashami)', type: 'General Holiday' }
    );
  } else if (year === 2028) {
    list.push(
      { dateKey: '2028-01-13', name: 'Shab-e-Barat', type: 'Executive Order' },
      { dateKey: '2028-02-23', name: 'Shab-e-Qadr', type: 'Executive Order' },
      { dateKey: '2028-02-26', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2028-02-27', name: 'Eid-ul-Fitr', type: 'General Holiday' },
      { dateKey: '2028-02-28', name: 'Eid-ul-Fitr Holiday', type: 'Executive Order' },
      { dateKey: '2028-05-05', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2028-05-06', name: 'Eid-ul-Adha', type: 'General Holiday' },
      { dateKey: '2028-05-07', name: 'Eid-ul-Adha Holiday', type: 'Executive Order' },
      { dateKey: '2028-05-08', name: 'Buddha Purnima', type: 'General Holiday' },
      { dateKey: '2028-06-03', name: 'Ashura', type: 'Executive Order' },
      { dateKey: '2028-08-03', name: 'Eid-e-Miladunnabi (Sa.)', type: 'General Holiday' },
      { dateKey: '2028-08-13', name: 'Janmashtami', type: 'General Holiday' },
      { dateKey: '2028-09-28', name: 'Durga Puja (Bijoya Dashami)', type: 'General Holiday' }
    );
  }

  const map: Record<string, GovtHoliday> = {};
  for (const h of list) {
    map[h.dateKey] = h;
  }
  return map;
}

export function buildMultiYearOfflineHolidays(centerYear: number): Record<string, GovtHoliday> {
  return {
    ...getOfflineBangladeshHolidays(centerYear - 1),
    ...getOfflineBangladeshHolidays(centerYear),
    ...getOfflineBangladeshHolidays(centerYear + 1),
    ...getOfflineBangladeshHolidays(centerYear + 2),
  };
}

export async function refreshBangladeshHolidaysOnline(
  year: number
): Promise<{ holidays: Record<string, GovtHoliday>; fromNetwork: boolean }> {
  const merged: Record<string, GovtHoliday> = {
    ...getOfflineBangladeshHolidays(year),
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { holidays: merged, fromNetwork: false };
  }

  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://date.nager.at/api/v3/PublicHolidays/${year}/BD`,
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    window.clearTimeout(timeout);

    if (res.ok) {
      const data = (await res.json()) as Array<{
        date?: string;
        name?: string;
        localName?: string;
      }>;
      if (Array.isArray(data)) {
        for (const item of data) {
          const date = (item.date || '').trim();
          const name = (item.name || item.localName || '').trim();
          if (date.length === 10 && name) {
            merged[date] = {
              dateKey: date,
              name,
              type: 'BD Govt Public Holiday',
            };
          }
        }
        return { holidays: merged, fromNetwork: true };
      }
    }
  } catch {
    // Offline or network timeout — silently retain offline Gazette
  }

  return { holidays: merged, fromNetwork: false };
}
