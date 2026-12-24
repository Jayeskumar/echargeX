/**
 * EVSE id generation (OCPI 2.2.1 §8.4.2 eMI3-style): `<country>*<party>*E<location>*<n>`,
 * e.g. `IN*VLT*E3F9A21B0*2`. Location segment = first 8 hex chars of the station UUID.
 */
export function evsePrefix(ocpiPartyId: string | null | undefined, country: string): string {
  if (ocpiPartyId && /^[A-Z]{2}\*[A-Z0-9]{3}$/.test(ocpiPartyId)) return ocpiPartyId;
  return `${country.toUpperCase()}*ECX`;
}

export function generateEvseIds(prefix: string, stationId: string, count: number, taken: Set<string>): string[] {
  const location = `E${stationId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const out: string[] = [];
  let n = 1;
  while (out.length < count) {
    const candidate = `${prefix}*${location}*${n}`;
    if (!taken.has(candidate)) {
      out.push(candidate);
      taken.add(candidate);
    }
    n++;
  }
  return out;
}
