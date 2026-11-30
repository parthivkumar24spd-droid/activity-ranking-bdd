import { API_BASE_URL, CLIENT_TIMEOUT_MS } from './config';

export interface ApiResponse {
  status: number;
  headers: Headers;
  text: string;
  json?: any;
  durationMs: number;
}

export async function get(path: string, query: Record<string, string | undefined> = {}): Promise<ApiResponse> {
  const url = new URL(path, API_BASE_URL);
  for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, v);
  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS) });
  } catch (e) {
    // The expected "red" state while no implementation exists.
    throw new Error(`API not reachable: GET ${url.toString()} -> ${(e as Error).message}`);
  }
  const text = await res.text();
  let json: any;
  try { json = JSON.parse(text); } catch { /* non-JSON body */ }
  return { status: res.status, headers: res.headers, text, json, durationMs: Date.now() - started };
}
