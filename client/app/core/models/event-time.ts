export const siteTimeZones = ['UTC', ...Intl.supportedValuesOf('timeZone')];

export function hasExplicitOffset(value: string): boolean {
  return /(?:Z|[+-]\d\d:\d\d)$/i.test(value);
}

// Match a site wall clock against the offsets on either side of the date.
// A skipped hour has no match, a repeated hour has two. Neither is a unique instant.
export function resolveEventTime(value: string, timeZone: string): number | null {
  if (!value) return null;
  const explicit = hasExplicitOffset(value);
  const instant = Date.parse(explicit ? value : value + 'Z');
  if (!Number.isFinite(instant)) return null;
  if (explicit) return instant;
  if (!timeZone) return null;
  try {
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      timeZoneName: 'longOffset',
    });
    function offsetAt(ms: number) {
      const offset = clock.formatToParts(ms).find((part) => part.type === 'timeZoneName')?.value;
      if (offset === 'GMT') return 0;
      const match = /^GMT([+-])(\d\d):(\d\d)$/.exec(offset ?? '');
      if (!match) return NaN;
      return (match[1] === '-' ? -1 : 1) * (+match[2] * 60 + +match[3]) * 60000;
    }
    const day = 86400000;
    const offsets = new Set([offsetAt(instant - day), offsetAt(instant), offsetAt(instant + day)]);
    const matches = [...offsets].filter((offset) => offsetAt(instant - offset) === offset);
    return matches.length === 1 ? instant - matches[0] : null;
  } catch {
    return null;
  }
}
