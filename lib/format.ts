import type { Lang } from './catalog-base';

// Russian plural form for a number: 1 часть, 2-4 части, 5+ частей (11-14 частей).
export function pluralRu(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

export type CountForms = { en: [string, string]; ru: [string, string, string]; kk: string };
export const countForms = {
  parts: { en: ['part', 'parts'], ru: ['часть', 'части', 'частей'], kk: 'бөлік' },
  tasks: { en: ['task', 'tasks'], ru: ['задача', 'задачи', 'задач'], kk: 'есеп' },
  days: { en: ['day', 'days'], ru: ['день', 'дня', 'дней'], kk: 'күн' },
  hearts: { en: ['heart', 'hearts'], ru: ['сердце', 'сердца', 'сердец'], kk: 'жүрек' },
} satisfies Record<string, CountForms>;

// "3 части", "5 частей", "3 parts", "3 бөлік" (Kazakh nouns after numbers do not change).
export function countWord(n: number, forms: CountForms, lang: Lang) {
  const word = lang === 'ru' ? pluralRu(n, ...forms.ru) : lang === 'en' ? (n === 1 ? forms.en[0] : forms.en[1]) : forms.kk;
  return `${n} ${word}`;
}

// Short sessions in seconds or minutes with seconds, long ones in whole minutes.
export function formatDuration(ms: number, lang: Lang) {
  const total = Math.max(0, Math.round(ms / 1000));
  const sec = lang === 'en' ? 's' : 'с', min = lang === 'en' ? 'min' : 'мин';
  if (total < 60) return `${total} ${sec}`;
  const m = Math.floor(total / 60), s = total % 60;
  if (m < 10 && s) return `${m} ${min} ${s} ${sec}`;
  return `${Math.round(total / 60)} ${min}`;
}

// SI units as written in Russian and Kazakh school physics.
const cyrillicUnits: Record<string, string> = {
  'm': 'м', 'mm': 'мм', 'cm': 'см', 'km': 'км', 's': 'с', 'm/s': 'м/с', 'm/s²': 'м/с²', 'km/h': 'км/ч',
  'kg': 'кг', 'g': 'г', 'N': 'Н', 'N/kg': 'Н/кг', 'N/C': 'Н/Кл', 'J': 'Дж', 'kJ': 'кДж', 'W': 'Вт', 'kW': 'кВт',
  'Pa': 'Па', 'kPa': 'кПа', 'K': 'К', 'V': 'В', 'A': 'А', 'Ω': 'Ом', 'C': 'Кл', 'Hz': 'Гц', 'kg·m/s': 'кг·м/с',
  'F': 'Ф', 'T': 'Тл', 'kg/m³': 'кг/м³', 'g/cm³': 'г/см³', 'cm³': 'см³', 'm³': 'м³', 'h': 'ч', 'min': 'мин',
  'N·m': 'Н·м', 'N/m': 'Н/м', 'kN': 'кН', 'MJ': 'МДж', 'MW': 'МВт', 'hPa': 'гПа', 'm²': 'м²', 'cm²': 'см²', 'mm²': 'мм²',
  'ml': 'мл', 'l': 'л', 't': 'т', 'mg': 'мг',
};
// Kazakh writes hours as "сағ".
const kazakhUnits: Record<string, string> = { 'h': 'сағ', 'km/h': 'км/сағ' };
export function unitLabel(unit: string, lang: Lang) {
  if (lang === 'en') return unit;
  if (lang === 'kk' && kazakhUnits[unit]) return kazakhUnits[unit];
  return cyrillicUnits[unit] ?? unit;
}
