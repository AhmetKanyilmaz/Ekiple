import { spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// Unit-test command must never activate the optional real-DB acceptance probes.
const env = { ...process.env };
delete env.DEMO_TEST_DATABASE_URL;
delete env.DEMO_TEST_PSQL_CONTAINER;
delete env.DEMO_PSQL_CONTAINER;
const directory = new URL("./", import.meta.url);
const files = (await readdir(directory))
  .filter((file) => file.endsWith(".test.mjs"))
  .sort();
const child = spawn(
  process.execPath,
  ["--test", ...files.map((file) => fileURLToPath(new URL(file, directory)))],
  {
    shell: false,
    env,
    stdio: "inherit",
  },
);
child.once("error", () => {
  process.exitCode = 1;
});
child.once("close", (code) => {
  process.exitCode = code ?? 1;
});
