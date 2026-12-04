import { defineConfig } from "@playwright/test";
import { createDemoE2EConfig } from "./scripts/demo/e2e-server.mjs";

export default defineConfig(createDemoE2EConfig(process.env));
