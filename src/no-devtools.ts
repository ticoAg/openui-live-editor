// react-lang loads its devtools from a CDN in development unless this is set first.
// This page holds people's data, so it loads nothing from elsewhere.
(globalThis as Record<symbol, unknown>)[Symbol.for("openui.devtools.autoMount")] = true;

export {};
