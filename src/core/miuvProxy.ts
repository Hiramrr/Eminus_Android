import type { IncomingMessage } from "node:http"
import type { ProxyOptions } from "vite"

export function rewriteMiUVProxyResponse(response: IncomingMessage, host: "dsia" | "dsiapes", reset = false) {
  const { headers, statusCode } = response
  delete headers["x-miuv-redirect-status"]
  if (statusCode && statusCode >= 300 && statusCode < 400 && headers.location) {
    headers["x-miuv-redirect-status"] = String(statusCode)
    response.statusCode = 200
    response.statusMessage = "OK"
  }
  headers["cache-control"] = "no-store"
  headers["content-type"] = "text/plain; charset=utf-8"
  headers["x-content-type-options"] = "nosniff"

  const cookies = (headers["set-cookie"] ?? []).map((cookie) => {
    const shared = /;\s*domain\s*=\s*\.?uv\.mx\s*(?:;|$)/i.test(cookie)
    const scoped = cookie.replace(/;\s*(?:domain|path)\s*=[^;]*/gi, "")
    return scoped + "; Path=" + (shared ? "/proxy/miuv" : "/proxy/miuv/" + host)
  })
  if (reset) {
    cookies.unshift(
      "ASP.NET_SessionId=; Max-Age=0; HttpOnly; Path=/proxy/miuv/dsia",
      "ASP.NET_SessionId=; Max-Age=0; HttpOnly; Path=/proxy/miuv/dsiapes",
      "UVCookie=; Max-Age=0; HttpOnly; Path=/proxy/miuv",
      "UVCookie=; Max-Age=0; HttpOnly; Path=/",
      "ASP.NET_SessionId=; Max-Age=0; HttpOnly; Path=/",
    )
  }
  if (cookies.length) headers["set-cookie"] = cookies
}

export function miuvProxy(host: "dsia" | "dsiapes"): ProxyOptions {
  return {
    target: `https://${host}.uv.mx`,
    changeOrigin: true,
    rewrite: (path) => path.slice(`/proxy/miuv/${host}`.length),
    configure: (proxy) => {
      proxy.on("proxyReq", (outgoing, incoming) => {
        outgoing.removeHeader("x-miuv-new-session")
        if (incoming.headers["x-miuv-new-session"] === "1") outgoing.removeHeader("cookie")
      })
      proxy.on("proxyRes", (response, incoming) => {
        rewriteMiUVProxyResponse(response, host, incoming.headers["x-miuv-new-session"] === "1")
      })
    },
  }
}
