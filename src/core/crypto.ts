export const APP_KEY = "ow7dxys8glfor9tnc2ansdfo1etkgjcv"

function randomBytes(count: number): Uint8Array {
  const bytes = new Uint8Array(count)
  crypto.getRandomValues(bytes)
  return bytes
}

function toBase64(bytes: Uint8Array): string {
  let binary = ""
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

// Same envelope as the official CryptoJS form: base64(salt ‖ iv ‖ AES-256-CBC(PKCS7)),
// key from PBKDF2-HMAC-SHA1 with 100 iterations.
export async function sealPassword(
  password: string,
  options: { key?: string; salt?: Uint8Array; iv?: Uint8Array } = {},
): Promise<string> {
  const salt = options.salt ?? randomBytes(16)
  const iv = options.iv ?? randomBytes(16)
  const encoder = new TextEncoder()
  const base = await crypto.subtle.importKey("raw", encoder.encode(options.key ?? APP_KEY), "PBKDF2", false, [
    "deriveKey",
  ])
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-1", salt: salt as BufferSource, iterations: 100 },
    base,
    { name: "AES-CBC", length: 256 },
    false,
    ["encrypt"],
  )
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-CBC", iv: iv as BufferSource }, key, encoder.encode(password.trim())),
  )
  const out = new Uint8Array(salt.length + iv.length + cipher.length)
  out.set(salt, 0)
  out.set(iv, salt.length)
  out.set(cipher, salt.length + iv.length)
  return toBase64(out)
}

export interface TokenClaims {
  exp?: number
  account?: string
}

export function readToken(token: string): TokenClaims {
  const parts = token.split(".")
  if (parts.length !== 3) return {}
  try {
    let body = parts[1].replace(/-/g, "+").replace(/_/g, "/")
    body += "=".repeat((4 - (body.length % 4)) % 4)
    const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
    const account = ["nameid", "unique_name", "sub", "email", "idPersona", "matricula"]
      .map((k) => (claims[k] == null ? "" : String(claims[k]).trim()))
      .find((v) => v !== "")
    const exp = typeof claims.exp === "number" ? claims.exp : Number(claims.exp) || undefined
    return { exp, account }
  } catch {
    return {}
  }
}
