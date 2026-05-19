#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const requiredKeys = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];

const env = loadEnvFile(join(process.cwd(), ".env.local"));
const missing = requiredKeys.filter((key) => !env[key]);

if (missing.length > 0) {
  console.error(`Missing required Supabase keys in .env.local: ${missing.join(", ")}`);
  process.exit(1);
}

for (const key of requiredKeys) {
  addEnv(key, env[key], "production");
  addEnv(key, env[key], "development");
}

console.log("Supabase Vercel environment variables are set for production and development.");
console.log("Run `vercel --prod --yes` to redeploy with the new values.");

function addEnv(key, value, target) {
  const result = spawnSync(
    "vercel",
    ["env", "add", key, target, "--value", value, "--yes", "--force"],
    {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
    },
  );

  if (result.status !== 0) {
    console.error(`Failed to set ${key} for ${target}.`);
    console.error(result.stderr || result.stdout);
    process.exit(result.status ?? 1);
  }
}

function loadEnvFile(path) {
  if (!existsSync(path)) {
    return {};
  }

  const values = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const equalsIndex = trimmed.indexOf("=");
    if (equalsIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, equalsIndex).trim();
    const rawValue = trimmed.slice(equalsIndex + 1).trim();
    values[key] = rawValue.replace(/^["']|["']$/g, "");
  }

  return values;
}
