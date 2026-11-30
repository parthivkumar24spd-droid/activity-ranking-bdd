import { Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { ACTIVITIES, FORECAST_DAYS, SUITABILITY_LABELS } from '../support/config';
import { FORECAST_START, dateRange } from '../support/fixtures';
import { stub } from '../support/openMeteoStub';
import { ApiWorld } from '../support/world';

const days = (w: ApiWorld): any[] => {
  const d = w.json?.days;
  assert.ok(Array.isArray(d), 'body.days must be an array');
  return d;
};
const rankingsOf = (day: any): any[] => {
  assert.ok(Array.isArray(day.rankings), `day ${day.date} must have a rankings array`);
  return day.rankings;
};
const entry = (day: any, activity: string): any => {
  const e = rankingsOf(day).find((r) => r.activity === activity);
  assert.ok(e, `no "${activity}" entry on ${day.date}`);
  return e;
};
const eachEntry = (w: ApiWorld, fn: (e: any, day: any) => void) => {
  for (const d of days(w)) for (const e of rankingsOf(d)) fn(e, d);
};
const reasoningText = (e: any): string => (Array.isArray(e.reasoning) ? e.reasoning.join(' ') : String(e.reasoning ?? ''));

// ---------- structure ----------

Then('the response contains {int} forecast days', function (this: ApiWorld, n: number) {
  assert.equal(days(this).length, n);
});

Then('the forecast days are consecutive dates starting {string}', function (this: ApiWorld, start: string) {
  assert.equal(start, FORECAST_START, 'feature/fixture mismatch');
  assert.deepEqual(days(this).map((d) => d.date), dateRange(start, FORECAST_DAYS));
});

Then('the response location is {string}', function (this: ApiWorld, label: string) {
  const expected = stub.findPlace(label);
  const loc = this.json?.location;
  assert.ok(loc, 'body.location missing');
  assert.equal(loc.id, expected.id);
  assert.equal(loc.name, expected.name);
  assert.equal(loc.admin1, expected.admin1);
  assert.equal(loc.countryCode, expected.countryCode);
});

Then('every day lists the four activities exactly once', function (this: ApiWorld) {
  for (const d of days(this)) {
    assert.deepEqual(rankingsOf(d).map((r) => r.activity).sort(), [...ACTIVITIES].sort(), `activities on ${d.date}`);
  }
});

Then('every day ranks the activities 1 to 4 without ties in rank', function (this: ApiWorld) {
  for (const d of days(this)) assert.deepEqual(rankingsOf(d).map((r) => r.rank).sort(), [1, 2, 3, 4], `ranks on ${d.date}`);
});

Then('on every day the rank order matches descending score', function (this: ApiWorld) {
  for (const d of days(this)) {
    const byRank = [...rankingsOf(d)].sort((a, b) => a.rank - b.rank);
    for (let i = 1; i < byRank.length; i++) {
      assert.ok(byRank[i - 1].score >= byRank[i].score, `${d.date}: rank ${byRank[i - 1].rank} scores lower than rank ${byRank[i].rank}`);
    }
  }
});

Then('every day names its best activity as the rank 1 activity', function (this: ApiWorld) {
  for (const d of days(this)) {
    const top = rankingsOf(d).find((r) => r.rank === 1);
    assert.equal(d.bestActivity, top?.activity, `bestActivity on ${d.date}`);
  }
});

Then('every ranking has a numeric score between 0 and 100', function (this: ApiWorld) {
  eachEntry(this, (e, d) => assert.ok(typeof e.score === 'number' && e.score >= 0 && e.score <= 100, `${d.date} ${e.activity} score=${e.score}`));
});

Then('every ranking has a suitability label of excellent, good, fair or poor', function (this: ApiWorld) {
  eachEntry(this, (e, d) => assert.ok((SUITABILITY_LABELS as readonly string[]).includes(e.suitability), `${d.date} ${e.activity} suitability=${e.suitability}`));
});

Then('suitability labels are consistent with scores', function (this: ApiWorld) {
  // Contract: excellent >= 75 > good >= 50 > fair >= 25 > poor
  const band = (s: number) => (s >= 75 ? 'excellent' : s >= 50 ? 'good' : s >= 25 ? 'fair' : 'poor');
  eachEntry(this, (e, d) => assert.equal(e.suitability, band(e.score), `${d.date} ${e.activity}: score ${e.score} vs ${e.suitability}`));
});

Then('every ranking has at least one non-empty reasoning string', function (this: ApiWorld) {
  eachEntry(this, (e, d) => {
    assert.ok(Array.isArray(e.reasoning) && e.reasoning.length > 0, `${d.date} ${e.activity}: reasoning must be a non-empty array`);
    for (const r of e.reasoning) assert.ok(typeof r === 'string' && r.trim().length > 0 && r.length <= 200, `${d.date} ${e.activity}: bad reasoning "${r}"`);
  });
});

Then("each day's weather summary matches the Open-Meteo forecast for {string}", function (this: ApiWorld, label: string) {
  const week = stub.getWeek(stub.findPlace(label));
  days(this).forEach((d, i) => {
    const w = d.weather, u = week[i];
    assert.ok(w, `day ${d.date} missing weather`);
    assert.equal(w.temperatureMaxC, u.tmax);
    assert.equal(w.temperatureMinC, u.tmin);
    assert.equal(w.precipitationMm, u.precip);
    assert.equal(w.snowfallCm, u.snowfall);
    assert.equal(w.windSpeedMaxKmh, u.windMax);
    assert.equal(w.waveHeightMaxM, u.waveHeight);
  });
});

Then('both responses have identical bodies', function (this: ApiWorld) {
  const [a, b] = [...this.responses.entries()].filter(([k]) => k.includes('#')).map(([, v]) => v);
  assert.ok(a && b, 'two responses expected');
  assert.deepEqual(a.json, b.json);
});

// ---------- ranking behaviour ----------

Then('on every day {string} is ranked {int}', function (this: ApiWorld, activity: string, rank: number) {
  for (const d of days(this)) assert.equal(entry(d, activity).rank, rank, `${d.date}: ${activity}`);
});

Then('on day {int} {string} is ranked {int}', function (this: ApiWorld, day: number, activity: string, rank: number) {
  assert.equal(entry(days(this)[day - 1], activity).rank, rank);
});

Then('on every day {string} ranks above {string}', function (this: ApiWorld, better: string, worse: string) {
  for (const d of days(this)) assert.ok(entry(d, better).rank < entry(d, worse).rank, `${d.date}: ${better} should outrank ${worse}`);
});

Then('on every day {string} has suitability {string}', function (this: ApiWorld, activity: string, label: string) {
  for (const d of days(this)) assert.equal(entry(d, activity).suitability, label, `${d.date}: ${activity}`);
});

Then('on every day {string} has suitability {string} or {string}', function (this: ApiWorld, activity: string, a: string, b: string) {
  for (const d of days(this)) assert.ok([a, b].includes(entry(d, activity).suitability), `${d.date}: ${activity} is ${entry(d, activity).suitability}`);
});

Then('on every day {string} has a score of {int}', function (this: ApiWorld, activity: string, score: number) {
  for (const d of days(this)) assert.equal(entry(d, activity).score, score, `${d.date}: ${activity}`);
});

Then('the reasoning for {string} on every day mentions any of {string}', function (this: ApiWorld, activity: string, alternatives: string) {
  const terms = alternatives.split('|').map((t) => t.toLowerCase());
  for (const d of days(this)) {
    const text = reasoningText(entry(d, activity)).toLowerCase();
    assert.ok(terms.some((t) => text.includes(t)), `${d.date}: reasoning "${text}" mentions none of [${terms.join(', ')}]`);
  }
});

Then('the day {int} {string} score for {string} is higher than for {string}', function (this: ApiWorld, day: number, activity: string, cityA: string, cityB: string) {
  const score = (city: string) => {
    const r = this.responses.get(city);
    assert.ok(r?.json?.days, `no response recorded for ${city}`);
    return entry(r!.json.days[day - 1], activity).score;
  };
  assert.ok(score(cityA) > score(cityB), `${activity}: ${cityA}=${score(cityA)} should exceed ${cityB}=${score(cityB)}`);
});

Then('the response warnings include {string}', function (this: ApiWorld, code: string) {
  assert.ok(Array.isArray(this.json?.warnings) && this.json.warnings.includes(code), `warnings=${JSON.stringify(this.json?.warnings)}`);
});
