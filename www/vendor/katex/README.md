# KaTeX 0.19.1, bundled

Mathematical notation is authored as LaTeX and rendered with KaTeX (SPEC.md
§1.6). This copy is bundled so the web app, the Android APK, and the
single-file build all work offline with no CDN and no network request.

- Version 0.19.1, MIT license (see `LICENSE`).
- `katex.min.js` is the unmodified distribution file.
- `katex.min.css` is the distribution CSS with the woff/ttf font fallbacks
  dropped; the woff2 fonts it names are in `fonts/`.
- `scripts/build-single-file.mjs` embeds the JS, CSS, and fonts (data URIs)
  into the single-file build.
