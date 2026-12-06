import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const {
  patchHermesPath,
} = require("../../apps/mobile/plugins/with-hermes-path.cjs");

test("Hermes command is made relative on Windows and remains idempotent", () => {
  const source =
    'react {\n    hermesCommand = new File(["node"]).getParentFile().getAbsolutePath() + "/hermesc/%OS-BIN%/hermesc"\n}';
  const patched = patchHermesPath(source);
  assert.match(patched, /org\.gradle\.internal\.os\.OperatingSystem/);
  assert.match(patched, /relativize/);
  assert.equal(patchHermesPath(patched), patched);
});

test("unexpected Gradle templates fail closed", () => {
  assert.throws(() => patchHermesPath("react {}"));
});
