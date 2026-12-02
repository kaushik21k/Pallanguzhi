import fs from "node:fs";
import path from "node:path";

const confirmation = "I_HAVE_CONFIRMED_THIS_IS_DISPOSABLE";
const blockedProjectRef = "vgbprsgfptditpcrnwvz";

function refuse(message) {
  console.error(`REFUSED: ${message}`);
  process.exit(2);
}

const envPath = path.join(process.cwd(), ".env.local");
const localEnv = fs.existsSync(envPath)
  ? Object.fromEntries(fs.readFileSync(envPath, "utf8").split(/\r?\n/).filter((line) => line && !line.trimStart().startsWith("#")).map((line) => {
      const index = line.indexOf("=");
      return index < 0 ? [line, ""] : [line.slice(0, index), line.slice(index + 1)];
    }))
  : {};
const env = { ...localEnv, ...process.env };
const url = env.PHASE41_DISPOSABLE_SUPABASE_URL;
const ref = env.PHASE41_DISPOSABLE_PROJECT_REF;
const serviceKey = env.PHASE41_DISPOSABLE_SUPABASE_SERVICE_ROLE_KEY;
const anonKey = env.PHASE41_DISPOSABLE_SUPABASE_ANON_KEY;

if (env.PALLANGUZHI_CONFIRM_DISPOSABLE_TEST_PROJECT !== confirmation) {
  refuse("set PALLANGUZHI_CONFIRM_DISPOSABLE_TEST_PROJECT only after confirming this is a separate disposable Supabase project.");
}
if (!url || !ref || !serviceKey || !anonKey) {
  refuse("provide PHASE41_DISPOSABLE_SUPABASE_URL, PHASE41_DISPOSABLE_PROJECT_REF, PHASE41_DISPOSABLE_SUPABASE_SERVICE_ROLE_KEY and PHASE41_DISPOSABLE_SUPABASE_ANON_KEY.");
}

let parsed;
try {
  parsed = new URL(url);
} catch {
  refuse("the disposable Supabase URL is invalid.");
}
if (parsed.protocol !== "https:" || parsed.hostname !== `${ref}.supabase.co`) {
  refuse("the HTTPS Supabase URL hostname must exactly match PHASE41_DISPOSABLE_PROJECT_REF.");
}
if (ref === blockedProjectRef) refuse("the configured active Supabase project is blocked from write-based tests.");
if (env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_URL === url && env.NEXT_PUBLIC_SUPABASE_URL.includes(blockedProjectRef)) {
  refuse("the active project cannot be used for disposable test writes.");
}

export const disposableProjectRef = ref;
export const testEnv = {
  ...env,
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
};
