import { CATEGORIES, SAMPLE } from './phrases.js';

export const MAX_PHRASE_LENGTH = 240;
export const MAX_MESSAGE_LENGTH = 1200;
const MAX_PHRASES = 60;
export const FONT_STEPS = [18, 22, 28, 36, 48, 64, 80];
const LANGUAGES = ['en', 'ja'];
const length = text => [...text].length;

// Conservative estimate, not a replacement for browser text measurement.
// Overflow stays scrollable at the readable minimum; content is never truncated.
export function pickFontSize(text, width, height, scale = 1, spacing = false) {
  const factor = [1, 1.25, 1.5].includes(scale) ? scale : 1;
  const steps = FONT_STEPS.map(size => size * factor);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return steps[0];
  for (const size of [...steps].reverse()) {
    const lines = String(text).split('\n').reduce((sum, line) => {
      const units = [...line].reduce((n, char) => n + (char.codePointAt(0) > 255 ? 1.05 : 0.65) + (spacing ? 0.12 : 0) + (spacing && char === ' ' ? 0.16 : 0), 0);
      return sum + Math.max(1, Math.ceil(units * size / width));
    }, 0);
    if (lines * size * (spacing ? 1.6 : 1.35) <= height) return size;
  }
  return steps[0];
}

function cleanPhrase(input, id) {
  if (!input || typeof input !== 'object') throw new Error('invalid');
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('id');
  if (!CATEGORIES.includes(input.category)) throw new Error('category');
  if (typeof input.en !== 'string' || typeof input.ja !== 'string') throw new Error('invalid');
  const en = input.en.trim();
  const ja = input.ja.trim();
  if (!en && !ja) throw new Error('empty');
  if (length(en) > MAX_PHRASE_LENGTH || length(ja) > MAX_PHRASE_LENGTH) throw new Error('length');
  return { id, category: input.category, en, ja };
}

export function addPhrase(store, input, id) {
  if (store.length >= MAX_PHRASES) throw new Error('capacity');
  if (store.some(phrase => phrase.id === id)) throw new Error('duplicate');
  return [...store, cleanPhrase(input, id)];
}

export function updatePhrase(store, id, input) {
  if (!store.some(phrase => phrase.id === id)) throw new Error('missing');
  const updated = cleanPhrase(input, id);
  return store.map(phrase => phrase.id === id ? updated : phrase);
}

export function deletePhrase(store, id) {
  return store.filter(phrase => phrase.id !== id);
}

function parseArray(raw) {
  try {
    const result = JSON.parse(raw);
    return Array.isArray(result) ? result : [];
  } catch { return []; }
}

export function readPhrases(raw) {
  return parseArray(raw).slice(0, 1000).reduce((store, item) => {
    try { return addPhrase(store, item, item?.id); } catch { return store; }
  }, []);
}

export function phraseParts(phrase, language, both = false) {
  const first = language === 'ja' ? 'ja' : 'en';
  const other = first === 'en' ? 'ja' : 'en';
  const parts = [first, other].filter(lang => typeof phrase[lang] === 'string' && phrase[lang].trim())
    .map(lang => ({ lang, text: phrase[lang].trim() }));
  return both ? parts : parts.slice(0, 1);
}

export function appendTranscript(log, message) {
  if (!message || !['me', 'them'].includes(message.who)) throw new Error('speaker');
  if (typeof message.time !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(message.time) || !Number.isFinite(Date.parse(message.time))) throw new Error('time');
  if (!Array.isArray(message.parts) || !message.parts.length || message.parts.length > 2) throw new Error('empty');
  const parts = message.parts.map(part => {
    if (!part || !LANGUAGES.includes(part.lang) || typeof part.text !== 'string') throw new Error('invalid');
    const text = part.text.trim();
    if (!text) throw new Error('empty');
    return { lang: part.lang, text };
  });
  const text = parts.map(part => part.text).join('\n');
  if (length(text) > MAX_MESSAGE_LENGTH) throw new Error('length');
  return [...log, { who: message.who, time: new Date(message.time).toISOString(), text, parts }];
}

export function readTranscript(raw) {
  return parseArray(raw).reduce((log, message) => {
    try { return appendTranscript(log, message); } catch { return log; }
  }, []);
}

export function formatTranscript(log, language = 'en') {
  return log.map(message => `[${message.time}] ${t(language, message.who)}: ${message.text}`).join('\n\n');
}

export const THEMES = {
  light: { bg: '#f4f6f2', surface: '#ffffff', soft: '#e6eee8', text: '#172b25', muted: '#40534c', accent: '#145d4b', onAccent: '#ffffff', border: '#62776c', focus: '#172b25' },
  dark: { bg: '#101c18', surface: '#182b23', soft: '#21392e', text: '#f2f7ee', muted: '#becfc2', accent: '#a5e5c1', onAccent: '#10251b', border: '#8aa895', focus: '#f8df82' },
  contrast: { bg: '#000000', surface: '#000000', soft: '#161600', text: '#ffff00', muted: '#ffff99', accent: '#ffff00', onAccent: '#000000', border: '#ffff00', focus: '#ffffff' },
};

export function contrastRatio(a, b) {
  function luminance(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error('color');
    const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

export function normalizePreferences(input) {
  const value = input && typeof input === 'object' ? input : {};
  return {
    mode: ['table', 'side'].includes(value.mode) ? value.mode : 'table',
    language: LANGUAGES.includes(value.language) ? value.language : 'en',
    scale: [1, 1.25, 1.5].includes(value.scale) ? value.scale : 1,
    theme: ['system', 'light', 'dark', 'contrast'].includes(value.theme) ? value.theme : 'system',
    spacing: value.spacing === true,
    both: value.both === true,
  };
}

export function sampleScript(language) {
  return SAMPLE.map(turn => ({ who: turn.who, parts: phraseParts(turn, language) }));
}

export function speechResults(results) {
  const finals = [];
  const interim = [];
  for (const result of results) {
    const text = typeof result?.text === 'string' ? result.text.trim() : '';
    if (!text) continue;
    if (result.isFinal) {
      const chars = [...text];
      for (let i = 0; i < chars.length; i += MAX_MESSAGE_LENGTH) {
        const chunk = chars.slice(i, i + MAX_MESSAGE_LENGTH).join('').trim();
        if (chunk) finals.push(chunk);
      }
    } else interim.push(text);
  }
  return { finals, interim: interim.join(' ') };
}

// The browser returns a whole session's results repeatedly. Keep finalized
// indexes separate from transient text, and reset processed for each session.
export function recognitionBatch(results, processed = []) {
  const seen = new Set(processed);
  const incoming = results.filter((result, index) => {
    if (!result.isFinal) return true;
    if (seen.has(index)) return false;
    seen.add(index);
    return true;
  });
  return { ...speechResults(incoming), processed: [...seen] };
}

export const UI = {
  en: {
    skip: 'Skip to my side', tagline: 'A little space for understanding.', eyebrow: 'ONE DEVICE. BOTH SIDES. EVERY VOICE.',
    intro: 'Place your device between you. Type, show, and take the conversation at your own pace.',
    language: 'Language / 言語', layout: 'Layout', table: 'Table mode', side: 'Side-by-side mode', switchSide: 'Use side-by-side mode', switchTable: 'Use table mode',
    tableHint: 'Table mode · Their side is upside down for the person opposite you. Keyboard order starts at My side.',
    sideHint: 'Side-by-side mode · Both sides are upright. Recommended for keyboards and screen readers.',
    sample: 'Try the sample conversation', stopSample: 'Stop sample', sampleNote: 'Six fictional pharmacy messages. No microphone needed.', sampleRunning: 'Sample playing… Press Escape to stop.', sampleDone: 'Sample complete. Now try your own conversation.', stopped: 'Stopped.',
    me: 'My side', them: 'Their side', meHint: 'Type here → they read it', themHint: 'Type here → I read it', fromThem: 'Their reply', fromMe: 'My message',
    emptyMe: 'Their reply will appear here.', emptyThem: 'Your message will appear here.', message: 'Your message', reply: 'Your reply', show: 'Show', showReply: 'Show reply',
    inputHint: 'Up to 1,200 characters. Ctrl / ⌘ + Enter to show.', speak: 'Speak my messages aloud', speakUnavailable: 'Speech synthesis is not available in this browser.', speakNote: 'Uses a local device voice when available. Some browser voices may use an online service.', speakFailed: 'Speech could not play. The written message is still available.',
    listen: 'Listen', stopListen: 'Stop listening', listening: 'Listening… Press Escape to stop.', ready: 'Microphone off.', speechUnavailable: 'Speech recognition is not available in this browser — please type.',
    privacySpeech: "Speech recognition is provided by your browser. In Chrome the audio is sent to Google's servers for recognition. Typing always works and stays on this device.",
    speechFailed: 'Listening stopped or permission was denied. Please type, or press Listen to try again.', interim: 'Draft speech · may change',
    phrases: 'Quick phrases', phrasesHint: 'Tap a phrase to show it to the person opposite you.', situation: 'Situation', pharmacy: 'Pharmacy', clinic: 'Clinic', office: 'Public office', general: 'General', both: 'Show both languages',
    customHeading: 'Your phrases', manage: 'Add or edit your phrases', add: 'Add phrase', edit: 'Edit', remove: 'Delete', save: 'Save phrase', cancel: 'Cancel edit',
    english: 'English phrase', japanese: 'Japanese phrase', phraseHelp: 'Fill in at least one language. Up to 240 characters per language; 60 saved phrases. Stored on this device.', noCustom: 'No custom phrases yet.', editTitle: 'Editing your phrase', savedPhrase: 'Phrase saved.', deletedPhrase: 'Phrase deleted.', deleteConfirm: 'Delete this custom phrase?',
    errEmpty: 'Enter some text first.', errLength: 'The text is too long. Please shorten it.', errPhrase: 'Could not save this phrase. Check its language fields and situation.', errCapacity: 'You have 60 phrases. Delete one before adding another.',
    alert: 'Hold / tap to alert', alertBanner: 'Please look at the screen', dismiss: 'Dismiss alert', alertHint: 'A gentle border pulse gets their attention. With reduced motion, a still banner appears.',
    settings: 'Display settings', textScale: 'Text scale', standard: 'Standard', large: 'Large', largest: 'Extra large', theme: 'Theme', system: 'Match device', light: 'Light', dark: 'Dark', contrast: 'High contrast · black / yellow', spacing: 'More space between letters, words, and lines',
    transcript: 'Conversation', transcriptHint: 'A written record, at your pace.', emptyLog: 'Shown messages will be listed here.', keep: 'Keep on this device', keepHint: 'Off by default. Turning this off removes the saved transcript; the current conversation stays until you clear it or close the page.',
    copy: 'Copy transcript', download: 'Download .txt', clear: 'Clear', clearConfirm: 'Clear the entire conversation, displayed messages, and its saved copy?', cleared: 'Conversation cleared.', copied: 'Transcript copied.', copyManual: 'Automatic copying is unavailable. Select the text below and copy it manually.', copyText: 'Transcript to copy', closeCopy: 'Close copy panel', downloaded: 'Transcript download requested.',
    storageError: 'Device storage is unavailable or full. Changes work in this tab but may not be saved. If removal failed, clear this site’s storage in your browser before leaving a shared device.',
    offlineReady: 'Offline app files are ready.', offlineUnavailable: 'Offline caching is unavailable here. Typing still works while this page is open.', offlineStarting: 'Preparing offline app files…',
    footer: 'Typed conversations stay on this device. No cookies, tracking, or analytics. Nothing is uploaded by CounterTalk; optional browser speech services may send audio or text to their provider.',
    shared: 'Using a shared device? Clear the conversation when you finish.', about: 'Built for Hack4Service: AcessHack · December 2026', instructions: 'One screen, an equal conversation.',
    noJs: 'CounterTalk needs JavaScript for the conversation board. All application code is included locally.',
  },
  ja: {
    skip: '自分側の入力へ移動', tagline: '伝わるための、小さな場所。', eyebrow: 'ひとつの端末。向かい合うふたり。どんな声も。',
    intro: 'ふたりの間に端末を置いて、入力して見せる。自分のペースで会話できます。',
    language: '言語 / Language', layout: '表示方法', table: '対面モード', side: '左右モード', switchSide: '左右モードにする', switchTable: '対面モードにする',
    tableHint: '対面モード：相手側を上下逆に表示します。キーボードの操作順は自分側から始まります。',
    sideHint: '左右モード：両側とも正しい向きで表示します。キーボードやスクリーンリーダーでの利用におすすめです。',
    sample: '会話のサンプルを試す', stopSample: 'サンプルを止める', sampleNote: '薬局での架空の会話（6つの発言）。マイクは使いません。', sampleRunning: 'サンプル再生中… Escapeキーで停止します。', sampleDone: 'サンプルが終わりました。自分の言葉で試してみましょう。', stopped: '停止しました。',
    me: '自分側', them: '相手側', meHint: 'ここに入力 → 相手に表示', themHint: 'ここに入力 → 自分側に表示', fromThem: '相手からの返答', fromMe: '自分からのメッセージ',
    emptyMe: '相手の返答がここに表示されます。', emptyThem: '自分のメッセージがここに表示されます。', message: '伝えたいこと', reply: '返答を入力', show: '相手に見せる', showReply: '返答を見せる',
    inputHint: '1,200文字まで。Ctrl / ⌘ + Enterでも表示できます。', speak: '自分のメッセージを読み上げる', speakUnavailable: 'このブラウザーは読み上げに対応していません。', speakNote: '利用可能なら端末内の音声を使います。音声によってはオンラインサービスを利用します。', speakFailed: '読み上げができませんでした。文字はそのまま読めます。',
    listen: '音声を文字にする', stopListen: '音声入力を止める', listening: '音声入力中… Escapeキーで停止します。', ready: 'マイクはオフです。', speechUnavailable: 'このブラウザーでは音声認識を利用できません。文字で入力してください。',
    privacySpeech: '音声認識はブラウザーが提供します。Chromeでは、認識のために音声がGoogleのサーバーへ送信されます。文字入力はいつでも使え、内容はこの端末内にとどまります。',
    speechFailed: '音声入力が停止したか、マイクの使用が許可されませんでした。文字で入力するか、音声入力ボタンでもう一度試してください。', interim: '認識途中の文字・変更されることがあります',
    phrases: 'よく使う言葉', phrasesHint: '言葉を押すと、向かい側の人に表示されます。', situation: '場面', pharmacy: '薬局', clinic: '病院・診療所', office: '公共窓口', general: '共通', both: '日本語と英語を両方表示',
    customHeading: '自分の定型文', manage: '定型文を追加・編集', add: '定型文を追加', edit: '編集', remove: '削除', save: '定型文を保存', cancel: '編集をやめる',
    english: '英語の定型文', japanese: '日本語の定型文', phraseHelp: 'どちらかの言語を入力してください。各言語240文字まで、60件まで保存できます。この端末に保存されます。', noCustom: '自分の定型文はまだありません。', editTitle: '定型文を編集中', savedPhrase: '定型文を保存しました。', deletedPhrase: '定型文を削除しました。', deleteConfirm: 'この定型文を削除しますか？',
    errEmpty: '文字を入力してください。', errLength: '文字数が多すぎます。短くしてください。', errPhrase: '定型文を保存できませんでした。言語の入力欄と場面を確認してください。', errCapacity: '定型文が60件あります。追加する前に1件削除してください。',
    alert: '長押し / タップで気づいてもらう', alertBanner: '画面をご覧ください', dismiss: 'お知らせを閉じる', alertHint: '枠がゆっくり点滅して知らせます。動きを減らす設定では静止したお知らせを表示します。',
    settings: '表示の設定', textScale: '文字の大きさ', standard: '標準', large: '大きめ', largest: 'さらに大きめ', theme: '配色', system: '端末の設定に合わせる', light: '明るい', dark: '暗い', contrast: '高コントラスト・黒と黄', spacing: '文字・単語・行の間隔を広くする',
    transcript: '会話の記録', transcriptHint: '文字で残して、自分のペースで確認。', emptyLog: '表示したメッセージがここに並びます。', keep: 'この端末に記録を残す', keepHint: '初期設定はオフです。オフに戻すと保存済みの記録を削除します。今の会話は、消去するかページを閉じるまで残ります。',
    copy: '記録をコピー', download: '.txtをダウンロード', clear: '消去', clearConfirm: '会話の記録、表示中のメッセージ、保存した記録をすべて消去しますか？', cleared: '会話を消去しました。', copied: '記録をコピーしました。', copyManual: '自動コピーを利用できません。下の文字を選択してコピーしてください。', copyText: 'コピーする会話の記録', closeCopy: 'コピー欄を閉じる', downloaded: '記録のダウンロードを開始しました。',
    storageError: '端末の保存領域が使えないか、容量が不足しています。このタブでは使えますが、変更が保存されない場合があります。削除できなかった場合は、共有端末を離れる前にブラウザーからこのサイトの保存データを消してください。',
    offlineReady: 'オフライン用のファイルを保存しました。', offlineUnavailable: 'ここではオフライン保存が使えません。ページを開いている間は文字入力を使えます。', offlineStarting: 'オフライン用のファイルを準備中…',
    footer: '文字での会話はこの端末内にとどまります。Cookie、追跡、アクセス解析はありません。CounterTalkは内容を送信しませんが、任意のブラウザー音声サービスは音声や文字を提供元へ送信する場合があります。',
    shared: '共有端末では、使い終わったら会話を消去してください。', about: 'Hack4Service: AcessHack 向けに制作・2026年12月', instructions: 'ひとつの画面で、対等な会話を。',
    noJs: '会話ボードを使うにはJavaScriptが必要です。アプリのコードはすべて同梱されています。',
  },
};

export function t(language, key) {
  return UI[language]?.[key] ?? UI.en[key] ?? key;
}
