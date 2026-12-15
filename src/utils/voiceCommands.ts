import type { JarvisView, TaskCategory } from '../types/jarvis';

export type VoiceCommandIntent =
  | { type: 'add_task'; text: string; category: TaskCategory }
  | { type: 'run_briefing' }
  | { type: 'read_agenda' }
  | { type: 'play_music' }
  | { type: 'pause_music' }
  | { type: 'next_track' }
  | { type: 'prev_track' }
  | { type: 'start_focus'; durationMin: number }
  | { type: 'pause_focus' }
  | { type: 'reset_focus' }
  | { type: 'open_night_review' }
  | { type: 'navigate'; view: JarvisView }
  | { type: 'stop_voice' }
  | { type: 'ask_jarvis'; question: string };

const WAKE_WORD_PREFIX_RE =
  /^\s*(?:hey|hi|ok|okay|yo|hello)?\s*,?\s*jarvis\b[\s,.:!?-]*/i;

export function extractCommandAfterWakeWord(transcript: string): string | null {
  const normalized = transcript.trim();
  if (!normalized) return null;
  const match = normalized.match(WAKE_WORD_PREFIX_RE);
  if (!match) {
    // Also detect wake word appearing mid-sentence (e.g. "um hey jarvis play music")
    const midMatch = normalized.match(/\b(?:hey|ok|okay)\s+jarvis\b[\s,.:!?-]*(.*)$/i);
    if (!midMatch) return null;
    return (midMatch[1] || '').trim();
  }
  return normalized.slice(match[0].length).trim();
}

export function parseVoiceCommand(
  rawTranscript: string,
  options: { requireWakeWord?: boolean } = {}
): VoiceCommandIntent | null {
  const requireWakeWord = options.requireWakeWord ?? true;
  let commandText = rawTranscript.trim();
  if (!commandText) return null;

  if (requireWakeWord) {
    const extracted = extractCommandAfterWakeWord(commandText);
    if (extracted === null) return null;
    commandText = extracted;
  } else {
    const stripped = extractCommandAfterWakeWord(commandText);
    if (stripped !== null && stripped.length > 0) {
      commandText = stripped;
    }
  }

  if (!commandText) {
    return { type: 'run_briefing' };
  }

  const lower = commandText.toLowerCase().replace(/[.!?]+$/, '').trim();

  // Stop speaking
  if (/^(stop|quiet|be quiet|silence|stop talking|shut up|mute)$/.test(lower)) {
    return { type: 'stop_voice' };
  }

  // Morning briefing / greeting
  if (
    /^(good morning|morning briefing|run(?: my)?(?: morning)? briefing|run routine|greet me|brief me|daily briefing|start my day)$/.test(
      lower
    )
  ) {
    return { type: 'run_briefing' };
  }

  // Calendar & Gmail agenda readout
  if (
    /\b(schedule|calendar|meetings|agenda|emails|gmail|inbox|unread)\b/.test(lower) &&
    !/^(add|remind|create)\b/.test(lower)
  ) {
    return { type: 'read_agenda' };
  }

  // Night-before review
  if (/\b(night review|evening review|night before review|plan tomorrow|wrap up(?: my)? day)\b/.test(lower)) {
    return { type: 'open_night_review' };
  }

  // Focus timer commands
  if (/\b(pause|stop)\s+(?:the\s+)?focus(?:\s+timer|\s+session)?\b/.test(lower)) {
    return { type: 'pause_focus' };
  }
  if (/\b(reset|clear)\s+(?:the\s+)?focus(?:\s+timer|\s+session)?\b/.test(lower)) {
    return { type: 'reset_focus' };
  }
  if (/\b(start|begin|run|set)\b.*\b(focus|pomodoro|deep work|timer)\b/.test(lower)) {
    const minMatch = lower.match(/(\d{1,2})\s*(?:min|minute|minutes|m)\b/);
    const minutes = minMatch ? Math.min(90, Math.max(5, Number(minMatch[1]))) : 25;
    return { type: 'start_focus', durationMin: minutes };
  }

  // Music / Playlist controls
  if (/^(?:play|start|resume)(?:\s+(?:my|the))?\s*(?:music|playlist|songs?|track|soundtrack|wake.?up playlist)$/.test(lower)) {
    return { type: 'play_music' };
  }
  if (/^(?:pause|stop)(?:\s+(?:my|the))?\s*(?:music|playlist|song|track|soundtrack)$/.test(lower)) {
    return { type: 'pause_music' };
  }
  if (/^(?:next|skip)(?:\s+(?:song|track|music))?$/.test(lower)) {
    return { type: 'next_track' };
  }
  if (/^(?:previous|prev|last|back)(?:\s+(?:song|track))?$/.test(lower)) {
    return { type: 'prev_track' };
  }

  // Navigation commands
  const navMatch = lower.match(/^(?:open|go to|show|switch to)\s+(?:my\s+)?(briefing|home|tasks?|to.?dos?|playlist|alerts?|settings?)$/);
  if (navMatch) {
    const target = navMatch[1];
    if (target.startsWith('task') || target.startsWith('to')) return { type: 'navigate', view: 'tasks' };
    if (target.startsWith('playlist') || target.startsWith('alert')) return { type: 'navigate', view: 'playlist' };
    if (target.startsWith('setting')) return { type: 'navigate', view: 'settings' };
    return { type: 'navigate', view: 'briefing' };
  }

  // Add task / next move
  const nextMoveMatch = commandText.match(
    /^(?:add|set|create)\s+(?:a\s+)?next\s+move\s*(?:to|:)?\s+(.+)$/i
  );
  if (nextMoveMatch?.[1]) {
    const cleaned = nextMoveMatch[1].trim().replace(/[.!?]+$/, '');
    if (cleaned.length > 0) {
      return { type: 'add_task', text: cleaned.slice(0, 140), category: 'next_move' };
    }
  }

  const addTaskMatch = commandText.match(
    /^(?:add|remind me to|create(?: a)? task(?: to)?|put)\s+(.+?)(?:\s+(?:to|on)\s+my\s+(?:list|tasks?|to.?dos?))?$/i
  );
  if (addTaskMatch?.[1]) {
    const cleaned = addTaskMatch[1]
      .replace(/\s+(?:to|on)\s+my\s+(?:list|tasks?|to.?dos?)$/i, '')
      .trim()
      .replace(/[.!?]+$/, '');
    if (cleaned.length > 0) {
      return { type: 'add_task', text: cleaned.slice(0, 140), category: 'todo' };
    }
  }

  // Default: ask Jarvis via AI
  return { type: 'ask_jarvis', question: commandText };
}
