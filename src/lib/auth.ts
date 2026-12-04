// Single-user password gate. Works in both the proxy (edge) and server actions.
export const AUTH_COOKIE = "portfolio_auth"

export async function authToken(password: string) {
  const data = new TextEncoder().encode(`crypto-portfolio:${password}`)
  const hash = await crypto.subtle.digest("SHA-256", data)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("")
}

/** True when no APP_PASSWORD is set (local dev) or the cookie matches. */
export async function isAuthed(cookieValue: string | undefined) {
  const pw = process.env.APP_PASSWORD
  if (!pw) return true
  return cookieValue === (await authToken(pw))
}
