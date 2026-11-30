import { World, IWorldOptions, setWorldConstructor, setDefaultTimeout } from '@cucumber/cucumber';
import { ApiResponse } from './apiClient';

setDefaultTimeout(25_000);

export class ApiWorld extends World {
  response?: ApiResponse;
  /** Responses keyed by the city/label requested, for comparison scenarios. */
  responses = new Map<string, ApiResponse>();

  constructor(options: IWorldOptions) { super(options); }

  get res(): ApiResponse {
    if (!this.response) throw new Error('No API call has been made in this scenario');
    return this.response;
  }

  get json(): any {
    if (this.res.json === undefined) {
      throw new Error(`Response body is not JSON (HTTP ${this.res.status}): ${this.res.text.slice(0, 200)}`);
    }
    return this.res.json;
  }
}
setWorldConstructor(ApiWorld);
