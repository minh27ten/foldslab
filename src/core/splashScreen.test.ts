import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSplashSchedule,
  formatSplashBadge,
  initBootSplash,
  SPLASH_TIMING,
} from './splashScreen.ts';

test('computeSplashSchedule returns smooth 1-2s window and compact reduced-motion timing', () => {
  const normal = computeSplashSchedule(false);
  assert.equal(normal.readyAtMs, SPLASH_TIMING.readyAtMs);
  assert.equal(normal.minVisibleMs, SPLASH_TIMING.minVisibleMs);
  assert.equal(normal.fadeOutMs, SPLASH_TIMING.fadeOutMs);
  assert.ok(normal.totalMs >= 1000 && normal.totalMs <= 2000);
  assert.ok(normal.readyAtMs < normal.minVisibleMs);

  const reduced = computeSplashSchedule(true);
  assert.ok(reduced.totalMs <= 250);
  assert.ok(reduced.readyAtMs < reduced.minVisibleMs);
});

test('formatSplashBadge formats clean neutral edition badges', () => {
  assert.equal(formatSplashBadge('0.3.5', false), 'v0.3.5 MINI');
  assert.equal(formatSplashBadge('v0.3.5', true), 'v0.3.5 PRO');
  assert.equal(formatSplashBadge('  ', false), 'v0.0.0 MINI');
});

test('initBootSplash is safe without DOM globals', () => {
  const handle = initBootSplash({ badgeText: 'v0.3.5 MINI' });
  assert.equal(handle.isDismissed(), true);
  handle.dismiss();
  assert.equal(handle.isDismissed(), true);
});
