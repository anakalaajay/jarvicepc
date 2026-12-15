const STORAGE = {
  tasks: 'jarvis.tasks.v1',
  logs: 'jarvis.logs.v1',
  settings: 'jarvis.settings.v1',
  alerts: 'jarvis.alerts.v1'
};
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const safeRead = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
};
const safeWrite = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    showToast('Could not save — browser storage may be full.')
  }
};
let tasks = safeRead(STORAGE.tasks, []),
  logs = safeRead(STORAGE.logs, []),
  alerts = safeRead(STORAGE.alerts, []),
  settings = {
    apiKey: '',
    model: 'google/gemma-4-31b-it:free',
    rate: 1,
    pitch: 1,
    ...safeRead(STORAGE.settings, {})
  };
let tracks = [],
  currentTrack = -1,
  routineRunning = false,
  toastTimer, installPrompt = null,
  spokenUtterance = null;
const audio = $('#audio-player');
const weather = {
  temp: null,
  description: 'Finding your forecast',
  place: 'Guntur, India',
  feels: null,
  code: null
};

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3000)
}

function updateDate() {
  const now = new Date();
  $('#today-date').textContent = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  }).format(now);
  $('#day-number').textContent = String(now.getDate()).padStart(2, '0')
}
const pageNames = {
  briefing: 'Today briefing',
  tasks: 'Night-before & moves',
  playlist: 'Playlist & alerts',
  settings: 'Settings & setup'
};

function openView(name) {
  $$('.view').forEach(v => v.classList.toggle('active', v.id === `view-${name}`));
  $$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === name));
  $('#page-title').textContent = pageNames[name] || pageNames.briefing;
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  })
}
$$('.nav-item').forEach(button => button.addEventListener('click', () => openView(button.dataset.view)));
$$('[data-go]').forEach(button => button.addEventListener('click', () => openView(button.dataset.go)));
$('#top-settings').addEventListener('click', () => openView('settings'));

function taskTime(task) {
  return task.created ? new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  }).format(new Date(task.created)) : 'Anytime'
}

function renderTasks() {
  const todo = tasks.filter(t => t.category === 'todo'),
    moves = tasks.filter(t => t.category === 'next_move');
  $('#todo-count').textContent = todo.length;
  $('#move-count').textContent = moves.length;
  const open = tasks.filter(t => !t.done);
  $('#task-progress').textContent = open.length;
  $('#nav-task-count').textContent = open.length;
  const firstMove = moves.find(t => !t.done);
  $('#next-move-preview').textContent = firstMove ? firstMove.text : 'Add a next move to see it here.';
  for (const [id, list] of [
      ['todo-list', todo],
      ['move-list', moves]
    ]) {
    const target = $('#' + id);
    target.innerHTML = list.length ? list.map(t => `<div class="task-row ${t.done?'completed':''}" data-task-id="${escapeAttr(t.id)}"><button class="task-check" aria-label="${t.done?'Mark incomplete':'Mark complete'}">${t.done?'✓':''}</button><span class="task-text">${escapeHTML(t.text)}</span><span class="task-category ${t.category}">${t.category==='todo'?'TODO':'NEXT_MOVE'}</span><span class="task-due">${taskTime(t)}</span><button class="delete-task" aria-label="Delete task">×</button></div>`).join('') : '<div class="empty-state"><span class="empty-symbol">✦</span><div><strong>Nothing on the list yet.</strong><p>Add an item here whenever it comes to mind.</p></div></div>';
  }
  $$('.task-row').forEach(row => {
    const id = row.dataset.taskId;
    $('.task-check', row).addEventListener('click', () => {
      const task = tasks.find(t => t.id === id);
      if (task) {
        task.done = !task.done;
        safeWrite(STORAGE.tasks, tasks);
        renderTasks()
      }
    });
    $('.delete-task', row).addEventListener('click', () => {
      tasks = tasks.filter(t => t.id !== id);
      safeWrite(STORAGE.tasks, tasks);
      renderTasks()
    })
  })
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  } [c]))
}

function escapeAttr(value) {
  return escapeHTML(value)
}

function addTask(event, category, inputId) {
  event.preventDefault();
  const input = $('#' + inputId),
    text = input.value.trim();
  if (!text) return;
  tasks.unshift({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    text,
    category,
    done: false,
    created: new Date().toISOString()
  });
  safeWrite(STORAGE.tasks, tasks);
  input.value = '';
  renderTasks();
  showToast('Added to your list.')
}
$('#todo-form').addEventListener('submit', e => addTask(e, 'todo', 'todo-input'));
$('#move-form').addEventListener('submit', e => addTask(e, 'next_move', 'move-input'));

function speak(text) {
  if (!('speechSynthesis' in window)) {
    showToast('Speech playback is not available in this browser.');
    return Promise.resolve()
  }
  window.speechSynthesis.cancel();
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = Number(settings.rate) || 1;
    u.pitch = Number(settings.pitch) || 1;
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v => /en-IN/i.test(v.lang)) || voices.find(v => /en/i.test(v.lang));
    if (preferred) u.voice = preferred;
    spokenUtterance = text;
    u.onend = resolve;
    u.onerror = resolve;
    window.speechSynthesis.speak(u)
  })
}

function playReplay(text) {
  speak(text)
}

function renderLogs() {
  const root = $('#briefing-log');
  root.innerHTML = logs.length ? logs.slice(0, 6).map(log => `<div class="log-row"><span class="log-icon">◷</span><span class="log-copy"><strong>${escapeHTML(log.title)}</strong><small>${escapeHTML(log.time)} · ${escapeHTML(log.preview)}</small></span><button class="replay-button" data-log-id="${escapeAttr(log.id)}">▶ Replay</button></div>`).join('') : '<div class="empty-state compact-empty"><span class="empty-symbol">◷</span><div><strong>Your mornings, remembered.</strong><p>Run a routine and your spoken briefing will appear here.</p></div></div>';
  $$('.replay-button', root).forEach(button => button.addEventListener('click', () => {
    const log = logs.find(item => item.id === button.dataset.logId);
    if (log) playReplay(log.script)
  }))
}

function saveLog(title, script) {
  logs.unshift({
    id: String(Date.now()),
    title,
    time: new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit'
    }).format(new Date()),
    preview: script.slice(0, 88) + (script.length > 88 ? '…' : ''),
    script
  });
  logs = logs.slice(0, 12);
  safeWrite(STORAGE.logs, logs);
  renderLogs()
}
const weatherDescriptions = {
  0: ['Clear skies', '☀'],
  1: ['Mostly clear', '🌤'],
  2: ['Partly cloudy', '⛅'],
  3: ['Cloudy skies', '☁'],
  45: ['Misty', '☁'],
  48: ['Misty', '☁'],
  51: ['Light drizzle', '🌦'],
  53: ['Drizzle', '🌦'],
  55: ['Drizzle', '🌧'],
  61: ['Light rain', '🌦'],
  63: ['Rain', '🌧'],
  65: ['Heavy rain', '🌧'],
  71: ['Light snow', '❄'],
  80: ['Scattered showers', '🌦'],
  95: ['Thunderstorms', '⛈']
};
async function fetchWeather() {
  const setFallback = () => {
    weather.temp = null;
    weather.description = 'Forecast unavailable';
    weather.place = 'Guntur, India';
    weather.feels = null;
    $('#weather-temp').textContent = '--°';
    $('#weather-description').textContent = weather.description;
    $('#weather-place').textContent = weather.place;
    $('#weather-feels').textContent = '--°';
    $('#weather-icon').textContent = '☁'
  };
  try {
    let lat = 16.3067,
      lon = 80.4365,
      place = 'Guntur, India';
    if (navigator.geolocation) {
      const pos = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, {
        timeout: 2500,
        maximumAge: 3600000
      })).catch(() => null);
      if (pos) {
        lat = pos.coords.latitude;
        lon = pos.coords.longitude;
        place = 'Your location'
      }
    }
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code&timezone=auto`;
    const response = await fetch(url);
    if (!response.ok) throw Error('Weather unavailable');
    const data = await response.json(),
      current = data.current,
      info = weatherDescriptions[current.weather_code] || ['A changing sky', '☁'];
    weather.temp = Math.round(current.temperature_2m);
    weather.feels = Math.round(current.apparent_temperature);
    weather.description = info[0];
    weather.place = place;
    weather.code = current.weather_code;
    $('#weather-temp').textContent = `${weather.temp}°`;
    $('#weather-description').textContent = weather.description;
    $('#weather-place').textContent = place;
    $('#weather-feels').textContent = `${weather.feels}°`;
    $('#weather-icon').textContent = info[1]
  } catch {
    setFallback()
  }
}
$('#refresh-weather').addEventListener('click', () => {
  fetchWeather();
  showToast('Refreshing your local forecast…')
});

function pendingTaskText() {
  const pending = tasks.filter(t => !t.done);
  if (!pending.length) return 'You have no pending to-dos or next moves. Take a breath and choose what matters most.';
  return 'Here are your pending items. ' + pending.map((t, i) => `${i+1}. ${t.text}.`).join(' ')
}
async function runRoutine() {
  if (routineRunning) return;
  routineRunning = true;
  const button = $('#run-routine');
  button.disabled = true;
  const steps = $$('.routine-step');
  steps.forEach(s => s.classList.remove('current', 'done'));
  const mark = async i => {
    steps.forEach((s, index) => {
      s.classList.toggle('current', index === i);
      s.classList.toggle('done', index < i)
    });
    steps[i].querySelector('.step-state').textContent = 'IN PROGRESS'
  };
  let hello = weather.temp === null ? 'I could not get the local weather just now.' : `It's ${weather.temp} degrees and ${weather.description.toLowerCase()} in ${weather.place}.`;
  const scripts = [`Good morning, Anji! ${hello} Ready to make today a good one?`, pendingTaskText(), tracks.length ? `Your wake-up playlist is starting with ${tracks[currentTrack>=0?currentTrack:0]?.name||tracks[0].name}. Have a lovely morning, Anji.` : 'Your playlist is ready whenever you are. Add a few favorite tracks to make this part of your routine.'];
  for (let i = 0; i < 3; i++) {
    await mark(i);
    if (i === 0) {
      if (weather.temp === null) await fetchWeather();
      scripts[0] = `Good morning, Anji! ${weather.temp===null?'I could not get the local weather just now.':`It's ${weather.temp} degrees and ${weather.description.toLowerCase()} in ${weather.place}.`} Ready to make today a good one?`
    }
    if (i === 1) scripts[1] = pendingTaskText();
    if (i === 2 && tracks.length) {
      if (currentTrack < 0) currentTrack = 0;
      playTrack(currentTrack);
      scripts[2] = `Your wake-up playlist is starting with ${tracks[currentTrack].name}. Have a lovely morning, Anji.`
    }
    await speak(scripts[i]);
    steps[i].classList.remove('current');
    steps[i].classList.add('done');
    steps[i].querySelector('.step-state').textContent = 'COMPLETE'
  }
  const full = scripts.join(' ');
  saveLog('Morning routine', full);
  button.disabled = false;
  routineRunning = false;
  showToast('Your morning routine is complete.')
}
$('#run-routine').addEventListener('click', runRoutine);
async function askJarvis(question) {
  const submit = $('#ask-submit'),
    answer = $('#answer-area');
  submit.disabled = true;
  submit.textContent = 'Thinking…';
  answer.innerHTML = '<p>Jarvis is putting a thought together…</p>';
  let reply;
  if (!settings.apiKey) {
    reply = `Good question, Anji. ${tasks.filter(t=>!t.done).length?`You have ${tasks.filter(t=>!t.done).length} open item${tasks.filter(t=>!t.done).length===1?'':'s'} on your list. `:''}Add an OpenRouter key in Settings for a personalized answer. You can start with one small, clear next step.`
  } else {
    const context = tasks.filter(t => !t.done).map(t => t.text).join('; ') || 'No pending tasks';
    const payload = {
      model: settings.model,
      messages: [{
        role: 'system',
        content: 'You are Jarvis, Anji’s friendly personal desktop assistant. Answer concisely in natural English with a light Telugu/Tenglish warmth where it feels natural. Keep replies under 70 words, useful, kind, and never claim to have performed actions you cannot do. Current local weather: ' + (weather.temp === null ? 'unknown' : `${weather.temp}°C, ${weather.description} in ${weather.place}`) + '. Pending tasks: ' + context + '.'
      }, {
        role: 'user',
        content: question
      }],
      max_tokens: 180,
      temperature: .7
    };
    try {
      let response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${settings.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': location.origin,
          'X-Title': 'Jarvis PC'
        },
        body: JSON.stringify(payload)
      });
      if (!response.ok && settings.model !== 'openrouter/free') {
        payload.model = 'openrouter/free';
        response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${settings.apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': location.origin,
            'X-Title': 'Jarvis PC'
          },
          body: JSON.stringify(payload)
        })
      }
      if (!response.ok) throw Error(`OpenRouter responded with ${response.status}`);
      const data = await response.json();
      reply = data.choices?.[0]?.message?.content?.trim();
      if (!reply) throw Error('No answer returned')
    } catch (error) {
      reply = 'I could not reach OpenRouter just now. Please check your API key and connection in Settings, then try again.';
      showToast(error.message.includes('401') ? 'Check your OpenRouter API key in Settings.' : 'Jarvis could not connect just now.')
    }
  }
  answer.innerHTML = `<p>${escapeHTML(reply)}</p>`;
  speak(reply);
  submit.disabled = false;
  submit.innerHTML = 'Ask Jarvis <span>↗</span>'
}
$('#ask-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('#ask-input'),
    q = input.value.trim();
  if (!q) return;
  input.value = '';
  askJarvis(q)
});

function loadSettings() {
  $('#api-key').value = settings.apiKey || '';
  $('#model-select').value = settings.model;
  $('#voice-rate').value = settings.rate;
  $('#voice-pitch').value = settings.pitch;
  $('#rate-value').textContent = `${Number(settings.rate).toFixed(1)}×`;
  $('#pitch-value').textContent = Number(settings.pitch).toFixed(1)
}
$('#settings-form').addEventListener('submit', e => {
  e.preventDefault();
  settings = {
    ...settings,
    apiKey: $('#api-key').value.trim(),
    model: $('#model-select').value
  };
  safeWrite(STORAGE.settings, settings);
  $('#settings-saved').textContent = 'Saved on this device ✓';
  showToast('Your AI settings are saved.')
});
$('#show-key').addEventListener('click', () => {
  const input = $('#api-key');
  input.type = input.type === 'password' ? 'text' : 'password';
  $('#show-key').textContent = input.type === 'password' ? 'Show' : 'Hide'
});
$('#voice-rate').addEventListener('input', e => {
  $('#rate-value').textContent = `${Number(e.target.value).toFixed(1)}×`;
  settings.rate = Number(e.target.value);
  safeWrite(STORAGE.settings, settings)
});
$('#voice-pitch').addEventListener('input', e => {
  $('#pitch-value').textContent = Number(e.target.value).toFixed(1);
  settings.pitch = Number(e.target.value);
  safeWrite(STORAGE.settings, settings)
});
$('#test-voice').addEventListener('click', () => speak('Hello Anji! Nenu Jarvis. Your voice settings are ready. Have a wonderful day.'));

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return 'Audio track';
  return `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`
}

function renderTracks() {
  const list = $('#track-list');
  $('#track-count').textContent = `${tracks.length} track${tracks.length===1?'':'s'}`;
  if (!tracks.length) {
    list.innerHTML = '<div class="empty-state"><span class="empty-symbol">♫</span><div><strong>A little music goes a long way.</strong><p>Add local audio files to build your wake-up playlist.</p></div></div>';
    $('#now-playing-title').textContent = 'Your playlist is waiting';
    return
  }
  list.innerHTML = tracks.map((t, i) => `<div class="track-row ${i===currentTrack?'playing':''}" draggable="true" data-track-id="${t.id}"><span class="drag-handle" title="Drag to reorder">⠿</span><span class="track-number">${i===currentTrack&& !audio.paused?'♫':String(i+1).padStart(2,'0')}</span><span class="track-info"><b>${escapeHTML(t.name)}</b><small>${formatDuration(t.duration)}</small></span><button class="track-play" aria-label="Play ${escapeAttr(t.name)}">${i===currentTrack&&!audio.paused?'Ⅱ':'▶'}</button><button class="track-remove" aria-label="Remove ${escapeAttr(t.name)}">×</button></div>`).join('');
  $$('.track-row', list).forEach((row, index) => {
    row.addEventListener('dragstart', () => {
      row.classList.add('dragging');
      row.dataset.from = index
    });
    row.addEventListener('dragend', () => row.classList.remove('dragging'));
    row.addEventListener('dragover', e => e.preventDefault());
    row.addEventListener('drop', e => {
      e.preventDefault();
      const from = Number($('.dragging', list)?.dataset.from);
      if (Number.isInteger(from)) {
        const [moved] = tracks.splice(from, 1);
        tracks.splice(index, 0, moved);
        if (currentTrack === from) currentTrack = index;
        else if (from < currentTrack && index >= currentTrack) currentTrack--;
        else if (from > currentTrack && index <= currentTrack) currentTrack++;
        renderTracks()
      }
    });
    $('.track-play', row).addEventListener('click', () => {
      if (currentTrack === index && !audio.paused) audio.pause();
      else playTrack(index)
    });
    $('.track-remove', row).addEventListener('click', () => {
      URL.revokeObjectURL(tracks[index].url);
      tracks.splice(index, 1);
      if (currentTrack === index) {
        audio.pause();
        currentTrack = -1
      } else if (currentTrack > index) currentTrack--;
      renderTracks()
    })
  })
}

function playTrack(index) {
  if (!tracks.length) return;
  currentTrack = (index + tracks.length) % tracks.length;
  audio.src = tracks[currentTrack].url;
  audio.play().then(renderTracks).catch(() => showToast('This audio file could not be played.'));
  $('#now-playing-title').textContent = tracks[currentTrack].name;
  renderTracks()
}
$('#audio-files').addEventListener('change', e => {
  for (const file of e.target.files) {
    if (!file.type.startsWith('audio/')) continue;
    const track = {
      id: String(Date.now() + Math.random()),
      name: file.name.replace(/\.[^.]+$/, ''),
      url: URL.createObjectURL(file),
      duration: 0
    };
    tracks.push(track);
    const probe = new Audio();
    probe.src = track.url;
    probe.addEventListener('loadedmetadata', () => {
      track.duration = probe.duration;
      renderTracks()
    }, {
      once: true
    })
  }
  renderTracks();
  if (e.target.files.length) showToast(`${e.target.files.length} track${e.target.files.length===1?'':'s'} added.`);
  e.target.value = ''
});
$('#toggle-play').addEventListener('click', () => {
  if (!tracks.length) {
    showToast('Add a local audio track to get started.');
    return
  }
  if (audio.paused) {
    if (currentTrack < 0) playTrack(0);
    else audio.play().then(renderTracks)
  } else audio.pause()
});
$('#next-track').addEventListener('click', () => tracks.length && playTrack(currentTrack + 1));
$('#previous-track').addEventListener('click', () => tracks.length && playTrack(currentTrack <= 0 ? tracks.length - 1 : currentTrack - 1));
audio.addEventListener('ended', () => tracks.length > 1 ? playTrack(currentTrack + 1) : renderTracks());
audio.addEventListener('pause', renderTracks);
$('#clear-playlist').addEventListener('click', () => {
  audio.pause();
  tracks.forEach(t => URL.revokeObjectURL(t.url));
  tracks = [];
  currentTrack = -1;
  renderTracks()
});

function renderAlerts() {
  const root = $('#alert-list');
  root.innerHTML = alerts.length ? alerts.map(a => `<div class="alert-row" data-alert-id="${escapeAttr(a.id)}"><span class="alert-clock">◷</span><span><strong>${escapeHTML(a.time)}</strong><small>Weather + task briefing</small></span><button aria-label="Remove alert">×</button></div>`).join('') : '<div class="empty-state" style="min-height:80px"><span class="empty-symbol">◷</span><div><strong>No alerts scheduled.</strong><p>Add a time for a gentle reminder.</p></div></div>';
  $$('.alert-row', root).forEach(row => $('button', row).addEventListener('click', () => {
    alerts = alerts.filter(a => a.id !== row.dataset.alertId);
    safeWrite(STORAGE.alerts, alerts);
    renderAlerts()
  }))
}
$('#alert-form').addEventListener('submit', e => {
  e.preventDefault();
  const time = $('#alert-time').value;
  if (!time) return;
  if (!alerts.some(a => a.time === time)) {
    alerts.push({
      id: String(Date.now()),
      time,
      lastRun: ''
    });
    alerts.sort((a, b) => a.time.localeCompare(b.time));
    safeWrite(STORAGE.alerts, alerts);
    renderAlerts();
    showToast(`Daily alert set for ${time}.`)
  }
  $('#alert-time').value = '';
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission()
});

function checkAlerts() {
  const now = new Date(),
    clock = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`,
    day = now.toDateString();
  let changed = false;
  for (const a of alerts) {
    if (a.time === clock && a.lastRun !== day) {
      a.lastRun = day;
      changed = true;
      fetchWeather().then(() => {
        const summary = `Good ${now.getHours()<12?'morning':now.getHours()<17?'afternoon':'evening'}, Anji. ${weather.temp===null?'Your local weather is not available right now.':`It is ${weather.temp} degrees and ${weather.description.toLowerCase()} in ${weather.place}.`} ${pendingTaskText()}`;
        speak(summary);
        if ('Notification' in window && Notification.permission === 'granted') new Notification('Jarvis PC · Your update', {
          body: `${weather.temp===null?'Weather update':`${weather.temp}° · ${weather.description}`} · ${tasks.filter(t=>!t.done).length} open items`
        })
      })
    }
  }
  if (changed) safeWrite(STORAGE.alerts, alerts)
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installPrompt = e;
  $('#install-app').textContent = '＋  Install Jarvis PC'
});
$('#install-app').addEventListener('click', async () => {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null
  } else if (window.matchMedia('(display-mode: standalone)').matches) showToast('Jarvis PC is already installed.');
  else {
    $('#install-hint').textContent = 'In Edge or Chrome, use the install icon in the address bar or browser menu → Install Jarvis PC. Use HTTPS or localhost for installation.';
    showToast('Open your browser menu to install this app.')
  }
});

function init() {
  updateDate();
  renderTasks();
  renderLogs();
  renderAlerts();
  loadSettings();
  fetchWeather();
  setInterval(checkAlerts, 15000);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('/sw.js').catch(() => {});
  window.addEventListener('online', () => $('#connection-label').textContent = 'Jarvis is ready');
  window.addEventListener('offline', () => $('#connection-label').textContent = 'Working offline')
}
init();
