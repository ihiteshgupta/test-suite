#!/usr/bin/env node
// Thin shim — delegates to the compiled CLI.
import("../dist/index.js").catch((err) => {
  console.error("[mtest] failed to start. Did you run `npm run build`?");
  console.error(err);
  process.exit(1);
});
