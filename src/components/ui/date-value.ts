/** Text formats the forms already send or show: AAAA-MM-DD, DD/MM/AAAA and AAAA-MM-DD HH:mm. */
export type DateFormat = 'iso' | 'dmy' | 'datetime' | 'time';

const two = (value: number) => String(value).padStart(2, '0');

/** The written date, or null when it is empty, unfinished or does not exist. */
export function parseDateValue(value: string, format: DateFormat): Date | null {
  if (format === 'time') {
    const [, hour, minute] = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim()) ?? [];
    return hour === undefined ? null : new Date(2000, 0, 1, Number(hour), Number(minute));
  }
  const match = format === 'dmy' ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim()) : format === 'iso' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
    : /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  const [year, month, day] = format === 'dmy' ? [parts[2], parts[1], parts[0]] : parts;
  const [hour = 0, minute = 0] = format === 'datetime' ? parts.slice(3) : [];
  const date = new Date(year, month - 1, day, hour, minute);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day && date.getHours() === hour ? date : null;
}

export function writeDateValue(date: Date, format: DateFormat) {
  if (format === 'time') return `${two(date.getHours())}:${two(date.getMinutes())}`;
  const [year, month, day] = [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())];
  if (format === 'dmy') return `${day}/${month}/${year}`;
  if (format === 'iso') return `${year}-${month}-${day}`;
  return `${year}-${month}-${day} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** Cells of a month grid starting on Monday; 0 is an empty cell. */
export function monthCells(year: number, month: number) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return [...Array<number>(offset).fill(0), ...Array.from({ length: days }, (_, index) => index + 1)];
}
