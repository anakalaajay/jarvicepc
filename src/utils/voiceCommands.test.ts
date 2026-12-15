import test from 'node:test';
import assert from 'node:assert/strict';
import { extractCommandAfterWakeWord, parseVoiceCommand } from './voiceCommands';

test('ignores ambient speech without Hey Jarvis wake word when requireWakeWord is true', () => {
  assert.equal(extractCommandAfterWakeWord('Let us talk about tomorrow'), null);
  assert.equal(parseVoiceCommand('play music', { requireWakeWord: true }), null);
});

test('parses Hey Jarvis add task and next move voice commands', () => {
  assert.deepEqual(parseVoiceCommand('Hey Jarvis, add finish proposal to my list'), {
    type: 'add_task',
    text: 'finish proposal',
    category: 'todo',
  });

  assert.deepEqual(parseVoiceCommand('Jarvis add next move review investor deck'), {
    type: 'add_task',
    text: 'review investor deck',
    category: 'next_move',
  });
});

test('parses Hey Jarvis music, focus timer, agenda, and navigation commands', () => {
  assert.deepEqual(parseVoiceCommand('Hey Jarvis play my playlist'), { type: 'play_music' });
  assert.deepEqual(parseVoiceCommand('Hey Jarvis pause music'), { type: 'pause_music' });
  assert.deepEqual(parseVoiceCommand('Hey Jarvis next song'), { type: 'next_track' });
  assert.deepEqual(parseVoiceCommand('Hey Jarvis start 45 minute focus timer'), {
    type: 'start_focus',
    durationMin: 45,
  });
  assert.deepEqual(parseVoiceCommand('Hey Jarvis what is on my schedule today?'), {
    type: 'read_agenda',
  });
  assert.deepEqual(parseVoiceCommand('Hey Jarvis open settings'), {
    type: 'navigate',
    view: 'settings',
  });
  assert.deepEqual(parseVoiceCommand('Hey Jarvis start night review'), {
    type: 'open_night_review',
  });
});

test('routes general Hey Jarvis questions to Ask Jarvis and works without wake word in manual mode', () => {
  assert.deepEqual(parseVoiceCommand('Hey Jarvis how do I improve sleep quality?'), {
    type: 'ask_jarvis',
    question: 'how do I improve sleep quality?',
  });
  assert.deepEqual(parseVoiceCommand('start 25 minute focus session', { requireWakeWord: false }), {
    type: 'start_focus',
    durationMin: 25,
  });
});
