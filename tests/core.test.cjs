'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../core.js');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };}

test('1. Default 24-seat cafe scenario matches exact Erlang-B, seat-lock share, and RevPASH', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  assert.equal(res.valid, true);
  const c = res.current;

  assert.equal(c.effSeats, 20);
  assert.ok(Math.abs(c.campDemandSeats - 12.0) < 1e-12);
  assert.ok(Math.abs(c.regDemandSeats - 7.2) < 1e-12);
  assert.ok(Math.abs(c.totalDemandSeats - 19.2) < 1e-12);
  assert.ok(Math.abs(c.campSeatLockSharePct - 62.5) < 1e-9);

  // Independent recursive Erlang-B check
  let b = 1;
  for (let k = 1; k <= 20; k++) b = (19.2 * b) / (k + 19.2 * b);
  assert.ok(Math.abs(c.blockProb - b) < 1e-12);
  assert.ok(Math.abs(c.blockPct - 13.8759) < 0.01);

  assert.ok(Math.abs(c.avgMarginPerGuest - 20.0) < 1e-12);
  assert.ok(Math.abs(c.servedPerHour - 16 * (1 - b)) < 1e-12);
  assert.ok(Math.abs(c.netProfitPerHour - (c.servedPerHour * 20 - 180)) < 1e-12);
  assert.ok(c.netProfitPerHour > 90 && c.netProfitPerHour < 100);
  assert.equal(c.status, 'congested');
});

test('2. Breakeven camper share threshold hits exact zero net profit', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  assert.ok(res.maxCampBreakevenPct !== null);
  const atLim = Core.evaluateWindow(Core.DEFAULT_INPUT, { campSharePct: res.maxCampBreakevenPct });
  assert.ok(Math.abs(atLim.netProfitPerHour) < 1e-5);
});

test('3. All three suggestions improve hourly net profit strictly', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  assert.equal(res.suggestions.length, 3);
  for (const s of res.suggestions) {
    const after = Core.evaluateWindow(Core.DEFAULT_INPUT, s.patch);
    assert.ok(after.netProfitPerHour > res.current.netProfitPerHour);
  }
});

test('4. Extreme 100% campers and zero arrival boundary conditions', () => {
  const allCamp = Core.analyze({ ...Core.DEFAULT_INPUT, campSharePct: 100 });
  assert.equal(allCamp.valid, true);
  assert.ok(Math.abs(allCamp.current.campSeatLockSharePct - 100) < 1e-12);
  assert.ok(allCamp.current.netProfitPerHour < 0);
  assert.equal(allCamp.current.status, 'loss');

  const zeroArr = Core.analyze({ ...Core.DEFAULT_INPUT, arrivalPerHour: 0 });
  assert.equal(zeroArr.valid, true);
  assert.equal(zeroArr.current.blockProb, 0);
  assert.equal(zeroArr.current.occTotalSeats, 0);
  assert.equal(zeroArr.current.netProfitPerHour, -180);
});

test('5. Validation rejects out-of-range and non-integer seat inputs', () => {
  assert.equal(Core.analyze({ ...Core.DEFAULT_INPUT, seats: 24.5 }).valid, false);
  assert.equal(Core.analyze({ ...Core.DEFAULT_INPUT, seats: 2 }).valid, false);
  assert.equal(Core.analyze({ ...Core.DEFAULT_INPUT, effPct: 120 }).valid, false);
  assert.equal(Core.analyze({ ...Core.DEFAULT_INPUT, campSharePct: -5 }).valid, false);
  assert.equal(Core.analyze({ ...Core.DEFAULT_INPUT, campStayHours: 0 }).valid, false);
});

test('6. Randomized 300 scenarios crosscheck Little law, Erlang-B bounds, and monotonicity', () => {
  const rng = mulberry32(20261214);
  for (let i = 0; i < 300; i++) {
    const inp = {
      seats: 8 + Math.floor(rng() * 80),
      effPct: 60 + Math.floor(rng() * 41),
      windowHours: 1 + Math.floor(rng() * 8),
      arrivalPerHour: Math.round((2 + rng() * 60) * 10) / 10,
      campSharePct: Math.round(rng() * 1000) / 10,
      campStayHours: Math.round((0.8 + rng() * 5.0) * 10) / 10,
      campMarginYuan: Math.round(rng() * 30),
      regStayHours: Math.round((0.2 + rng() * 1.2) * 100) / 100,
      regMarginYuan: Math.round(10 + rng() * 60),
      fixedCostPerHour: Math.round(50 + rng() * 600)
    };
    const res = Core.analyze(inp);
    assert.equal(res.valid, true);
    const c = res.current;

    assert.ok(c.blockProb >= 0 && c.blockProb < 1);
    assert.ok(c.occTotalSeats <= c.effSeats + 1e-9);
    assert.ok(Math.abs(c.occTotalSeats - c.totalDemandSeats * (1 - c.blockProb)) < 1e-9);
    assert.ok(Math.abs(c.servedPerHour + c.lostPerHour - inp.arrivalPerHour) < 1e-9);
    assert.ok(Math.abs(c.revpash * inp.seats - c.grossProfitPerHour) < 1e-9);
    const longer = Core.evaluateWindow(inp, { campStayHours: inp.campStayHours + 0.5 });
    assert.ok(longer.blockProb >= c.blockProb - 1e-12);
  }
});
