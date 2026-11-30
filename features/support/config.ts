export const API_BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:3000';
export const STUB_HOST = process.env.STUB_HOST ?? '127.0.0.1';
export const STUB_PORT = Number(process.env.STUB_PORT ?? 4010);
export const CLIENT_TIMEOUT_MS = 15_000;

// ---- API contract (see README) ----
export const LOCATIONS_PATH = '/api/v1/locations';
export const RANKINGS_PATH = '/api/v1/activity-rankings';

export const ACTIVITIES = ['Skiing', 'Surfing', 'Outdoor Sightseeing', 'Indoor Sightseeing'] as const;
export const SUITABILITY_LABELS = ['excellent', 'good', 'fair', 'poor'] as const;
export const FORECAST_DAYS = 7;
