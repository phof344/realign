// Remove personal details from text before it leaves the PC (Phase 25). Applied to crash
// reports, bug-report logs and saved reports; the local log file itself is left as is.

const USER_PATH = /([A-Za-z]:[\\/]+Users[\\/]+)[^\\/\s"'`]+/gi;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Long digit runs (phone numbers, ids); short numbers like scores and timings are kept.
const LONG_NUMBER = /\b\d{9,}\b/g;

let userName: string | null = null;

/** Also scrub the Windows user name wherever it appears (from the home folder path). */
export function setScrubIdentity(homeDir: string): void {
  const name = homeDir.split(/[\\/]/).filter(Boolean).pop();
  userName = name && name.length >= 3 ? name : null;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function scrubText(text: string): string {
  let out = text
    .replace(USER_PATH, "$1<user>")
    .replace(EMAIL, "<email>")
    .replace(LONG_NUMBER, "<number>");
  if (userName) out = out.replace(new RegExp(escapeRegExp(userName), "gi"), "<user>");
  return out;
}

/** Scrub every string inside a JSON-serialisable value (e.g. a Sentry event). */
export function scrubDeep<T>(value: T): T {
  return JSON.parse(scrubText(JSON.stringify(value))) as T;
}
