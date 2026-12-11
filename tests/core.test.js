import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pickFontSize, addPhrase, updatePhrase, deletePhrase, readPhrases,
  phraseParts, appendTranscript, formatTranscript, readTranscript,
  contrastRatio, THEMES, normalizePreferences, t, sampleScript,
  speechResults, recognitionBatch, UI, MAX_PHRASE_LENGTH, MAX_MESSAGE_LENGTH,
} from '../core.js';
import { PHRASES } from '../phrases.js';

const phrase = { category: 'general', en: 'Hello', ja: 'こんにちは' };
const instant = '2026-12-19T01:02:03.000Z';
const message = { who: 'me', parts: [{ lang: 'en', text: 'Hello' }], time: instant };

test('short text gets a larger size than a paragraph in the same pane', () => {
  assert.ok(pickFontSize('Yes', 400, 220) > pickFontSize('A long message. '.repeat(30), 400, 220));
});
test('a smaller pane cannot produce larger type', () => {
  const text = 'Please write down the instructions.';
  assert.ok(pickFontSize(text, 180, 100) <= pickFontSize(text, 600, 400));
});
test('empty input has a finite positive size', () => {
  assert.ok(Number.isFinite(pickFontSize('', 300, 200)));
  assert.ok(pickFontSize('', 300, 200) > 0);
});
test('invalid pane measurements return a readable minimum', () => {
  assert.equal(pickFontSize('Hello', NaN, -1), 18);
});
test('explicit line breaks reduce fitted size', () => {
  assert.ok(pickFontSize('a\na\na\na\na\na', 400, 180) < pickFontSize('aaaaaa', 400, 180));
});
test('Japanese wide characters use more room than narrow Latin letters', () => {
  assert.ok(pickFontSize('薬'.repeat(30), 300, 200) <= pickFontSize('i'.repeat(30), 300, 200));
});
test('text scale increases the readable minimum for long messages', () => {
  assert.equal(pickFontSize('x'.repeat(1200), 100, 50, 1.5), 27);
});
test('spacing mode never fits more text at a larger size', () => {
  assert.ok(pickFontSize('Please type your reply here. '.repeat(4), 400, 220, 1, true) <= pickFontSize('Please type your reply here. '.repeat(4), 400, 220));
});
test('adding trims phrases and leaves the original store intact', () => {
  const original = [];
  const result = addPhrase(original, { ...phrase, en: ' Hello ' }, 'custom-1');
  assert.deepEqual(original, []);
  assert.equal(result[0].en, 'Hello');
  assert.equal(result[0].id, 'custom-1');
});
test('a phrase may have only one language', () => {
  assert.equal(addPhrase([], { ...phrase, ja: '' }, 'one')[0].ja, '');
});
test('blank phrases are rejected', () => {
  assert.throws(() => addPhrase([], { ...phrase, en: ' ', ja: '' }, 'one'), /empty/);
});
test('phrase limit allows the boundary and rejects the next character', () => {
  assert.equal(addPhrase([], { ...phrase, en: 'a'.repeat(MAX_PHRASE_LENGTH) }, 'one').length, 1);
  assert.throws(() => addPhrase([], { ...phrase, en: 'a'.repeat(MAX_PHRASE_LENGTH + 1) }, 'one'), /length/);
});
test('phrase validation counts Unicode characters without splitting emoji', () => {
  assert.equal(addPhrase([], { ...phrase, en: '😀'.repeat(MAX_PHRASE_LENGTH) }, 'one').length, 1);
});
test('unknown categories are rejected', () => {
  assert.throws(() => addPhrase([], { ...phrase, category: 'unknown' }, 'one'), /category/);
});
test('duplicate ids cannot silently overwrite a phrase', () => {
  assert.throws(() => addPhrase(addPhrase([], phrase, 'one'), phrase, 'one'), /duplicate/);
});
test('custom phrase count is bounded', () => {
  const store = Array.from({ length: 60 }, (_, i) => ({ ...phrase, id: `id-${i}` }));
  assert.throws(() => addPhrase(store, phrase, 'extra'), /capacity/);
});
test('editing updates just the selected phrase without mutating the old value', () => {
  const store = addPhrase([], phrase, 'one');
  const edited = updatePhrase(store, 'one', { ...phrase, en: 'Goodbye' });
  assert.equal(edited[0].en, 'Goodbye');
  assert.equal(store[0].en, 'Hello');
});
test('editing an absent phrase fails rather than creating it', () => {
  assert.throws(() => updatePhrase([], 'missing', phrase), /missing/);
});
test('deletion preserves other phrases and does not mutate the source', () => {
  const store = addPhrase(addPhrase([], phrase, 'one'), phrase, 'two');
  assert.deepEqual(deletePhrase(store, 'one').map(p => p.id), ['two']);
  assert.equal(store.length, 2);
});
test('malformed stored phrase data safely falls back to an empty list', () => {
  for (const raw of ['{', 'null', '{}', '"text"']) assert.deepEqual(readPhrases(raw), []);
});
test('stored phrase recovery filters invalid entries and duplicates', () => {
  assert.deepEqual(readPhrases(JSON.stringify([{ ...phrase, id: 'one' }, { ...phrase, id: 'one' }, { en: 12 }, null])).map(p => p.id), ['one']);
});
test('bilingual phrase order follows the chosen language', () => {
  assert.deepEqual(phraseParts(phrase, 'ja', true), [{ lang: 'ja', text: 'こんにちは' }, { lang: 'en', text: 'Hello' }]);
});
test('missing translation uses its actual language tag', () => {
  assert.deepEqual(phraseParts({ ...phrase, ja: '' }, 'ja', false), [{ lang: 'en', text: 'Hello' }]);
});
test('each built-in phrase has usable English and Japanese text', () => {
  for (const p of PHRASES) {
    assert.equal(phraseParts(p, 'en', true).length, 2);
    assert.doesNotThrow(() => addPhrase([], p, p.id));
  }
  assert.equal(new Set(PHRASES.map(p => p.id)).size, PHRASES.length);
});
test('append creates a timestamped transcript entry without mutating history', () => {
  const old = [];
  const next = appendTranscript(old, message);
  assert.equal(old.length, 0);
  assert.equal(next[0].text, 'Hello');
  assert.equal(next[0].time, instant);
});
test('transcript preserves bilingual language tags and line breaks', () => {
  const log = appendTranscript([], { ...message, parts: phraseParts(phrase, 'ja', true) });
  assert.equal(log[0].text, 'こんにちは\nHello');
  assert.equal(log[0].parts[0].lang, 'ja');
});
test('empty messages are rejected', () => {
  assert.throws(() => appendTranscript([], { ...message, parts: [{ lang: 'en', text: '  ' }] }), /empty/);
});
test('overlong messages are rejected', () => {
  assert.throws(() => appendTranscript([], { ...message, parts: [{ lang: 'en', text: 'a'.repeat(MAX_MESSAGE_LENGTH + 1) }] }), /length/);
});
test('unknown speakers and invalid times are rejected', () => {
  assert.throws(() => appendTranscript([], { ...message, who: 'other' }), /speaker/);
  assert.throws(() => appendTranscript([], { ...message, time: 'yesterday' }), /time/);
});
test('plain text export labels speaker and uses an unambiguous timestamp', () => {
  assert.equal(formatTranscript(appendTranscript([], message), 'en'), '[2026-12-19T01:02:03.000Z] My side: Hello');
});
test('transcript export localizes speaker labels', () => {
  assert.match(formatTranscript(appendTranscript([], { ...message, who: 'them' }), 'ja'), /相手側: Hello$/);
});
test('empty transcripts export as empty text', () => assert.equal(formatTranscript([], 'en'), ''));
test('transcript recovery filters corrupt entries', () => {
  assert.equal(readTranscript(JSON.stringify([message, {}, null])).length, 1);
  assert.deepEqual(readTranscript('broken'), []);
});
test('black and white contrast is 21 to 1', () => assert.equal(contrastRatio('#000000', '#ffffff'), 21));
test('identical colors have contrast 1', () => assert.equal(contrastRatio('#123456', '#123456'), 1));
test('contrast calculation is symmetric', () => assert.equal(contrastRatio('#aabbcc', '#001122'), contrastRatio('#001122', '#aabbcc')));
test('malformed colors are rejected', () => assert.throws(() => contrastRatio('red', '#ffffff'), /color/));
for (const [name, theme] of Object.entries(THEMES)) {
  test(`${name} theme text, muted text, controls, and focus meet contrast requirements`, () => {
    for (const surface of [theme.bg, theme.surface, theme.soft]) {
      for (const ink of [theme.text, theme.muted, theme.accent]) assert.ok(contrastRatio(ink, surface) >= 4.5, `${ink} on ${surface}`);
      assert.ok(contrastRatio(theme.border, surface) >= 3);
      assert.ok(contrastRatio(theme.focus, surface) >= 3);
    }
    assert.ok(contrastRatio(theme.onAccent, theme.accent) >= 4.5);
  });
}
test('unsafe saved settings fall back to accessible defaults', () => {
  assert.deepEqual(normalizePreferences({ mode: 'bad', language: 'xx', scale: 20, theme: 'red', spacing: 'yes', both: 1 }), {
    mode: 'table', language: 'en', scale: 1, theme: 'system', spacing: false, both: false,
  });
});
test('valid display settings survive normalization', () => {
  const prefs = { mode: 'side', language: 'ja', scale: 1.5, theme: 'contrast', spacing: true, both: true };
  assert.deepEqual(normalizePreferences(prefs), prefs);
});
test('i18n falls back to English for an unknown language', () => assert.equal(t('xx', 'show'), 'Show'));
test('i18n has a readable fallback for an unknown key', () => assert.equal(t('ja', 'unknown-key'), 'unknown-key'));
test('sample is six alternating turns in either language and uses valid messages', () => {
  for (const lang of ['en', 'ja']) {
    const script = sampleScript(lang);
    assert.deepEqual(script.map(m => m.who), ['me', 'them', 'me', 'them', 'me', 'them']);
    assert.ok(script.every(m => m.parts[0].lang === lang));
    assert.equal(script.reduce((log, m) => appendTranscript(log, { ...m, time: instant }), []).length, 6);
  }
});
test('samples return independent values so edits cannot corrupt later runs', () => {
  const script = sampleScript('en');
  script[0].parts[0].text = 'changed';
  assert.notEqual(sampleScript('en')[0].parts[0].text, 'changed');
});
test('speech results separate final messages from interim preview', () => {
  assert.deepEqual(speechResults([{ text: ' Ready ', isFinal: true }, { text: 'please', isFinal: false }, { text: ' wait', isFinal: false }]), { finals: ['Ready'], interim: 'please wait' });
});
test('speech results ignore whitespace and split overlong final text without loss', () => {
  const result = speechResults([{ text: ' ', isFinal: true }, { text: '薬'.repeat(1201), isFinal: true }]);
  assert.equal(result.finals.length, 2);
  assert.equal(result.finals.join(''), '薬'.repeat(1201));
  assert.ok(result.finals.every(s => [...s].length <= MAX_MESSAGE_LENGTH));
});
test('recognition batches do not append previously finalized results twice', () => {
  const first = recognitionBatch([{ text: 'Hello', isFinal: true }, { text: 'Can', isFinal: false }]);
  const second = recognitionBatch([{ text: 'Hello', isFinal: true }, { text: 'Can I help?', isFinal: true }], first.processed);
  assert.deepEqual(first.finals, ['Hello']);
  assert.equal(first.interim, 'Can');
  assert.deepEqual(second.finals, ['Can I help?']);
  assert.deepEqual(first.processed, [0]);
  assert.deepEqual(second.processed, [0, 1]);
});
test('interim corrections replace preview without becoming log entries', () => {
  const first = recognitionBatch([{ text: 'for', isFinal: false }]);
  const next = recognitionBatch([{ text: 'four', isFinal: false }], first.processed);
  assert.deepEqual(next.finals, []);
  assert.equal(next.interim, 'four');
  assert.deepEqual(next.processed, []);
});
test('a fresh recognition session accepts index zero again', () => {
  const results = [{ text: 'Hello', isFinal: true }];
  const first = recognitionBatch(results);
  assert.deepEqual(recognitionBatch(results, first.processed).finals, []);
  assert.deepEqual(recognitionBatch(results).finals, ['Hello']);
});
test('contrast formula distinguishes colors immediately around the AA threshold', () => {
  assert.ok(contrastRatio('#767676', '#ffffff') >= 4.5);
  assert.ok(contrastRatio('#777777', '#ffffff') < 4.5);
});
test('bilingual messages apply the length limit to the entire shown message', () => {
  assert.throws(() => appendTranscript([], { ...message, parts: [{ lang: 'en', text: 'a'.repeat(600) }, { lang: 'ja', text: '薬'.repeat(600) }] }), /length/);
});
test('invalid transcript languages and non-string text cannot be restored', () => {
  for (const parts of [[{ lang: 'xx', text: 'Hello' }], [{ lang: 'en', text: 12 }], []]) {
    assert.deepEqual(readTranscript(JSON.stringify([{ ...message, parts }])), []);
  }
});
test('transcript appending clones parts so subsequent edits cannot alter history', () => {
  const input = { ...message, parts: [{ lang: 'en', text: 'Original' }] };
  const log = appendTranscript([], input);
  input.parts[0].text = 'Changed';
  assert.equal(log[0].text, 'Original');
  assert.equal(log[0].parts[0].text, 'Original');
});
test('both languages provide every UI key without falling back to another language', () => {
  assert.deepEqual(Object.keys(UI.ja).sort(), Object.keys(UI.en).sort());
  for (const language of ['en', 'ja']) assert.ok(Object.values(UI[language]).every(value => typeof value === 'string' && value.length));
});
