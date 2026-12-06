const LISBON_ZONE = 'Europe/Lisbon';

const lisbonPartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: LISBON_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export type LisbonOffset = '+00:00' | '+01:00';

export type LisbonInputResolution =
  | { ok: true; iso: string; offset: LisbonOffset }
  | { ok: false; reason: 'invalid' | 'nonexistent' }
  | {
      ok: false;
      reason: 'ambiguous';
      options: Array<{ offset: LisbonOffset; label: string; iso: string }>;
    };

function lisbonParts(utcMs: number) {
  const parts = lisbonPartsFormatter.formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 'NaN');
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Converts a `YYYY-MM-DDTHH:mm` wall-clock string in `Europe/Lisbon` to a UTC ISO string.
 * Detects non-existent spring-forward times and ambiguous fall-back times.
 */
export function lisbonInputToUtc(
  localInput: string,
  preferredOffset?: LisbonOffset,
): LisbonInputResolution {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localInput.trim());
  if (!match) return { ok: false, reason: 'invalid' };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  const wallUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const check = new Date(wallUtcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute
  ) {
    return { ok: false, reason: 'invalid' };
  }

  const candidates: Array<{ offset: LisbonOffset; offsetMinutes: number; label: string }> = [
    { offset: '+01:00', offsetMinutes: 60, label: 'Horário de verão (UTC+1)' },
    { offset: '+00:00', offsetMinutes: 0, label: 'Horário de inverno (UTC+0)' },
  ];

  const matches: Array<{ offset: LisbonOffset; label: string; iso: string }> = [];
  for (const candidate of candidates) {
    const utcMs = wallUtcMs - candidate.offsetMinutes * 60_000;
    const p = lisbonParts(utcMs);
    if (
      p.year === year &&
      p.month === month &&
      p.day === day &&
      p.hour === hour &&
      p.minute === minute
    ) {
      matches.push({
        offset: candidate.offset,
        label: candidate.label,
        iso: new Date(utcMs).toISOString(),
      });
    }
  }

  if (matches.length === 0) return { ok: false, reason: 'nonexistent' };
  if (matches.length === 1) return { ok: true, iso: matches[0].iso, offset: matches[0].offset };

  if (preferredOffset) {
    const chosen = matches.find(m => m.offset === preferredOffset);
    if (chosen) return { ok: true, iso: chosen.iso, offset: chosen.offset };
  }
  return { ok: false, reason: 'ambiguous', options: matches };
}

/**
 * Formats a UTC ISO timestamp as a `YYYY-MM-DDTHH:mm` value in `Europe/Lisbon`
 * along with its active UTC offset.
 */
export function utcToLisbonInput(iso: string | null | undefined): {
  value: string;
  offset: LisbonOffset;
} | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const p = lisbonParts(ms);
  const value = `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
  const wallUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0, 0);
  const offsetMinutes = Math.round((wallUtcMs - (ms - (ms % 60_000))) / 60_000);
  const offset: LisbonOffset = offsetMinutes === 60 ? '+01:00' : '+00:00';
  return { value, offset };
}
