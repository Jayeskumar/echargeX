import type { GeoPoint } from '@echargex/shared';

export interface KnownCity {
  name: string;
  center: GeoPoint;
  aliases?: string[];
}

/** Major Indian EV hubs (city centres). Used for quick suggestions and to resolve city-name searches. */
export const KNOWN_CITIES: readonly KnownCity[] = [
  { name: 'Bengaluru', center: { lat: 12.9716, lng: 77.5946 }, aliases: ['bangalore', 'blr'] },
  { name: 'Mumbai', center: { lat: 19.076, lng: 72.8777 }, aliases: ['bombay', 'navi mumbai'] },
  { name: 'Delhi', center: { lat: 28.6139, lng: 77.209 }, aliases: ['new delhi', 'delhi ncr', 'ncr'] },
  { name: 'Chennai', center: { lat: 13.0827, lng: 80.2707 }, aliases: ['madras'] },
  { name: 'Pune', center: { lat: 18.5204, lng: 73.8567 }, aliases: ['poona'] },
  { name: 'Hyderabad', center: { lat: 17.385, lng: 78.4867 }, aliases: ['secunderabad'] },
  { name: 'Kochi', center: { lat: 9.9312, lng: 76.2673 }, aliases: ['cochin', 'ernakulam'] },
  { name: 'Ahmedabad', center: { lat: 23.0225, lng: 72.5714 } },
  { name: 'Jaipur', center: { lat: 26.9124, lng: 75.7873 } },
  { name: 'Gurugram', center: { lat: 28.4595, lng: 77.0266 }, aliases: ['gurgaon'] },
  { name: 'Noida', center: { lat: 28.5355, lng: 77.391 } },
  { name: 'Kolkata', center: { lat: 22.5726, lng: 88.3639 }, aliases: ['calcutta'] },
  { name: 'Mysuru', center: { lat: 12.2958, lng: 76.6394 }, aliases: ['mysore'] },
  { name: 'Coimbatore', center: { lat: 11.0168, lng: 76.9558 } },
  { name: 'Chandigarh', center: { lat: 30.7333, lng: 76.7794 } },
];

/** Returns the city whose name/alias exactly matches the query (case/space-insensitive). */
export function resolveCity(query: string): KnownCity | null {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return null;
  return KNOWN_CITIES.find((c) => c.name.toLowerCase() === q || c.aliases?.includes(q)) ?? null;
}
