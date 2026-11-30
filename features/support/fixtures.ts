import { DayWeather, Place } from './types';

/** Fixed start date: the API must mirror the dates Open-Meteo returns, not "today". */
export const FORECAST_START = '2030-01-15';

export const PROFILES: Record<string, DayWeather> = {
  heavy_snow: { tmax: -3, tmin: -9, precip: 12, snowfall: 15, windMax: 15, weatherCode: 75, waveHeight: null },
  light_snow: { tmax: -2, tmin: -6, precip: 2, snowfall: 2, windMax: 10, weatherCode: 71, waveHeight: null },
  clear_warm: { tmax: 22, tmin: 14, precip: 0, snowfall: 0, windMax: 10, weatherCode: 0, waveHeight: null },
  storm: { tmax: 14, tmin: 10, precip: 30, snowfall: 0, windMax: 70, weatherCode: 95, waveHeight: null },
  big_surf: { tmax: 24, tmin: 18, precip: 0, snowfall: 0, windMax: 12, weatherCode: 1, waveHeight: 2.5 },
  flat_sea: { tmax: 24, tmin: 18, precip: 0, snowfall: 0, windMax: 8, weatherCode: 0, waveHeight: 0.2 }
};

export function profile(name: string): DayWeather {
  const p = PROFILES[name];
  if (!p) throw new Error(`Unknown weather profile "${name}". Known: ${Object.keys(PROFILES).join(', ')}`);
  return { ...p };
}

export function buildWeek(name: string): DayWeather[] {
  return Array.from({ length: 7 }, () => profile(name));
}

export function dateRange(start: string, n: number): string[] {
  const d = new Date(`${start}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(d);
    x.setUTCDate(d.getUTCDate() + i);
    return x.toISOString().slice(0, 10);
  });
}

/** Order matters: Open-Meteo returns the most relevant match first. */
export const GAZETTEER: Place[] = [
  { id: 2643743, name: 'London', admin1: 'England', country: 'United Kingdom', countryCode: 'GB', latitude: 51.50853, longitude: -0.12574, timezone: 'Europe/London' },
  { id: 6058560, name: 'London', admin1: 'Ontario', country: 'Canada', countryCode: 'CA', latitude: 42.98339, longitude: -81.23304, timezone: 'America/Toronto' },
  { id: 3458449, name: 'Londrina', admin1: 'Paraná', country: 'Brazil', countryCode: 'BR', latitude: -23.31028, longitude: -51.16278, timezone: 'America/Sao_Paulo' },
  { id: 2267057, name: 'Lisbon', admin1: 'Lisbon', country: 'Portugal', countryCode: 'PT', latitude: 38.71667, longitude: -9.13333, timezone: 'Europe/Lisbon' },
  { id: 2656947, name: 'Newquay', admin1: 'England', country: 'United Kingdom', countryCode: 'GB', latitude: 50.41667, longitude: -5.08333, timezone: 'Europe/London' },
  { id: 2657896, name: 'Zürich', admin1: 'Zurich', country: 'Switzerland', countryCode: 'CH', latitude: 47.36667, longitude: 8.55, timezone: 'Europe/Zurich' },
  { id: 2657727, name: 'Zermatt', admin1: 'Valais', country: 'Switzerland', countryCode: 'CH', latitude: 46.02073, longitude: 7.74913, timezone: 'Europe/Zurich' },
  { id: 6180550, name: 'Whistler', admin1: 'British Columbia', country: 'Canada', countryCode: 'CA', latitude: 50.11632, longitude: -122.9574, timezone: 'America/Vancouver' }
];
