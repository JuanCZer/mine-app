import { resolveEventTime } from './event-time';

describe('site time', () => {
  it('uses the selected IANA zone without guessing a zone for local historical values', () => {
    expect(resolveEventTime('2026-09-20T10:30', 'America/Monterrey')).toBe(
      Date.UTC(2026, 8, 20, 16, 30),
    );
    expect(resolveEventTime('2026-09-20T10:30', '')).toBeNull();
    expect(resolveEventTime('2026-09-20T10:30-06:00', '')).toBe(Date.UTC(2026, 8, 20, 16, 30));
    expect(resolveEventTime('2026-09-20T16:30Z', 'America/Monterrey')).toBe(
      Date.UTC(2026, 8, 20, 16, 30),
    );
    expect(resolveEventTime('2026-09-20T10:30', 'Bad/Zone')).toBeNull();
  });
  it('requires disambiguation at both daylight saving transitions', () => {
    expect(resolveEventTime('2026-03-08T02:30', 'America/New_York')).toBeNull();
    expect(resolveEventTime('2026-11-01T01:30', 'America/New_York')).toBeNull();
    expect(resolveEventTime('2026-11-01T02:30', 'America/New_York')).toBe(
      Date.UTC(2026, 10, 1, 7, 30),
    );
  });
});
