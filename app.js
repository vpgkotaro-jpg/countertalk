import {
  FONT_STEPS, THEMES, addPhrase, updatePhrase, deletePhrase, readPhrases,
  phraseParts, appendTranscript, formatTranscript, readTranscript,
  normalizePreferences, pickFontSize, sampleScript, recognitionBatch, t,
} from './core.js';
import { PHRASES } from './phrases.js';

const $ = id => document.getElementById(id);
const root = document.documentElement;
const scope = new URL('.', import.meta.url).pathname;
const prefix = `countertalk:v1:${scope}:`;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const darkMode = window.matchMedia('(prefers-color-scheme: dark)');
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const canSpeak = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
let storageFailed = false;
let prefs = normalizePreferences(null);

function storageError() {
  storageFailed = true;
  $('storage-error').hidden = false;
  $('storage-error').textContent = t(prefs.language, 'storageError');
}
function readStorage(name) {
  try { return window.localStorage.getItem(prefix + name); }
  catch { storageError(); return null; }
}
function writeStorage(name, value) {
  try {
    if (value === null) window.localStorage.removeItem(prefix + name);
    else window.localStorage.setItem(prefix + name, value);
    return true;
  } catch { storageError(); return false; }
}
try { prefs = normalizePreferences(JSON.parse(readStorage('preferences'))); } catch { /* Safe defaults. */ }
let customPhrases = readPhrases(readStorage('phrases'));
let keep = readStorage('keep') === 'true';
let transcript = keep ? readTranscript(readStorage('transcript')) : [];
// Remove stale saved data if a previous visit did not opt into retention.
if (!keep) writeStorage('transcript', null);
let shown = { me: null, them: null };
for (const entry of transcript) shown[entry.who] = entry;
let editingId = null;
let recognition = null;
let listeningKey = Recognition ? 'ready' : 'speechUnavailable';
let sampleTimer = null;
let sampleQueue = [];
let samplePlaying = false;
let statusKey = '';
let offlineKey = 'offlineStarting';
let alertTimer = null;
let speechGeneration = 0;
let speechQueue = [];

function sayStatus(key) {
  statusKey = key;
  $('status').textContent = t(prefs.language, key);
}
function persistPreferences() {
  writeStorage('preferences', JSON.stringify(prefs));
}
function persistTranscript() {
  if (keep) writeStorage('transcript', JSON.stringify(transcript));
}
function localError(target, error) {
  const key = error.message === 'empty' ? 'errEmpty' : error.message === 'length' ? 'errLength' : error.message === 'capacity' ? 'errCapacity' : 'errPhrase';
  $(target).textContent = t(prefs.language, key);
  $(target).hidden = false;
}
function putParts(element, parts) {
  element.replaceChildren(...parts.map(part => {
    const paragraph = document.createElement('p');
    paragraph.lang = part.lang;
    paragraph.textContent = part.text;
    return paragraph;
  }));
}

function fitMessages() {
  for (const [who, id] of [['me', 'their-message'], ['them', 'my-message']]) {
    const element = $(id);
    const message = shown[who];
    if (!message) { element.style.removeProperty('font-size'); continue; }
    let size = pickFontSize(message.text, element.clientWidth, element.clientHeight, prefs.scale, prefs.spacing);
    element.style.fontSize = `${size}px`;
    // Refine the estimate against actual system fonts, bilingual paragraphs,
    // and user spacing. Keep scroll access if even the minimum cannot fit.
    const smaller = FONT_STEPS.map(step => step * prefs.scale).filter(step => step < size).reverse();
    for (const step of smaller) {
      if (element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth) break;
      size = step;
      element.style.fontSize = `${size}px`;
    }
  }
}
function renderMessage(who) {
  const element = $(who === 'me' ? 'their-message' : 'my-message');
  if (shown[who]) putParts(element, shown[who].parts);
  else {
    const placeholder = document.createElement('p');
    placeholder.className = 'placeholder';
    placeholder.textContent = t(prefs.language, who === 'me' ? 'emptyThem' : 'emptyMe');
    element.replaceChildren(placeholder);
  }
  element.scrollTop = 0;
  fitMessages();
}
function transcriptItem(message) {
  const item = document.createElement('li');
  const meta = document.createElement('div');
  meta.className = 'log-meta';
  const who = document.createElement('strong');
  who.textContent = t(prefs.language, message.who);
  const time = document.createElement('time');
  time.dateTime = message.time;
  time.textContent = new Intl.DateTimeFormat(prefs.language === 'ja' ? 'ja-JP' : 'en-GB', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(message.time));
  meta.append(who, time);
  const text = document.createElement('div');
  text.className = 'log-text';
  putParts(text, message.parts);
  item.append(meta, text);
  return item;
}
function updateLogState() {
  $('empty-log').hidden = transcript.length > 0;
  $('message-count').textContent = String(transcript.length);
  $('copy').disabled = transcript.length === 0;
  $('download').disabled = transcript.length === 0;
}
function renderTranscript() {
  // Relabeling/restoring old entries must not announce them as new turns.
  $('transcript').setAttribute('aria-live', 'off');
  $('transcript-list').replaceChildren(...transcript.map(transcriptItem));
  updateLogState();
  requestAnimationFrame(() => $('transcript').setAttribute('aria-live', 'polite'));
}

function stopSpeaking() {
  speechGeneration++;
  speechQueue = [];
  if (canSpeak) window.speechSynthesis.cancel();
}
function speakNext(generation) {
  if (generation !== speechGeneration || !speechQueue.length || !$('speak').checked) return;
  const part = speechQueue.shift();
  const utterance = new window.SpeechSynthesisUtterance(part.text);
  utterance.lang = part.lang === 'ja' ? 'ja-JP' : 'en-US';
  const local = window.speechSynthesis.getVoices().find(voice => voice.localService && voice.lang.toLowerCase().startsWith(part.lang));
  if (local) utterance.voice = local;
  utterance.onend = () => speakNext(generation);
  utterance.onerror = event => {
    if (generation === speechGeneration && !['interrupted', 'canceled'].includes(event.error)) sayStatus('speakFailed');
  };
  try { window.speechSynthesis.speak(utterance); } catch { sayStatus('speakFailed'); }
}
function speak(parts) {
  if (!canSpeak || !$('speak').checked) return;
  stopSpeaking();
  speechQueue = parts.map(part => ({ ...part }));
  speakNext(speechGeneration);
}

// Typed messages, quick phrases, recognition finals, and demo turns all use
// this path. Interim speech is a preview and is never logged or persisted.
function showMessage(who, parts, { audible = true } = {}) {
  transcript = appendTranscript(transcript, { who, parts, time: new Date().toISOString() });
  const message = transcript.at(-1);
  shown[who] = message;
  renderMessage(who);
  $('transcript-list').append(transcriptItem(message));
  updateLogState();
  persistTranscript();
  if (who === 'me' && audible) speak(message.parts);
}

function updateListeningUI() {
  $('listen').textContent = t(prefs.language, recognition ? 'stopListen' : 'listen');
  $('listen').setAttribute('aria-pressed', String(Boolean(recognition)));
  $('listen').disabled = !Recognition;
  $('listen-status').textContent = t(prefs.language, listeningKey);
}
function clearInterim() {
  $('interim').hidden = true;
  $('interim-text').textContent = '';
}
function stopListening() {
  const active = recognition;
  recognition = null; // Invalidate callbacks before abort() can dispatch them.
  if (active) {
    try { active.abort(); } catch { /* Already stopped. */ }
  }
  clearInterim();
  listeningKey = Recognition ? 'ready' : 'speechUnavailable';
  updateListeningUI();
}
function startListening() {
  if (!Recognition) return;
  stopSample();
  stopSpeaking();
  let session;
  try { session = new Recognition(); } catch {
    listeningKey = 'speechFailed'; updateListeningUI(); return;
  }
  session.lang = prefs.language === 'ja' ? 'ja-JP' : 'en-US';
  session.continuous = true;
  session.interimResults = true;
  const language = prefs.language;
  let processed = [];
  recognition = session;
  listeningKey = 'listening';
  updateListeningUI();
  session.onresult = event => {
    if (recognition !== session) return;
    const results = Array.from(event.results, result => ({ text: result[0]?.transcript ?? '', isFinal: result.isFinal }));
    const batch = recognitionBatch(results, processed);
    processed = batch.processed;
    const { finals, interim } = batch;
    for (const text of finals) showMessage('them', [{ lang: language, text }]);
    $('interim').hidden = !interim;
    $('interim-text').lang = language;
    $('interim-text').textContent = interim;
  };
  session.onerror = () => {
    if (recognition !== session) return;
    stopListening();
    listeningKey = 'speechFailed';
    updateListeningUI();
  };
  session.onend = () => {
    if (recognition !== session) return;
    recognition = null;
    clearInterim();
    listeningKey = 'ready';
    updateListeningUI();
  };
  try { session.start(); } catch {
    stopListening(); listeningKey = 'speechFailed'; updateListeningUI();
  }
}

function updateSampleButton() {
  $('sample').textContent = t(prefs.language, samplePlaying ? 'stopSample' : 'sample');
}
function stopSample() {
  const wasPlaying = samplePlaying;
  clearTimeout(sampleTimer);
  sampleTimer = null;
  sampleQueue = [];
  samplePlaying = false;
  updateSampleButton();
  if (wasPlaying) sayStatus('stopped');
}
function nextSampleTurn() {
  if (!samplePlaying) return;
  const turn = sampleQueue.shift();
  if (turn) showMessage(turn.who, turn.parts, { audible: false });
  if (!sampleQueue.length) {
    samplePlaying = false;
    sampleTimer = null;
    updateSampleButton();
    sayStatus('sampleDone');
  } else if (reducedMotion.matches) nextSampleTurn();
  else sampleTimer = setTimeout(nextSampleTurn, 1400);
}
function startSample() {
  stopListening();
  stopSpeaking();
  sampleQueue = sampleScript(prefs.language);
  samplePlaying = true;
  updateSampleButton();
  sayStatus('sampleRunning');
  nextSampleTurn();
}

function sendPhrase(phrase) {
  stopSample();
  stopListening();
  showMessage('me', phraseParts(phrase, prefs.language, prefs.both));
}
function renderPhrases() {
  const category = $('category').value;
  const phrases = [...PHRASES, ...customPhrases].filter(phrase => phrase.category === category);
  $('phrase-grid').replaceChildren(...phrases.map(phrase => {
    const button = document.createElement('button');
    button.className = 'phrase-button';
    for (const part of phraseParts(phrase, prefs.language, prefs.both)) {
      const span = document.createElement('span');
      span.lang = part.lang;
      span.textContent = part.text;
      button.append(span);
    }
    button.addEventListener('click', () => sendPhrase(phrase));
    return button;
  }));
}
function resetPhraseForm() {
  editingId = null;
  $('phrase-form').reset();
  $('phrase-form-title').textContent = t(prefs.language, 'add');
  $('cancel-edit').hidden = true;
  $('phrase-error').hidden = true;
}
function renderCustomList() {
  $('no-custom').hidden = customPhrases.length > 0;
  $('custom-list').replaceChildren(...customPhrases.map(phrase => {
    const item = document.createElement('li');
    const text = document.createElement('div');
    text.className = 'custom-text';
    for (const part of phraseParts(phrase, prefs.language, true)) {
      const span = document.createElement('span');
      span.lang = part.lang;
      span.textContent = part.text;
      text.append(span);
    }
    const edit = document.createElement('button');
    edit.textContent = t(prefs.language, 'edit');
    edit.setAttribute('aria-label', `${t(prefs.language, 'edit')}: ${phraseParts(phrase, prefs.language)[0].text}`);
    edit.addEventListener('click', () => {
      editingId = phrase.id;
      $('phrase-en').value = phrase.en;
      $('phrase-ja').value = phrase.ja;
      $('phrase-category').value = phrase.category;
      $('phrase-form-title').textContent = t(prefs.language, 'editTitle');
      $('cancel-edit').hidden = false;
      $('phrase-error').hidden = true;
      $(prefs.language === 'ja' ? 'phrase-ja' : 'phrase-en').focus();
    });
    const remove = document.createElement('button');
    remove.textContent = t(prefs.language, 'remove');
    remove.setAttribute('aria-label', `${t(prefs.language, 'remove')}: ${phraseParts(phrase, prefs.language)[0].text}`);
    remove.addEventListener('click', () => {
      if (!window.confirm(t(prefs.language, 'deleteConfirm'))) return;
      customPhrases = deletePhrase(customPhrases, phrase.id);
      writeStorage('phrases', JSON.stringify(customPhrases));
      if (editingId === phrase.id) resetPhraseForm();
      renderPhrases();
      renderCustomList();
      $('phrase-en').focus();
      sayStatus('deletedPhrase');
    });
    item.append(text, edit, remove);
    return item;
  }));
}

function applyDisplay() {
  const themeName = prefs.theme === 'system' ? (darkMode.matches ? 'dark' : 'light') : prefs.theme;
  const theme = THEMES[themeName];
  for (const [key, value] of Object.entries(theme)) {
    root.style.setProperty(`--${key === 'onAccent' ? 'on-accent' : key}`, value);
  }
  root.dataset.theme = themeName;
  root.dataset.spacing = String(prefs.spacing);
  root.style.colorScheme = themeName === 'light' ? 'light' : 'dark';
  root.style.setProperty('--scale', prefs.scale);
  document.querySelector('meta[name="theme-color"]').content = theme.accent;
  $('board').dataset.mode = prefs.mode;
  $('mode-hint').textContent = t(prefs.language, prefs.mode === 'table' ? 'tableHint' : 'sideHint');
  $('mode-toggle').textContent = t(prefs.language, prefs.mode === 'table' ? 'switchSide' : 'switchTable');
  $('scale').value = String(prefs.scale);
  $('theme').value = prefs.theme;
  $('spacing').checked = prefs.spacing;
  $('both').checked = prefs.both;
  requestAnimationFrame(fitMessages);
}
function applyLanguage() {
  root.lang = prefs.language;
  $('language').value = prefs.language;
  document.querySelectorAll('[data-i18n]').forEach(element => {
    element.textContent = t(prefs.language, element.dataset.i18n);
  });
  $('my-input').lang = prefs.language;
  $('their-input').lang = prefs.language;
  $('transcript').setAttribute('aria-label', t(prefs.language, 'transcript'));
  $('phrase-form-title').textContent = t(prefs.language, editingId ? 'editTitle' : 'add');
  if (statusKey) sayStatus(statusKey);
  if (storageFailed) storageError();
  $('offline-status').textContent = t(prefs.language, offlineKey);
  applyDisplay();
  renderPhrases();
  renderCustomList();
  renderMessage('me');
  renderMessage('them');
  renderTranscript();
  updateListeningUI();
  updateSampleButton();
}

function dismissAlert() {
  clearTimeout(alertTimer);
  $('attention').hidden = true;
  $('their-pane').classList.remove('attention-active', 'attention-pulse');
}
function alertStaff() {
  clearTimeout(alertTimer);
  $('attention').hidden = false;
  const pane = $('their-pane');
  pane.classList.add('attention-active');
  // Repeated taps do not restart the animation or increase flash frequency.
  if (!reducedMotion.matches && !pane.classList.contains('attention-pulse')) pane.classList.add('attention-pulse');
  alertTimer = setTimeout(() => {
    // Do not remove a focused Dismiss button from under a keyboard user.
    if (document.activeElement !== $('dismiss-alert')) dismissAlert();
  }, 8000);
}

for (const [formId, inputId, errorId, who] of [
  ['my-form', 'my-input', 'my-error', 'me'],
  ['their-form', 'their-input', 'their-error', 'them'],
]) {
  $(formId).addEventListener('submit', event => {
    event.preventDefault();
    stopSample();
    stopListening();
    try {
      showMessage(who, [{ lang: prefs.language, text: $(inputId).value }]);
      $(errorId).hidden = true;
      $(inputId).removeAttribute('aria-invalid');
      $(inputId).value = '';
      $(inputId).focus({ preventScroll: true });
    } catch (error) {
      localError(errorId, error);
      $(inputId).setAttribute('aria-invalid', 'true');
      $(inputId).focus();
    }
  });
  $(inputId).addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      $(formId).requestSubmit();
    }
  });
  $(inputId).addEventListener('input', () => {
    stopSample();
    $(errorId).hidden = true;
    $(inputId).removeAttribute('aria-invalid');
  });
}
$('language').addEventListener('change', event => {
  stopSample(); stopListening(); stopSpeaking();
  prefs.language = event.target.value;
  persistPreferences();
  applyLanguage();
});
$('mode-toggle').addEventListener('click', () => {
  prefs.mode = prefs.mode === 'table' ? 'side' : 'table';
  persistPreferences(); applyDisplay();
});
for (const name of ['scale', 'theme', 'spacing', 'both']) {
  $(name).addEventListener('change', () => {
    prefs[name] = name === 'scale' ? Number($(name).value) : name === 'theme' ? $(name).value : $(name).checked;
    persistPreferences(); applyDisplay();
    if (name === 'both') renderPhrases();
  });
}
$('category').addEventListener('change', renderPhrases);
$('sample').addEventListener('click', () => samplePlaying ? stopSample() : startSample());
$('listen').addEventListener('click', () => recognition ? stopListening() : startListening());
$('speak').addEventListener('change', () => { if (!$('speak').checked) stopSpeaking(); });
$('alert-button').addEventListener('click', alertStaff);
$('alert-button').addEventListener('pointerdown', event => { if (event.button === 0) alertStaff(); });
$('dismiss-alert').addEventListener('click', () => { dismissAlert(); $('alert-button').focus(); });
$('phrase-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const phrase = { category: $('phrase-category').value, en: $('phrase-en').value, ja: $('phrase-ja').value };
    const id = editingId || `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    customPhrases = editingId ? updatePhrase(customPhrases, id, phrase) : addPhrase(customPhrases, phrase, id);
    writeStorage('phrases', JSON.stringify(customPhrases));
    $('category').value = phrase.category;
    resetPhraseForm(); renderPhrases(); renderCustomList(); sayStatus('savedPhrase');
  } catch (error) { localError('phrase-error', error); }
});
$('cancel-edit').addEventListener('click', () => { resetPhraseForm(); $('phrase-en').focus(); });
$('keep').checked = keep;
$('keep').addEventListener('change', () => {
  keep = $('keep').checked;
  // Store consent before content; if opting in fails, do not persist content.
  if (keep) {
    if (writeStorage('keep', 'true')) persistTranscript();
    else { keep = false; $('keep').checked = false; }
  } else {
    writeStorage('keep', null);
    writeStorage('transcript', null);
  }
});
window.addEventListener('storage', event => {
  if (event.key === prefix + 'keep' || event.key === null) {
    // Respect opt-out in another tab; never opt another tab in automatically.
    if (event.newValue !== 'true') { keep = false; $('keep').checked = false; }
  }
});
$('clear').addEventListener('click', () => {
  if (!window.confirm(t(prefs.language, 'clearConfirm'))) return;
  stopSample(); stopListening(); stopSpeaking(); dismissAlert();
  transcript = [];
  shown = { me: null, them: null };
  $('my-input').value = '';
  $('their-input').value = '';
  $('copy-text').value = '';
  $('copy-panel').hidden = true;
  writeStorage('transcript', null);
  renderMessage('me'); renderMessage('them'); renderTranscript(); sayStatus('cleared');
});
$('copy').addEventListener('click', async () => {
  const text = formatTranscript(transcript, prefs.language);
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard');
    await navigator.clipboard.writeText(text);
    sayStatus('copied');
  } catch {
    $('copy-panel').hidden = false;
    $('copy-text').value = text;
    $('copy-text').focus(); $('copy-text').select(); sayStatus('copyManual');
  }
});
$('close-copy').addEventListener('click', () => {
  $('copy-panel').hidden = true; $('copy-text').value = ''; $('copy').focus();
});
$('download').addEventListener('click', () => {
  const blob = new Blob(['\uFEFF', formatTranscript(transcript, prefs.language)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `countertalk-${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  sayStatus('downloaded');
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  stopSample(); stopListening(); stopSpeaking();
  if (document.activeElement === $('dismiss-alert')) $('alert-button').focus();
  dismissAlert(); sayStatus('stopped');
});
window.addEventListener('pagehide', () => { stopSample(); stopListening(); stopSpeaking(); dismissAlert(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopSample(); stopListening(); stopSpeaking(); }
});
darkMode.addEventListener('change', () => { if (prefs.theme === 'system') applyDisplay(); });
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) {
    $('their-pane').classList.remove('attention-pulse');
    if (samplePlaying) { clearTimeout(sampleTimer); nextSampleTurn(); }
  }
});
window.addEventListener('resize', fitMessages);
if ('ResizeObserver' in window) {
  const observer = new ResizeObserver(fitMessages);
  observer.observe($('my-message'));
  observer.observe($('their-message'));
}
$('speak-controls').hidden = !canSpeak;
$('speak-unavailable').hidden = canSpeak;
applyLanguage();

async function prepareOffline() {
  if (!['http:', 'https:'].includes(location.protocol) || !('serviceWorker' in navigator)) {
    offlineKey = 'offlineUnavailable';
  } else {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      const showOfflineReady = () => {
        offlineKey = 'offlineReady';
        $('offline-status').textContent = t(prefs.language, offlineKey);
      };
      if (registration.active) showOfflineReady();
      else {
        const worker = registration.installing || registration.waiting;
        if (worker) worker.addEventListener('statechange', () => {
          if (worker.state === 'activated') showOfflineReady();
          else if (worker.state === 'redundant') {
            offlineKey = 'offlineUnavailable';
            $('offline-status').textContent = t(prefs.language, offlineKey);
          }
        });
      }
    } catch { offlineKey = 'offlineUnavailable'; }
  }
  $('offline-status').textContent = t(prefs.language, offlineKey);
}
prepareOffline();
