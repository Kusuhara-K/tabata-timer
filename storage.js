export const SETTING_FIELDS = Object.freeze({
  workSeconds: Object.freeze({ min: 1, max: 3600, step: 5 }),
  restSeconds: Object.freeze({ min: 0, max: 3600, step: 5 }),
  rounds: Object.freeze({ min: 1, max: 99, step: 1 }),
  sets: Object.freeze({ min: 1, max: 99, step: 1 }),
  setRestSeconds: Object.freeze({ min: 0, max: 3600, step: 5 }),
});

export const DEFAULT_SETTINGS = Object.freeze({
  workSeconds: 20,
  restSeconds: 10,
  rounds: 8,
  sets: 1,
  setRestSeconds: 60,
  muted: false,
});

export const STORAGE_KEY = 'tabata.settings.v1';

export function parseSetting(field, value) {
  const { min, max } = SETTING_FIELDS[field];
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
}

export function validateSettings(values) {
  return values !== null && typeof values === 'object'
    && Object.keys(SETTING_FIELDS).every((field) =>
      typeof values[field] === 'number' && parseSetting(field, values[field]) !== null);
}

function settingsRecord(settings) {
  return Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map((name) => [name, settings[name]]));
}

export function loadSettings(storage) {
  try {
    const saved = JSON.parse((storage ?? globalThis.localStorage).getItem(STORAGE_KEY));
    if (validateSettings(saved) && typeof saved.muted === 'boolean') return settingsRecord(saved);
  } catch {
    // Storage access or JSON parsing can fail in some browser configurations.
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(STORAGE_KEY, JSON.stringify(settingsRecord(settings)));
  } catch {
    // In-memory settings remain available until the page is reloaded.
  }
}
