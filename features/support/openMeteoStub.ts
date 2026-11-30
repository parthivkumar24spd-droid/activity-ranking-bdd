import http from 'node:http';
import { URL } from 'node:url';
import { DayWeather, Place } from './types';
import { FORECAST_START, dateRange } from './fixtures';
import { STUB_HOST, STUB_PORT } from './config';

export type Endpoint = 'geocoding' | 'forecast' | 'marine';
export type FailureMode = 'error' | 'rate_limited' | 'malformed' | 'slow';
export interface RecordedRequest { endpoint: Endpoint; params: Record<string, string> }

const PATHS: Record<string, Endpoint> = {
  '/geocoding/v1/search': 'geocoding',
  '/forecast/v1/forecast': 'forecast',
  '/marine/v1/marine': 'marine'
};
const COORD_TOLERANCE = 0.05; // the API may round coordinates

/**
 * Local stand-in for Open-Meteo (geocoding, forecast and marine APIs).
 * The API under test must be pointed at it via OPEN_METEO_*_URL env vars.
 * Response shapes follow the real Open-Meteo JSON (snake_case, `results` omitted when empty).
 */
export class OpenMeteoStub {
  private server?: http.Server;
  private entries: { place: Place; week: DayWeather[] }[] = [];
  private failures = new Map<Endpoint, FailureMode>();
  readonly slowDelayMs = 8000;
  requests: RecordedRequest[] = [];

  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => this.handle(req, res));
      this.server.once('error', reject);
      this.server.listen(STUB_PORT, STUB_HOST, () => resolve());
    });
  }

  stop(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.server) return resolve();
      this.server.closeAllConnections?.();
      this.server.close(() => resolve());
    });
  }

  reset(): void {
    this.entries = [];
    this.failures.clear();
    this.requests = [];
  }

  addPlace(place: Place, week: DayWeather[]): void { this.entries.push({ place, week }); }

  findPlace(label: string): Place {
    const [name, admin1] = label.split(',').map((s) => s.trim());
    const hit = this.entries.find(({ place }) =>
      place.name.toLowerCase() === name.toLowerCase() && (!admin1 || place.admin1?.toLowerCase() === admin1.toLowerCase()));
    if (!hit) throw new Error(`Test setup error: "${label}" is not in the stub gazetteer`);
    return hit.place;
  }

  setWeek(place: Place, week: DayWeather[]): void {
    const e = this.entries.find((x) => x.place.id === place.id);
    if (!e) throw new Error(`Test setup error: place ${place.name} not registered`);
    e.week = week;
  }

  getWeek(place: Place): DayWeather[] {
    const e = this.entries.find((x) => x.place.id === place.id);
    if (!e) throw new Error(`Test setup error: place ${place.name} not registered`);
    return e.week;
  }

  fail(endpoint: Endpoint, mode: FailureMode): void { this.failures.set(endpoint, mode); }
  requestsTo(endpoint: Endpoint): RecordedRequest[] { return this.requests.filter((r) => r.endpoint === endpoint); }

  // ---- internals ----
  private handle(req: http.IncomingMessage, res: http.ServerResponse): void {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    const endpoint = PATHS[url.pathname];
    if (!endpoint) return send(res, 404, { error: true, reason: `stub: unknown path ${url.pathname}` });
    const params = Object.fromEntries(url.searchParams.entries());
    this.requests.push({ endpoint, params });

    const mode = this.failures.get(endpoint);
    if (mode === 'error') return send(res, 500, { error: true, reason: 'stub: internal error' });
    if (mode === 'rate_limited') return send(res, 429, { error: true, reason: 'stub: rate limited' }, { 'Retry-After': '60' });
    if (mode === 'malformed') return send(res, 200, { unexpected: 'shape' });
    if (mode === 'slow') { setTimeout(() => this.serve(endpoint, params, res), this.slowDelayMs); return; }
    this.serve(endpoint, params, res);
  }

  private serve(endpoint: Endpoint, p: Record<string, string>, res: http.ServerResponse): void {
    if (res.writableEnded || res.destroyed) return;
    if (endpoint === 'geocoding') {
      const q = (p.name ?? '').normalize('NFC').toLowerCase();
      const count = Number(p.count ?? 10);
      const results = this.entries
        .map((e) => e.place)
        .filter((pl) => pl.name.normalize('NFC').toLowerCase().startsWith(q))
        .slice(0, count)
        .map((pl) => ({
          id: pl.id, name: pl.name, latitude: pl.latitude, longitude: pl.longitude,
          country: pl.country, country_code: pl.countryCode, admin1: pl.admin1, timezone: pl.timezone
        }));
      return send(res, 200, results.length ? { results, generationtime_ms: 0.5 } : { generationtime_ms: 0.5 });
    }
    const lat = Number(p.latitude), lon = Number(p.longitude);
    const hit = this.entries.find(({ place }) =>
      Math.abs(place.latitude - lat) < COORD_TOLERANCE && Math.abs(place.longitude - lon) < COORD_TOLERANCE);
    if (!hit) return send(res, 400, { error: true, reason: `stub: no weather registered for ${lat},${lon}` });
    const time = dateRange(FORECAST_START, 7);
    if (endpoint === 'forecast') {
      return send(res, 200, {
        latitude: lat, longitude: lon, timezone: hit.place.timezone ?? 'GMT',
        daily_units: { temperature_2m_max: '°C', precipitation_sum: 'mm', snowfall_sum: 'cm', wind_speed_10m_max: 'km/h' },
        daily: {
          time,
          weather_code: hit.week.map((d) => d.weatherCode),
          temperature_2m_max: hit.week.map((d) => d.tmax),
          temperature_2m_min: hit.week.map((d) => d.tmin),
          precipitation_sum: hit.week.map((d) => d.precip),
          snowfall_sum: hit.week.map((d) => d.snowfall),
          wind_speed_10m_max: hit.week.map((d) => d.windMax)
        }
      });
    }
    return send(res, 200, { latitude: lat, longitude: lon, daily: { time, wave_height_max: hit.week.map((d) => d.waveHeight) } });
  }
}

function send(res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

export const stub = new OpenMeteoStub();
