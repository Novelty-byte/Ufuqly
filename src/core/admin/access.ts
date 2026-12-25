// Who may use /admin (UFUQLY_BUILD_NOTES.md section 6). Checked in src/proxy.ts, on every admin page and in every
// admin action: the login needs both the role the server gave it and an address that is still in ADMIN_EMAILS.

export type Claims = { sub?: string; email?: string; is_anonymous?: boolean; app_metadata?: object; amr?: unknown } | null | undefined;

/** ADMIN_EMAILS: addresses separated by commas. */
export function isAdminEmail(email: string | null | undefined, list: string | undefined): boolean {
  const wanted = email?.trim().toLowerCase();
  return Boolean(wanted) && (list ?? "").split(",").some((e) => e.trim().toLowerCase() === wanted);
}

/** The admin's address, or null for everyone else. The claims must come from a checked token. */
export function adminOf(claims: Claims, list: string | undefined): string | null {
  if (!claims || claims.is_anonymous || (claims.app_metadata as { role?: unknown } | undefined)?.role !== "admin" || !isAdminEmail(claims.email, list)) return null;
  // Emailed links only. Anyone can sign up with someone else's address and a password of their own, and the
  // Google button is for students: it never opens /admin, also not for an admin's own Google account.
  if (/password|oauth/.test(JSON.stringify(claims.amr ?? "password"))) return null;
  return (claims.email as string).toLowerCase();
}
