import { TimerAudio } from './audio.js';
import { SETTING_FIELDS, loadSettings, parseSetting, saveSettings } from './storage.js';
import { TrainingTimer, displaySeconds, totalSeconds } from './timer.js';
import { ScreenAwake } from './wake-lock.js';

const PHASE_NAMES = {
  prepare: 'READY',
  work: 'WORK',
  rest: 'REST',
  setRest: 'SET REST',
  complete: 'COMPLETE',
};

const byId = (id) => document.getElementById(id);
const settingsScreen = byId('settings-screen');
const timerScreen = byId('timer-screen');
const form = byId('settings-form');
const phaseName = byId('phase-name');
const setPosition = byId('timer-set-position');
const roundPosition = byId('timer-round-position');
const remainingTime = byId('remaining-time');
const roundProgress = byId('round-progress');
const pauseButton = byId('pause-button');
const skipButton = byId('skip-button');
const returnButton = byId('return-button');
const endDialog = byId('end-dialog');
const settingsDuration = byId('settings-duration');
const inputError = byId('input-error');
const startButton = byId('start-button');
const muteButtons = [...document.querySelectorAll('[data-mute]')];
const fields = Object.entries(SETTING_FIELDS).map(([name, limits]) => {
  const input = form.elements.namedItem(name);
  const stepButtons = [...input.parentElement.querySelectorAll('[data-step]')];
  return { name, input, stepButtons, ...limits };
});

const settings = loadSettings();
const timer = new TrainingTimer();
const audio = new TimerAudio();
const screenAwake = new ScreenAwake();
let trainingSettings;
let viewState;
let updateInterval = null;
let resumeAfterDialog = false;

function formatClock(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

function formatInterval(seconds) {
  return seconds >= 60 ? formatClock(seconds) : String(seconds);
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function refreshSettings() {
  const setCount = parseSetting('sets', form.elements.namedItem('sets').value);
  let firstInvalidField;
  let settingsChanged = false;

  for (const field of fields) {
    const { name, input, stepButtons, min, max } = field;
    const disabled = name === 'setRestSeconds' && setCount === 1;
    let value = parseSetting(name, input.value);
    if (disabled && value === null) {
      value = settings[name];
      input.value = value;
    }

    const invalid = value === null;
    input.disabled = disabled;
    input.setAttribute('aria-invalid', String(invalid));
    if (invalid) {
      firstInvalidField ??= field;
    } else if (settings[name] !== value) {
      settings[name] = value;
      settingsChanged = true;
    }

    for (const button of stepButtons) {
      const limit = button.dataset.step === '-1' ? min : max;
      button.disabled = disabled || value === limit;
    }
  }

  if (settingsChanged) saveSettings(settings);
  byId('set-rest-row').toggleAttribute('data-disabled', setCount === 1);
  startButton.disabled = Boolean(firstInvalidField);
  inputError.hidden = !firstInvalidField;
  if (firstInvalidField) {
    const { input, min, max } = firstInvalidField;
    setText(inputError, `${input.labels[0].firstChild.textContent.trim()}は${min}〜${max}の整数を入力してください。`);
  }
  setText(settingsDuration, firstInvalidField ? '—' : formatClock(totalSeconds(settings)));
}

function applyMute() {
  audio.setMuted(settings.muted);
  for (const button of muteButtons) button.setAttribute('aria-pressed', String(settings.muted));
}

function renderTimer({ status, segment, remainingMs, next, totalRemainingMs }) {
  const complete = status === 'finished';
  const phase = complete ? 'complete' : segment.type;
  const justCompleted = complete && timerScreen.dataset.phase !== 'complete';
  const seconds = displaySeconds(remainingMs);
  const { sets, rounds } = trainingSettings;
  const completedRounds = complete ? rounds : segment.round - Number(phase === 'prepare' || phase === 'work');

  timerScreen.dataset.phase = phase;
  timerScreen.style.setProperty('--progress', `${100 * remainingMs / segment.durationMs}%`);
  setText(phaseName, PHASE_NAMES[phase]);
  setText(setPosition, `SET ${segment.set} / ${sets}`);
  setText(roundPosition, `ROUND ${segment.round} / ${rounds}`);
  setText(remainingTime, formatInterval(seconds));
  remainingTime.toggleAttribute('data-long', seconds >= 60);
  roundProgress.max = rounds;
  roundProgress.value = completedRounds;
  setText(byId('round-count'), `${completedRounds} / ${rounds}`);
  let nextLabel = '—';
  if (next) nextLabel = `${PHASE_NAMES[next.type]} · ${formatInterval(next.durationMs / 1000)}`;
  else if (!complete) nextLabel = PHASE_NAMES.complete;
  setText(byId('next-phase'), nextLabel);
  setText(byId('total-remaining'), formatClock(displaySeconds(totalRemainingMs)));
  setText(pauseButton, status === 'paused' ? '再開' : '一時停止');
  skipButton.disabled = phase === 'prepare' || complete;
  byId('timer-controls').hidden = complete;
  returnButton.hidden = !complete;
  if (justCompleted) returnButton.focus({ preventScroll: true });
}

function showTimerState(state) {
  const wasActive = viewState?.status === 'running' || viewState?.status === 'paused';
  const active = state.status === 'running' || state.status === 'paused';
  if (active !== wasActive) void screenAwake.setActive(active);
  viewState = state;
  if (state.status !== 'idle') renderTimer(state);
  audio.update(state, !document.hidden);

  if (state.status === 'running' && updateInterval === null) {
    updateInterval = window.setInterval(() => showTimerState(timer.update()), 80);
  } else if (state.status !== 'running' && updateInterval !== null) {
    window.clearInterval(updateInterval);
    updateInterval = null;
  }
}

function startTraining() {
  audio.unlock();
  audio.reset();
  trainingSettings = { ...settings };
  settingsScreen.hidden = true;
  timerScreen.hidden = false;
  showTimerState(timer.start(trainingSettings));
  window.scrollTo(0, 0);
  phaseName.focus();
}

function leaveTraining() {
  showTimerState(timer.stop());
  timerScreen.hidden = true;
  settingsScreen.hidden = false;
  window.scrollTo(0, 0);
  byId('settings-title').focus();
}

for (const { name, input, stepButtons, min, max, step } of fields) {
  input.min = min;
  input.max = max;
  input.step = 1;
  input.value = settings[name];
  input.addEventListener('input', refreshSettings);
  for (const button of stepButtons) {
    button.addEventListener('click', () => {
      const current = parseSetting(name, input.value) ?? settings[name];
      const changed = current + Number(button.dataset.step) * step;
      input.value = Math.min(max, Math.max(min, changed));
      refreshSettings();
    });
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  refreshSettings();
  if (!startButton.disabled) startTraining();
});

pauseButton.addEventListener('click', () => {
  if (viewState.status === 'paused') {
    audio.unlock();
    showTimerState(timer.resume());
  } else {
    showTimerState(timer.pause());
  }
});
skipButton.addEventListener('click', () => showTimerState(timer.skip()));
byId('end-button').addEventListener('click', () => {
  resumeAfterDialog = viewState.status === 'running';
  showTimerState(timer.pause());
  if (viewState.status === 'finished') return;

  endDialog.returnValue = '';
  endDialog.showModal();
});
endDialog.addEventListener('close', () => {
  if (endDialog.returnValue === 'end') {
    leaveTraining();
  } else if (resumeAfterDialog) {
    showTimerState(timer.resume());
  }
});
returnButton.addEventListener('click', leaveTraining);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.cancel();
  else if (viewState?.status === 'running') showTimerState(timer.update());
  void screenAwake.refresh();
});

for (const button of muteButtons) {
  button.addEventListener('click', () => {
    settings.muted = !settings.muted;
    applyMute();
    if (!timerScreen.hidden) audio.unlock();
    saveSettings(settings);
  });
}

applyMute();
refreshSettings();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => {
    console.warn('オフライン用の Service Worker を登録できませんでした。', error);
  });
}
