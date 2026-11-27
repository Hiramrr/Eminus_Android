import { Capacitor, CapacitorHttp } from "@capacitor/core"

export type HttpMethod = "GET" | "POST"

export interface HttpRequest {
  url: string
  method?: HttpMethod
  headers?: Record<string, string>
  data?: unknown
  responseType?: "json" | "text" | "blob"
  timeout?: number
  disableRedirects?: boolean
}

export interface HttpResponse {
  status: number
  data: unknown
  headers: Record<string, string>
  url: string
}

export const isNative = Capacitor.isNativePlatform()

const proxies: [string, string][] = [
  ["https://eminus.uv.mx", "/proxy/eminus"],
  ["https://dsia.uv.mx", "/proxy/dsia"],
  ["https://dsiapes.uv.mx", "/proxy/dsiapes"],
]

// In the browser the Vite dev server forwards requests to avoid CORS. On Android the
// request goes through CapacitorHttp, the platform HTTP client, never a web page.
export function routed(url: string): string {
  if (isNative) return url
  for (const [origin, prefix] of proxies) {
    if (url.startsWith(origin)) return prefix + url.slice(origin.length)
  }
  return url
}

function lowerKeys(headers: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(headers ?? {})) out[k.toLowerCase()] = String(v)
  return out
}

export async function request(req: HttpRequest): Promise<HttpResponse> {
  const method = req.method ?? "GET"
  if (isNative) {
    const res = await CapacitorHttp.request({
      url: req.url,
      method,
      headers: req.headers,
      data: req.data,
      responseType: req.responseType === "blob" ? "blob" : req.responseType === "text" ? "text" : "json",
      connectTimeout: req.timeout ?? 25_000,
      readTimeout: req.timeout ?? 25_000,
      disableRedirects: req.disableRedirects,
    })
    return { status: res.status, data: res.data, headers: lowerKeys(res.headers), url: res.url }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), req.timeout ?? 25_000)
  try {
    const headers = { ...req.headers }
    let body: BodyInit | undefined
    if (req.data instanceof FormData || typeof req.data === "string") body = req.data
    else if (req.data !== undefined) body = JSON.stringify(req.data)
    const res = await fetch(routed(req.url), {
      method,
      headers,
      body,
      cache: "no-store",
      credentials: "include",
      redirect: req.disableRedirects ? "manual" : "follow",
      signal: controller.signal,
    })
    const responseHeaders: Record<string, string> = {}
    res.headers.forEach((v, k) => (responseHeaders[k.toLowerCase()] = v))
    let data: unknown
    if (req.responseType === "blob") data = await res.blob()
    else {
      const text = await res.text()
      if (req.responseType === "text") data = text
      else {
        try {
          data = text ? JSON.parse(text) : null
        } catch {
          data = text
        }
      }
    }
    return { status: res.status, data, headers: responseHeaders, url: res.url }
  } finally {
    clearTimeout(timer)
  }
}
