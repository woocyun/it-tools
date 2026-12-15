import { formatOffset, type TimeZone } from './zone';

/** The device's time zone, as the system reports it. */
export function deviceTimeZone(): TimeZone {
  // getTimezoneOffset is in minutes west of UTC, and can have a fraction for old local mean times.
  const offsetAt = (ms: number) => Math.round(-new Date(ms).getTimezoneOffset() * 60);
  let name: string | undefined;
  try {
    name = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    // Fall back to the offset below.
  }
  return { name: name || `UTC${formatOffset(offsetAt(Date.now()))}`, offsetAt };
}
