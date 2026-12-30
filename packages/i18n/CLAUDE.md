# i18n

Translation catalogues for every UI string and content name (architecture §11).

- Keys are namespaced with `/` (`ui/button/next-turn`, `<content>/<id>/desc`); values are plain text.
- Content records carry `nameKey` and `descKey`; the core never translates.
- A missing key throws. Never fall back to the key text.
- Translations ship as data mods later; `en.json` is the only catalogue now.
- UI strings are checked by `lint/ui-strings.ts` (T-042b, design): a letter-bearing string literal in UI source or markup fails unless it is a catalogue key (`area/name`, which the test checks against `en.json`), a DOM or protocol token, or an import path, including Vite's `import.meta.glob` pattern and its options (`glob`, `query`, `import`). Use `english.t(key, { name })` for text with values.
- `lint/ui-strings.test.ts` scans `packages/client-web` and the placeholder skin manifest; it is the only place that reads UI files.
- `createElement("tag")` is a technical call for the lint: its first argument is an element name, not text.
