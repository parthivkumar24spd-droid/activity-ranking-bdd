import { DataTable, Given, Then, When } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { get } from '../support/apiClient';
import { LOCATIONS_PATH, RANKINGS_PATH } from '../support/config';
import { GAZETTEER, buildWeek, profile } from '../support/fixtures';
import { Endpoint, FailureMode, stub } from '../support/openMeteoStub';
import { ApiWorld } from '../support/world';

// ---------- Given: Open-Meteo stub setup ----------

Given('the Open-Meteo gazetteer contains the standard test locations', function () {
  for (const p of GAZETTEER) stub.addPlace(p, buildWeek('clear_warm'));
});

Given('Open-Meteo knows {int} locations named {string}', function (n: number, name: string) {
  for (let i = 0; i < n; i++) {
    stub.addPlace(
      { id: 900000 + i, name, admin1: `Region ${i + 1}`, country: 'United States', countryCode: 'US', latitude: 30 + i * 0.5, longitude: -90 + i * 0.5 },
      buildWeek('clear_warm')
    );
  }
});

Given('the forecast for {string} is {string}', function (label: string, profileName: string) {
  stub.setWeek(stub.findPlace(label), buildWeek(profileName));
});

Given('the forecast for {string} varies by day:', function (label: string, table: DataTable) {
  const place = stub.findPlace(label);
  const week = buildWeek('clear_warm');
  for (const row of table.hashes()) week[Number(row.day) - 1] = profile(row.profile);
  stub.setWeek(place, week);
});

Given('the Open-Meteo {string} endpoint fails with {string}', function (endpoint: string, mode: string) {
  stub.fail(endpoint as Endpoint, mode as FailureMode);
});

// ---------- When ----------

When('I search locations for {string}', async function (this: ApiWorld, query: string) {
  this.response = await get(LOCATIONS_PATH, { query });
});

When('I search locations without a query', async function (this: ApiWorld) {
  this.response = await get(LOCATIONS_PATH);
});

When('I request rankings for city {string}', async function (this: ApiWorld, city: string) {
  this.response = await get(RANKINGS_PATH, { city });
  this.responses.set(city, this.response);
});

When('I request rankings for city {string} again', async function (this: ApiWorld, city: string) {
  this.responses.set(`${city}#1`, this.response!);
  this.response = await get(RANKINGS_PATH, { city });
  this.responses.set(`${city}#2`, this.response);
});

When('I request rankings without a city', async function (this: ApiWorld) {
  this.response = await get(RANKINGS_PATH);
});

When('I request rankings for the location {string}', async function (this: ApiWorld, label: string) {
  const place = stub.findPlace(label);
  this.response = await get(RANKINGS_PATH, { locationId: String(place.id) });
});

When('I request rankings for location id {string}', async function (this: ApiWorld, id: string) {
  this.response = await get(RANKINGS_PATH, { locationId: id });
});

// ---------- Then: generic HTTP / error contract ----------

Then('the response status is {int}', function (this: ApiWorld, status: number) {
  assert.equal(this.res.status, status, `Expected HTTP ${status}, got ${this.res.status}: ${this.res.text.slice(0, 300)}`);
});

Then('the response is JSON', function (this: ApiWorld) {
  assert.match(this.res.headers.get('content-type') ?? '', /application\/json/i);
  assert.notEqual(this.res.json, undefined, 'body must parse as JSON');
});

Then('the error code is {string}', function (this: ApiWorld, code: string) {
  assert.equal(this.json?.error?.code, code);
});

Then('the error message is a non-empty string', function (this: ApiWorld) {
  const m = this.json?.error?.message;
  assert.ok(typeof m === 'string' && m.trim().length > 0, 'error.message must be a non-empty string');
});

Then('the error message does not leak upstream details', function (this: ApiWorld) {
  const m: string = this.json?.error?.message ?? '';
  assert.ok(m.length > 0, 'error.message must be present');
  assert.doesNotMatch(m, /open-meteo|127\.0\.0\.1|localhost|https?:\/\/|stack/i);
});

Then('the response has a Retry-After header', function (this: ApiWorld) {
  assert.ok(this.res.headers.get('retry-after'), 'Retry-After header expected');
});

Then('the API answered in under {int} ms', function (this: ApiWorld, ms: number) {
  assert.ok(this.res.durationMs < ms, `took ${this.res.durationMs} ms`);
});

// ---------- Then: upstream interaction ----------

Then('Open-Meteo was not called', function () {
  assert.equal(stub.requests.length, 0, `Unexpected upstream calls: ${JSON.stringify(stub.requests)}`);
});

Then('Open-Meteo forecast was not called', function () {
  assert.equal(stub.requestsTo('forecast').length, 0);
});

Then('Open-Meteo geocoding was queried for {string}', function (q: string) {
  const calls = stub.requestsTo('geocoding');
  assert.ok(calls.some((c) => c.params.name?.trim().toLowerCase() === q.toLowerCase()), `No geocoding call for "${q}"`);
});

Then('Open-Meteo forecast was requested for {string} for 7 days', function (label: string) {
  const place = stub.findPlace(label);
  const calls = stub.requestsTo('forecast');
  assert.ok(calls.length > 0, 'Open-Meteo forecast was never called');
  const match = calls.find((c) =>
    Math.abs(Number(c.params.latitude) - place.latitude) < 0.05 && Math.abs(Number(c.params.longitude) - place.longitude) < 0.05);
  assert.ok(match, `No forecast call for ${label} (${place.latitude},${place.longitude}); got ${JSON.stringify(calls.map((c) => c.params))}`);
  assert.equal(match!.params.forecast_days, '7', 'forecast_days must be 7');
});
