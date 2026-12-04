import assert from "node:assert/strict";
import { test } from "node:test";
import { assertLocalDemoE2ETarget } from "./e2e-target.mjs";

const local = {
  DEMO_E2E: "true",
  DEMO_E2E_DISPOSABLE: "true",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55321",
};

test("accepts explicit disposable demo with loopback web and backend origins", () => {
  assert.doesNotThrow(() =>
    assertLocalDemoE2ETarget("http://localhost:3105", local),
  );
});

for (const [name, base, env] of [
  [
    "missing backend",
    "http://localhost:3105",
    { ...local, NEXT_PUBLIC_SUPABASE_URL: undefined },
  ],
  [
    "hosted backend behind local web",
    "http://localhost:3105",
    { ...local, NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co" },
  ],
  [
    "hosted admin origin",
    "http://localhost:3105",
    { ...local, SUPABASE_SERVER_URL: "https://demo.supabase.co" },
  ],
  ["hosted web", "https://demo.example.com", local],
  [
    "missing disposable acknowledgement",
    "http://localhost:3105",
    { ...local, DEMO_E2E_DISPOSABLE: undefined },
  ],
  [
    "disabled demo opt-in",
    "http://localhost:3105",
    { ...local, DEMO_E2E: "false" },
  ],
  [
    "hostname suffix spoof",
    "http://localhost:3105",
    { ...local, NEXT_PUBLIC_SUPABASE_URL: "http://localhost.example.com" },
  ],
  [
    "userinfo spoof",
    "http://localhost:3105",
    { ...local, NEXT_PUBLIC_SUPABASE_URL: "http://localhost@hosted.invalid" },
  ],
]) {
  test(`rejects ${name} before any request`, () => {
    assert.throws(
      () => assertLocalDemoE2ETarget(base, env),
      /local|disposable/i,
    );
  });
}
