import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addUniqueAlert,
  buildAlertScript,
  buildBossMorningGreeting,
  buildMorningScripts,
  buildOfflineReply,
  buildOpenRouterFallbackChain,
  buildWorkspaceBriefingSummary,
  createBriefingLog,
  createTask,
  extractOpenRouterReply,
  findDueAlerts,
  formatCountdown,
  formatDueTime,
  formatDuration,
  formatGeoPlaceName,
  formatLiveClock,
  formatOpenRouterError,
  generateBatScript,
  generatePs1Script,
  getFirstOpenNextMove,
  getLocalDateKey,
  getOpenTasks,
  getTimeOfDayGreeting,
  getWeatherInfo,
  isInMorningAutoWindow,
  mergeSystemIntoUserMessages,
  reorderItems,
  shouldTriggerAutoMorningGreet,
} from './jarvisLogic';

test('getWeatherInfo maps known WMO codes and falls back cleanly', () => {
  assert.deepEqual(getWeatherInfo(1), { description: 'Mostly clear', iconKind: 'partly' });
  assert.deepEqual(getWeatherInfo(95), { description: 'Thunderstorms', iconKind: 'storm' });
  assert.deepEqual(getWeatherInfo(999), { description: 'A changing sky', iconKind: 'cloud' });
});

test('task creation, filtering, and first next move preview', () => {
  const t1 = createTask('Prepare slides', 'todo', '08:30');
  const t2 = createTask('Sync Claude summary', 'next_move', '10:15', 'claude');
  const t3 = { ...createTask('Old move', 'next_move'), done: true };

  assert.equal(t1.done, false);
  assert.equal(t1.dueTime, '08:30');
  assert.equal(getOpenTasks([t1, t2, t3]).length, 2);
  assert.equal(getFirstOpenNextMove([t3, t1, t2])?.text, 'Sync Claude summary');
  assert.equal(formatDueTime('14:05'), '2:05 PM');
});

test('5:00 AM - 9:00 AM automatic morning window and daily deduplication rules', () => {
  assert.equal(isInMorningAutoWindow(new Date(2026, 11, 15, 4, 59, 59)), false);
  assert.equal(isInMorningAutoWindow(new Date(2026, 11, 15, 5, 0, 0)), true);
  assert.equal(isInMorningAutoWindow(new Date(2026, 11, 15, 7, 30, 0)), true);
  assert.equal(isInMorningAutoWindow(new Date(2026, 11, 15, 8, 59, 59)), true);
  assert.equal(isInMorningAutoWindow(new Date(2026, 11, 15, 9, 0, 0)), false);
  assert.equal(isInMorningAutoWindow(new Date(2026, 11, 15, 15, 15, 0)), false);

  const morning = new Date(2026, 11, 15, 6, 45, 0);
  const afternoon = new Date(2026, 11, 15, 14, 10, 0);
  const evening = new Date(2026, 11, 15, 19, 20, 0);
  const todayKey = getLocalDateKey(morning);

  assert.equal(todayKey, '2026-12-15');
  assert.equal(shouldTriggerAutoMorningGreet(morning, '', true), true);
  assert.equal(shouldTriggerAutoMorningGreet(morning, '2026-12-14', true), true);
  assert.equal(shouldTriggerAutoMorningGreet(morning, todayKey, true), false);
  assert.equal(shouldTriggerAutoMorningGreet(morning, '', false), false);
  assert.equal(shouldTriggerAutoMorningGreet(afternoon, '', true), false);

  assert.equal(getTimeOfDayGreeting(morning), 'Good morning');
  assert.equal(getTimeOfDayGreeting(afternoon), 'Good afternoon');
  assert.equal(getTimeOfDayGreeting(evening), 'Good evening');
  assert.match(formatLiveClock(morning, false), /6:45 AM/);
});

test('buildBossMorningGreeting and buildMorningScripts speak natural English for Boss', () => {
  const morning = new Date(2026, 11, 15, 7, 15, 0);
  const tasks = [createTask('Finish PR review', 'todo'), createTask('Prompt ChatGPT for outline', 'next_move')];
  const tracks = [{ name: 'Morning Lo-Fi' }];

  const autoGreeting = buildBossMorningGreeting(
    morning,
    { temp: 26, description: 'Mostly clear', place: 'Guntur, India' },
    tasks
  );
  assert.match(autoGreeting, /Hi Boss, good morning!/i);
  assert.match(autoGreeting, /7:15 AM/);
  assert.match(autoGreeting, /26 degrees/);
  assert.match(autoGreeting, /Have a nice day/i);

  const [step1, step2, step3] = buildMorningScripts(
    { temp: 26, description: 'Mostly clear', place: 'Guntur, India' },
    tasks,
    tracks,
    0,
    morning
  );

  assert.match(step1, /Hi Boss, good morning!/i);
  assert.match(step1, /26 degrees/);
  assert.match(step1, /Guntur, India/);
  assert.match(step2, /Finish PR review/);
  assert.match(step2, /Prompt ChatGPT for outline/);
  assert.match(step3, /Morning Lo-Fi/);
});

test('reorderItems moves tracks without mutating original array', () => {
  const original = ['A', 'B', 'C'];
  const moved = reorderItems(original, 2, 0);
  assert.deepEqual(moved, ['C', 'A', 'B']);
  assert.deepEqual(original, ['A', 'B', 'C']);
});

test('formatDuration handles valid and invalid durations', () => {
  assert.equal(formatDuration(185), '3:05');
  assert.equal(formatDuration(0), 'Audio track');
  assert.equal(formatDuration(Number.NaN), 'Audio track');
});

test('alert deduplication, sorting, and trigger matching', () => {
  const r1 = addUniqueAlert([], '09:00');
  assert.equal(r1.added, true);
  const r2 = addUniqueAlert(r1.alerts, '07:30');
  assert.equal(r2.added, true);
  assert.deepEqual(
    r2.alerts.map((a) => a.time),
    ['07:30', '09:00']
  );
  const dup = addUniqueAlert(r2.alerts, '07:30');
  assert.equal(dup.added, false);

  const now = new Date(2026, 11, 15, 7, 30, 0);
  const due = findDueAlerts(r2.alerts, now);
  assert.equal(due.length, 1);
  assert.equal(due[0].time, '07:30');

  const alreadyRan = r2.alerts.map((a) => (a.time === '07:30' ? { ...a, lastRun: now.toDateString() } : a));
  assert.equal(findDueAlerts(alreadyRan, now).length, 0);
});

test('offline reply, alert script, log creation, and Windows startup script generation', () => {
  const reply = buildOfflineReply(
    'What next?',
    { temp: 27, description: 'Clear skies', place: 'Hyderabad, India' },
    [createTask('Ship Jarvis PC', 'next_move')]
  );
  assert.match(reply, /Boss/);
  assert.match(reply, /Ship Jarvis PC/);

  const alertScript = buildAlertScript(
    new Date(2026, 11, 15, 14, 0, 0),
    { temp: 30, description: 'Mostly clear', place: 'Guntur, India' },
    []
  );
  assert.match(alertScript, /Hi Boss, good afternoon!/i);

  const log = createBriefingLog('Morning briefing', 'A'.repeat(120));
  assert.ok(log.preview.endsWith('…'));

  const bat = generateBatScript('https://jarvis.example.com');
  assert.match(bat, /set "JARVIS_URL=https:\/\/jarvis\.example\.com"/);
  assert.match(bat, /--autoplay-policy=no-user-gesture-required/);

  const ps1 = generatePs1Script('https://jarvis.example.com');
  assert.match(ps1, /\$JarvisUrl = "https:\/\/jarvis\.example\.com"/);
  assert.match(ps1, /--autoplay-policy=no-user-gesture-required/);
});

test('OpenRouter fallback chain, system merge, reply extraction, and error diagnostics', () => {
  assert.deepEqual(buildOpenRouterFallbackChain('google/gemma-4-31b-it:free'), [
    'google/gemma-4-31b-it:free',
    'google/gemma-4-26b-a4b-it:free',
    'meta/muse-ember-1.1:free',
    'openrouter/free',
  ]);
  assert.deepEqual(buildOpenRouterFallbackChain('openrouter/free'), [
    'openrouter/free',
    'google/gemma-4-26b-a4b-it:free',
    'meta/muse-ember-1.1:free',
  ]);

  const merged = mergeSystemIntoUserMessages([
    { role: 'system', content: 'Speak Tenglish.' },
    { role: 'user', content: 'Hi Jarvis' },
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].role, 'user');
  assert.match(merged[0].content, /Speak Tenglish\./);
  assert.match(merged[0].content, /Hi Jarvis/);

  assert.equal(
    extractOpenRouterReply({
      choices: [{ message: { content: '<think>planning</think>Good morning Anji!' } }],
    }),
    'Good morning Anji!'
  );
  assert.equal(
    extractOpenRouterReply({
      choices: [{ message: { content: [{ type: 'text', text: 'Namaste' }, { type: 'text', text: 'Anji!' }] } }],
    }),
    'Namaste Anji!'
  );
  assert.equal(
    extractOpenRouterReply({ choices: [{ message: { content: '' } }] }),
    ''
  );

  assert.match(
    formatOpenRouterError(404, 'No endpoints found matching your data policy'),
    /openrouter\.ai\/settings\/privacy/
  );
  assert.match(formatOpenRouterError(401, 'User not found'), /Invalid OpenRouter API key/);
  assert.equal(
    formatGeoPlaceName({ name: 'Vijayawada', admin1: 'Andhra Pradesh', country: 'India' }),
    'Vijayawada, Andhra Pradesh, India'
  );
  assert.equal(
    formatGeoPlaceName({ name: 'Singapore', admin1: 'Singapore', country: 'Singapore' }),
    'Singapore'
  );
});

test('formatCountdown and Google Calendar / Gmail briefing summary builder', () => {
  assert.equal(formatCountdown(1500), '25:00');
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(-10), '00:00');

  const summary = buildWorkspaceBriefingSummary(
    [
      {
        summary: 'Design Sync',
        startIso: new Date(2026, 11, 15, 10, 30, 0).toISOString(),
        isAllDay: false,
      },
    ],
    [{ from: 'Priya', subject: 'Updated launch checklist' }]
  );
  assert.match(summary, /1 event/);
  assert.match(summary, /Design Sync/);
  assert.match(summary, /1 unread inbox message/);
  assert.match(summary, /Updated launch checklist/);
  assert.equal(buildWorkspaceBriefingSummary([], []), '');
});


