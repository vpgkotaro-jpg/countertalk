# CounterTalk

**One device. Both sides. Every voice.**

CounterTalk is a small, static conversation board for a pharmacy, clinic, or public-office counter. Put one phone or tablet between two people: the far half of the screen is rotated so each person reads their own side upright. Either person can type, and their words appear in large text facing the other person.

Spoken conversations can be difficult to follow when they are fast, masked, or behind a screen. CounterTalk is intended for people who are deaf or hard of hearing, people who cannot speak clearly or comfortably—including people after a stroke, with ALS, a tracheostomy, or selective mutism—and people communicating in an unfamiliar language. It does not assume that hearing loss and speech difficulties are the same experience.

This is a working hackathon prototype, not a medical device or a substitute for a qualified interpreter. No user-testing results, impact statistics, or endorsements are claimed.

**Try it:** https://vpgkotaro-jpg.github.io/countertalk/ · **Source:** https://github.com/vpgkotaro-jpg/countertalk

## Built for Hack4Service: AcessHack (December 2026)

**Author:** Kotaro Kurosaki (Rikkyo University)

The project addresses an everyday accessibility barrier with a shared device, two readable orientations, reusable phrases, and a written record. The six-turn sample makes the core interaction available immediately without microphone permission or an account.

## Run locally

There are no dependencies to install and no build step. Use a static file server that serves JavaScript modules with a JavaScript MIME type. For example, from this folder, if Python is installed:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/` in a browser. Opening `index.html` directly with a `file:` URL is not supported because browsers restrict JavaScript module loading there.

For GitHub Pages, place the contents of this folder in a published directory. All runtime references are relative; there is no assumption that the app lives at `/`. A path such as `/repository/countertalk/` works without rewriting imports or the service worker scope. Deployment has **not** been performed as part of this delivery.

## How to use

1. Select English or Japanese. Put the device flat between the two people. Choose **Use side-by-side mode** for a laptop, keyboard, or screen reader. At narrow widths, the upright panes stack vertically.
2. On **My side**, type a message and press **Show**. It appears on **Their side**. The other person types into their own reply field and presses **Show reply**.
3. Pick a situation under **Quick phrases**. A phrase button immediately shows that phrase to the other person. **Show both languages** displays English and Japanese with language tags; this is bundled text, not machine translation.
4. Open **Add or edit your phrases** to save your own phrases. At least one language is required. Limits are 240 Unicode code points per language and 60 custom phrases. Edit and delete controls apply to your own phrases; built-in phrases stay available.
5. If supported, **Listen** starts browser speech recognition on Their side. It never starts automatically. Draft speech is visibly labeled and greyed; finalized text becomes a message. **Stop listening** or Escape stops the microphone session. Recognition may end on its own; press Listen again to restart.
6. Optionally select **Speak my messages aloud**. Each displayed language uses a corresponding speech language. A local voice is preferred when one is available. The sample stays silent.
7. Press or hold **Hold / tap to alert** to show “Please look at the screen” and pulse the far pane border. A native button also supports Enter and Space. The pulse runs once per second for three cycles. The banner remains for about eight seconds or until dismissed. Repeated taps while active extend the banner without restarting the pulse. Reduced motion uses a still banner.
8. Copy or download the transcript. **Clear** asks for confirmation, then removes the transcript, saved transcript, displayed messages, and typed drafts. **Keep on this device** is off initially. Turning it off removes the saved transcript while retaining the current in-memory conversation.

```text
                 STAFF / OTHER PERSON
                          |
         +--------------------------------+
         |          THEIR SIDE            |
         |       rotated 180 degrees      |
         |  reads my message              |
         |  types a reply / presses Listen|
         +--------------------------------+
         |            MY SIDE             |
         |            upright             |
         |  reads their reply             |
         |  types a message / presses Show|
         +--------------------------------+
                          |
                         ME

       One shared phone or tablet on the counter
```

Keyboard shortcuts: **Ctrl+Enter / Command+Enter** submits the focused message field; Enter alone inserts a new line. **Escape** stops recognition, sample playback, speech synthesis, and the attention call. Standard Tab, Shift+Tab, Enter, Space, and select-field keyboard controls operate the interface. DOM order always starts with My side, even when the visual order is flipped.

**Try the sample conversation** sends six fictional pharmacy turns through the same message-rendering and transcript path as real input, with a short delay between turns. With reduced motion enabled, all six appear immediately. A second press or Escape stops playback; starting to type, sending a phrase, switching language, or starting recognition also stops it. The sample is appended to the current transcript and follows its retention setting. It contains no dosage instructions or medical advice.

## Features and implementation

- Two layouts: opposing table panes, or two upright panes; preference is saved.
- Adaptive large text: a pure function chooses a size step using text, pane dimensions, scale, and spacing. Browser measurement refines it for the actual font. Long messages remain scrollable at the readable minimum instead of being clipped. Message limit: 1,200 Unicode code points.
- English and Japanese interface, phrases, speech language selection, and bilingual phrase display. A custom phrase with only one language uses that language's correct `lang` tag as a fallback.
- Three text scales; device-matched, light, dark, and black/yellow themes; optional letter, word, line, and paragraph spacing. Display settings and custom phrases are saved locally.
- Copy and UTF-8 `.txt` export. If clipboard permission is unavailable, a selectable manual-copy field appears.
- An in-memory transcript with speaker, local display time, language-tagged text, and a polite live log. Export timestamps use ISO 8601 UTC so they remain unambiguous.
- Microphone and speech capabilities are feature-detected. Unsupported browsers show an explanation and keep typing available.
- Bounded phrase validation and defensive recovery from malformed stored data. Storage failures show a visible warning without blocking typing.
- A small service worker precaches only this app's static files and only handles those file URLs. Cache names and local-storage keys are scoped to the app directory, so separate deployments do not overwrite each other.

## Offline operation

After the first successful load and the **Offline app files are ready** message, the cached app can be reopened offline at the same address. Typing, phrases, settings, transcript operations, and the sample do not need an internet connection.

Service workers require a supported browser and a secure context—normally HTTPS, or localhost/loopback for local development. Plain remote HTTP still supports typing but cannot guarantee offline reload. Private browsing, storage eviction, a failed first load, or cleared browser storage may remove offline availability. Browser speech services may need connectivity even when the app is cached.

When changing runtime files, increment the cache version in `sw.js`. An updated worker waits for existing app tabs to close before replacing their version. Offline reload and real service-worker installation have **not** yet been verified in a browser for this delivery; service-worker behavior is tested with controlled Cache API boundaries in Node.

## Privacy

CounterTalk has no accounts, cookies, analytics, tracking, external fonts, libraries, translation services, or application backend. Its application-initiated requests load only its own static files. Typed messages are never uploaded by CounterTalk. Values are inserted as text, not HTML.

The Listen button always has this visible notice next to it, translated when Japanese is selected:

> Speech recognition is provided by your browser. In Chrome the audio is sent to Google's servers for recognition. Typing always works and stays on this device.

Recognition is an optional browser service; it may send audio to its provider and is outside CounterTalk's storage and networking controls. Speech synthesis also depends on installed/browser voices: the app prefers a matching local voice, but some voices may send text to an online service. For a strictly local conversation, leave both speech features off.

Transcript retention is off by default and is separate from display preferences and custom phrases. An opted-in transcript is stored as ordinary, unencrypted local-storage data. On a shared device, turn retention off and clear the conversation before leaving. If storage deletion fails, follow the displayed warning and clear the site's storage in the browser. Copying and downloading create copies outside the app; Clear cannot remove those copies. The service worker never caches conversations or microphone audio.

## Accessibility verification

This is an implementation checklist, **not** a claim of WCAG conformance or completed accessibility testing.

### Automated checks actually run

- **56 pure-logic tests**: font fitting, Unicode limits, phrase add/edit/delete and malformed-data recovery, bilingual selection, transcript formatting and recovery, settings normalization, localization completeness, sample content, recognition interim/final separation, and duplicate-final suppression.
- **WCAG contrast formula tests**: all light, dark, and high-contrast palette text/muted/accent colors meet 4.5:1 against their designated background/surface/soft colors; primary-button text meets 4.5:1; borders and focus outlines meet 3:1 against adjacent surfaces. The DOM uses these same tested palette values. Outlines are offset onto the surrounding surface. These tests do not constitute a pixel-by-pixel rendered contrast audit.
- **8 service-worker tests**: app-only precaching under a sub-path, failed-install handling, scope-safe cache cleanup, cached responses, cache misses, query canonicalization, external-resource exclusion, and non-GET exclusion. No real network service is used by these tests.
- `node --check` on every JavaScript file.
- Static HTML inspection: file references resolve to existing relative files, IDs are unique, and label/description/skip-link targets exist.

### Implemented, still requiring browser and human verification

- Semantic header/main/footer, headings, explicit labels, a skip link, visible focus rings, and My side first in DOM order.
- Native keyboard-operable controls with intended minimum 44 × 44 CSS-pixel hit areas. Checkbox labels enlarge their hit area. Message panes are focusable for keyboard scrolling.
- `role="log"`, polite live announcements, speaker labels, `lang` on bilingual text, and explicit draft/status labels so information is not conveyed by color alone.
- Responsive styles intended for 320 CSS-pixel widths and 200% zoom. Narrow upright panes stack; inputs and controls wrap. A small phone, large text, or expanded spacing can require vertical scrolling; both full panes may not fit within one viewport.
- Reduced-motion behavior for sample playback and alerts; device color-scheme preference; forced-colors support.
- Spacing mode uses 0.12em letter spacing, 0.16em word spacing, 1.6 line height, and 2em paragraph spacing, based on WCAG 1.4.12 spacing values. Long content stays accessible through reflow or pane scrolling.
- Screen-reader focus, reading order, announcement timing, voice input, speech output, microphone permission handling, clipboard/download behavior, and touch interaction still need end-to-end testing.

### Checked in a real browser (11 December 2026, Chrome, scripted)

On the public page, driven by a script in desktop Chrome: the sample conversation plays and fills both panes and the transcript; typed messages from each side appear on the other side; a quick phrase is shown with one press; table mode rotates the far pane by 180° and side-by-side mode removes the rotation; English/Japanese switching updates the interface and `lang`; the high-contrast theme renders yellow on black; at a 320 CSS-pixel viewport there is no horizontal overflow; no visible button, select, or text field is smaller than 44 × 44 CSS pixels; Tab reaches My side before Their side; after the first load the page reloads and the sample runs with the network switched off; the console shows no errors.

**Screen-reader testing and real-counter testing have NOT been done yet.** Also not yet checked: 200% zoom, microphone permission and live speech recognition, speech output, clipboard copy and file download, touch devices, and browsers other than Chrome. A scripted check is not a substitute for testing with the people the tool is meant for.

A useful manual test session should exercise both layouts in both languages; keyboard-only phrase creation/edit/deletion; long text and spacing in each theme at 320px/200% zoom; VoiceOver or NVDA log reading; microphone denial and Escape during permission requests; reduced-motion sample and alerts; persistence opt-in/opt-out across reloads; and an offline reload after initial caching.

## Limitations

- Speech recognition and synthesis vary by browser, platform, voice availability, and permission settings. Recognition can be wrong: confirm names, amounts, medication instructions, and other important details with the other person.
- English and Japanese are the only bundled languages. Arbitrary typed text and custom phrases are not translated. The language selector supplies their speech language, so select the relevant language before speaking or typing.
- The font-fitting estimate is conservative; long text uses scrolling at the minimum size. Physical device angle, glare, and individual reading needs need real-counter evaluation.
- The transcript is not a verified medical record. It is not encrypted and is not intended to provide secure patient-record storage.
- The app uses modern JavaScript modules and web APIs. Direct `file:` loading is unsupported. HTTPS is recommended for offline installation, clipboard access, and browser speech features.
- Clearing a browser cache removes offline availability; local-storage deletion removes saved settings, phrases, and any opted-in transcript. Downloaded or copied transcripts are not removed by the app.

## Tech and files

Plain HTML, CSS, and vanilla JavaScript ES modules. No framework, bundler, external packages, or build process.

```text
index.html       Semantic interface and local asset references
styles.css       Layout, themes, focus, spacing, and motion preferences
app.js           DOM, browser APIs, events, and local persistence
core.js          Pure logic; no DOM or browser globals
phrases.js       Bundled English/Japanese phrases and sample conversation
sw.js            App-only, sub-path-scoped offline cache
icon.svg         Local application icon
tests/           Node built-in tests
package.json     ES module declaration; no dependencies
LICENSE          MIT license
```

## Run tests

Use a modern Node.js version with the built-in test runner (Node 20+), from this folder:

```sh
node --test tests/*.test.js
```

Check every JavaScript file without installing anything:

```sh
for file in ./*.js ./tests/*.js; do node --check "$file" || exit 1; done
```

The tests import `core.js` directly in Node and execute the service worker in an isolated VM with controlled cache/fetch boundaries. They do not access a microphone, external server, or personal data.

## AI assistance

OpenAI Codex and Anthropic Claude were used to write code under the author's direction. The author is responsible for the project. This disclosure does not imply independent testing, certification, or endorsement by either provider.

## License

MIT. Copyright © 2026 Kotaro Kurosaki. See [LICENSE](./LICENSE).
