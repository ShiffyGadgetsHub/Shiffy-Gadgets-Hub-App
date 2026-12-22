const STORAGE_KEY = 'shiffy-area';

export type Area = 'admin' | 'staff';

/**
 * Which "door" this browser TAB is using. Kept in sessionStorage, which
 * (unlike localStorage) is private to a single tab — and is inherited by
 * any tab opened from it via window.open(), e.g. a receipt opened from
 * the Notification page. This is what lets an admin stay signed in in
 * one tab while a staff member is signed in in another tab of the same
 * browser: see supabaseClient.ts, which gives each area its own Supabase
 * session storage key instead of sharing one across every tab.
 */
export function getArea(): Area {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  if (stored === 'admin' || stored === 'staff') return stored;
  const area: Area = window.location.pathname.startsWith('/staff') ? 'staff' : 'admin';
  sessionStorage.setItem(STORAGE_KEY, area);
  return area;
}

export function setArea(area: Area) {
  sessionStorage.setItem(STORAGE_KEY, area);
}

/**
 * A not-published-anywhere access key required in the URL to even see the
 * admin/staff login form — this is obscurity (keeps casual visitors, bots
 * and search engines from finding a login page exists at all), not real
 * access control. Anyone who inspects the built JS could still find the
 * expected value; actual account security is still entirely Supabase Auth.
 */
export function getAccessKey(area: Area): string | undefined {
  return area === 'staff' ? import.meta.env.VITE_STAFF_ACCESS_KEY : import.meta.env.VITE_ADMIN_ACCESS_KEY;
}

/**
 * Deliberately the *bare* path, with no key appended — every internal
 * redirect (RequireAuth, RequireAdmin, logging out) goes through this, and
 * if it auto-added the key, visiting the plain, guessable /admin or /staff
 * path while signed out would auto-forward anyone straight to a working,
 * correctly-keyed login form, defeating the entire point of the key. The
 * key must only ever come from a link the user already has saved/was given
 * directly — never injected by the app's own navigation.
 */
export function loginPathFor(area: Area): string {
  return area === 'staff' ? '/staff/login' : '/admin/login';
}

/**
 * Public link to the staff sign-in form, key included. The store chose to
 * show this on the landing page and the admin login page: the staff key is
 * no longer secret, but staff accounts are still protected by Supabase Auth.
 * The admin key is never exposed this way.
 */
export function staffLoginHref(): string {
  const key = getAccessKey('staff');
  return key ? `/staff/login?key=${encodeURIComponent(key)}` : '/staff/login';
}

const DEVICE_KEY_PREFIX = 'shiffy-access-';

/**
 * Whether this visit may see the `area` login form: either the URL carries
 * the right key, or this device has opened a correctly-keyed link before.
 * Remembering it per device is what lets the installed home-screen app
 * show the login form again after logging out (it has no address bar to
 * paste the link into). It never reveals the key to a device that hasn't
 * already been given it.
 */
export function hasLoginAccess(area: Area, urlKey: string | null): boolean {
  const required = getAccessKey(area);
  if (!required) return true;
  if (urlKey === required) {
    try {
      localStorage.setItem(DEVICE_KEY_PREFIX + area, required);
    } catch {
      /* storage unavailable — the URL key still works this time */
    }
    return true;
  }
  try {
    return localStorage.getItem(DEVICE_KEY_PREFIX + area) === required;
  } catch {
    return false;
  }
}
