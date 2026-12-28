import { createClient } from '@supabase/supabase-js';
import { getArea } from './area';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY — copy .env.example to .env.local and fill in your Supabase project values.'
  );
}

// Admin and staff each get their own session storage key. By default
// Supabase keeps one session synced across every tab of the same
// browser (sign in on one tab and every other tab picks it up) — fine
// for one person switching tabs, but it means an admin and a staff
// member can't be signed in at the same time on the same browser. Since
// the storage key is fixed per page load, and getArea() is decided once
// per tab (see lib/area.ts), each tab keeps its own independent session.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { storageKey: `sb-shiffy-${getArea()}-auth` },
  global: { fetch: fetchRenewingLogin },
});

/**
 * The login token lasts about an hour and is renewed in the background,
 * but a laptop that slept, a throttled tab or a wrong device clock can
 * still send an expired one ("JWT expired"). When the database says so,
 * renew the login once and repeat the request, so the sale or payment
 * goes through instead of failing.
 */
let renewing: Promise<string | null> | null = null;

function renewToken(): Promise<string | null> {
  renewing ??= supabase.auth
    .refreshSession()
    .then(({ data, error }) => (error ? null : data.session?.access_token ?? null))
    .catch(() => null)
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

async function fetchRenewingLogin(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, init);
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  // Never for the login service itself (that is what renews the token).
  if (res.status !== 401 || url.includes('/auth/v1/')) return res;
  const body = await res.clone().text().catch(() => '');
  if (!/jwt expired/i.test(body)) return res;

  const token = await renewToken();
  if (!token) return res;
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}

/** Turns "JWT expired" into words staff understand. */
export function friendlyError(message: string): string {
  return /jwt expired/i.test(message) ? 'Your login has expired. Please log out and log in again, then try once more.' : message;
}
