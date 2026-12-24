/**
 * Validate a post-sign-in `redirect` route param. Only in-app absolute paths are accepted, which
 * prevents open-redirects via deep links (e.g. echargex://sign-in?redirect=https://evil.example).
 * Auth routes are rejected to avoid sign-in loops.
 */
const AUTH_ROUTES = ['/sign-in', '/sign-up', '/forgot-password', '/onboarding'];

export function safeRedirect(raw: string | string[] | undefined | null): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || typeof value !== 'string') return null;
  let path: string;
  try {
    path = decodeURIComponent(value).trim();
  } catch {
    return null;
  }
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  if (/^\/[a-z][a-z0-9+.-]*:/i.test(path)) return null;
  const bare = path.split(/[?#]/)[0] ?? path;
  if (AUTH_ROUTES.includes(bare) || bare === '/') return null;
  return path;
}
