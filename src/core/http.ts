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
  ["https://dsia.uv.mx", "/proxy/miuv/dsia"],
  ["https://dsiapes.uv.mx", "/proxy/miuv/dsiapes"],
]

// In the browser the Vite dev server forwards requests to avoid CORS. On Android the
// request goes through CapacitorHttp, the platform HTTP client, never a web page.
export function routed(url: string): string {
  if (isNative) return url
  for (const [origin, prefix] of proxies) {
    if (url === origin || url.startsWith(origin + "/")) return prefix + url.slice(origin.length)
  }
  return url
}

function lowerKeys(headers: Record<string, string | string[]> | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(headers ?? {})) {
    const name = key.toLowerCase()
    out[name] = Array.isArray(value) ? (name === "location" ? value[0] ?? "" : value.join(", ")) : value
  }
  return out
}

export type NativeFormDataEntry =
  | { key: string; value: string; type: "string" }
  | { key: string; value: string; type: "base64File"; fileName: string; contentType: string }

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ""
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export async function serializeFormData(form: FormData): Promise<NativeFormDataEntry[]> {
  const entries: NativeFormDataEntry[] = []
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") {
      entries.push({ key, value, type: "string" })
    } else {
      const buffer = await value.arrayBuffer()
      entries.push({
        key,
        value: bytesToBase64(new Uint8Array(buffer)),
        type: "base64File",
        fileName: "name" in value && typeof value.name === "string" && value.name ? value.name : "archivo",
        contentType: value.type || "application/octet-stream",
      })
    }
  }
  return entries
}

export async function request(req: HttpRequest): Promise<HttpResponse> {
  const method = req.method ?? "GET"
  if (isNative) {
    const isForm = req.data instanceof FormData
    const headers = isForm ? { "Content-Type": "multipart/form-data", ...req.headers } : req.headers
    const data = isForm ? await serializeFormData(req.data as FormData) : req.data
    const res = await CapacitorHttp.request({
      url: req.url,
      method,
      headers,
      data,
      dataType: isForm ? "formData" : undefined,
      responseType: req.responseType === "blob" ? "blob" : req.responseType === "text" ? "text" : "json",
      connectTimeout: req.timeout ?? 25_000,
      readTimeout: req.timeout ?? 25_000,
      disableRedirects: req.disableRedirects,
    })
    return { status: res.status, data: res.data, headers: lowerKeys(res.headers), url: res.url || req.url }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), req.timeout ?? 25_000)
  try {
    const headers = { ...req.headers }
    let body: BodyInit | undefined
    if (req.data instanceof FormData || typeof req.data === "string") body = req.data
    else if (req.data !== undefined) body = JSON.stringify(req.data)
    const url = routed(req.url)
    const res = await fetch(url, {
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
    // The local proxy exposes MiUV redirect metadata without sending a browser redirect.
    const isMiUVProxy = /^\/proxy\/miuv\/dsia(?:pes)?\//.test(url)
    const proxyStatus = isMiUVProxy && req.disableRedirects ? Number(responseHeaders["x-miuv-redirect-status"]) : NaN
    const status = proxyStatus >= 300 && proxyStatus < 400 ? proxyStatus : res.status
    return { status, data, headers: responseHeaders, url: isMiUVProxy ? req.url : res.url || req.url }
  } finally {
    clearTimeout(timer)
  }
}
