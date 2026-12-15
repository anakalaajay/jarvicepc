import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addUniqueAlert,
  buildAlertScript,
  buildMorningScripts,
  buildOfflineReply,
  buildOpenRouterFallbackChain,
  createBriefingLog,
  createTask,
  extractOpenRouterReply,
  findDueAlerts,
  formatDueTime,
  formatDuration,
  formatOpenRouterError,
  generateBatScript,
  generatePs1Script,
  getFirstOpenNextMove,
  getOpenTasks,
  getWeatherInfo,
  mergeSystemIntoUserMessages,
  reorderItems,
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

test('buildMorningScripts generates 3 Tenglish steps with weather, tasks, and track', () => {
  const tasks = [createTask('Finish PR review', 'todo'), createTask('Prompt ChatGPT for outline', 'next_move')];
  const tracks = [{ name: 'Morning Lo-Fi' }];
  const [step1, step2, step3] = buildMorningScripts(
    { temp: 26, description: 'Mostly clear', place: 'Guntur, India' },
    tasks,
    tracks,
    0
  );

  assert.match(step1, /Good morning, Anji/i);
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
  assert.match(reply, /Anji/);
  assert.match(reply, /Ship Jarvis PC/);

  const alertScript = buildAlertScript(
    new Date(2026, 11, 15, 14, 0, 0),
    { temp: 30, description: 'Mostly clear', place: 'Guntur, India' },
    []
  );
  assert.match(alertScript, /Good afternoon, Anji/);

  const log = createBriefingLog('Morning routine', 'A'.repeat(120));
  assert.ok(log.preview.endsWith('…'));

  const bat = generateBatScript('https://jarvis.example.com');
  assert.match(bat, /set "JARVIS_URL=https:\/\/jarvis\.example\.com"/);

  const ps1 = generatePs1Script('https://jarvis.example.com');
  assert.match(ps1, /\$JarvisUrl = "https:\/\/jarvis\.example\.com"/);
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
});

