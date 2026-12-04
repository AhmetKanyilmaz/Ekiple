import { EventEmitter } from "node:events";
import { PassThrough, Writable } from "node:stream";

export function demoEnvironment(overrides = {}) {
  return {
    DEMO_PROJECT_REF: "abcdefghijklmnopqrst",
    EXPECTED_DEMO_PROJECT_REF: "abcdefghijklmnopqrst",
    PRODUCTION_PROJECT_REF: "zyxwvutsrqponmlkjihgf",
    DEMO_DATABASE_URL:
      "postgresql://postgres:database-secret@db.abcdefghijklmnopqrst.supabase.co:5432/postgres",
    DEMO_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
    DEMO_SERVICE_ROLE_KEY: "service-role-secret",
    DEMO_OWNER_EMAIL: "owner@workforce-demo.invalid",
    DEMO_OWNER_PASSWORD: "owner-password-secret",
    ...overrides,
  };
}

export function processBoundary({ code = 0, error, stderr = "" } = {}) {
  const calls = [];
  const spawnImpl = (command, args, options) => {
    const call = { command, args, options, input: "" };
    calls.push(call);
    const child = new EventEmitter();
    child.stderr = new PassThrough();
    child.stdin = new Writable({
      write(chunk, _encoding, next) {
        call.input += chunk.toString();
        next();
      },
    });
    queueMicrotask(() => {
      if (error) child.emit("error", error);
      else {
        child.stderr.end(stderr);
        child.emit("close", code);
      }
    });
    return child;
  };
  return { calls, spawnImpl };
}
