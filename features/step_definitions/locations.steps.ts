import { Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { ApiWorld } from '../support/world';

const label = (r: any) => (r.admin1 ? `${r.name}, ${r.admin1}` : r.name);
const results = (w: ApiWorld): any[] => {
  const r = w.json?.results;
  assert.ok(Array.isArray(r), 'body.results must be an array');
  return r;
};

Then('the location results include {string}', function (this: ApiWorld, expected: string) {
  const labels = results(this).map(label);
  assert.ok(labels.includes(expected), `Expected "${expected}" in [${labels.join('; ')}]`);
});

Then('the location results do not include {string}', function (this: ApiWorld, unexpected: string) {
  const labels = results(this).map(label);
  assert.ok(!labels.includes(unexpected), `Did not expect "${unexpected}" in [${labels.join('; ')}]`);
});

Then('every location result name starts with {string} ignoring case', function (this: ApiWorld, prefix: string) {
  const rs = results(this);
  assert.ok(rs.length > 0, 'expected at least one result');
  for (const r of rs) assert.ok(String(r.name).toLowerCase().startsWith(prefix.toLowerCase()), `${r.name} does not start with ${prefix}`);
});

Then('every location result has id, name, country, countryCode, latitude and longitude', function (this: ApiWorld) {
  const rs = results(this);
  assert.ok(rs.length > 0);
  for (const r of rs) {
    assert.equal(typeof r.id, 'number');
    for (const k of ['name', 'country', 'countryCode']) assert.ok(typeof r[k] === 'string' && r[k].length > 0, `${k} missing`);
    assert.ok(typeof r.latitude === 'number' && r.latitude >= -90 && r.latitude <= 90, 'latitude invalid');
    assert.ok(typeof r.longitude === 'number' && r.longitude >= -180 && r.longitude <= 180, 'longitude invalid');
  }
});

Then('every location result has a displayName including its region and country', function (this: ApiWorld) {
  for (const r of results(this)) {
    assert.ok(typeof r.displayName === 'string', 'displayName missing');
    assert.ok(r.displayName.includes(r.name) && r.displayName.includes(r.country), `bad displayName ${r.displayName}`);
    if (r.admin1) assert.ok(r.displayName.includes(r.admin1), `displayName ${r.displayName} lacks region`);
  }
});

Then('the location results list is empty', function (this: ApiWorld) {
  assert.deepEqual(results(this), []);
});

Then('the location results list has at most {int} entries', function (this: ApiWorld, max: number) {
  const n = results(this).length;
  assert.ok(n > 0 && n <= max, `got ${n} results`);
});
