import react from "@vitejs/plugin-react"
import { miuvProxy } from "./src/core/miuvProxy.ts"
import { defineConfig } from "vitest/config"

const proxy = (target: string, secure = true) => ({
  target,
  changeOrigin: true,
  secure,
  rewrite: (path: string) => path.replace(/^\/proxy\/[a-z]+/, ""),
  cookieDomainRewrite: "localhost",
})

// The proxy is for browser development only. The Android build calls the APIs through CapacitorHttp.
// eminus.uv.mx currently serves a self-signed GoDaddy TLS Root CA - R1 certificate before the G2 cross-signed
// certificate, which makes Node's OpenSSL reject the chain (502) even though browsers and mobile OSes accept it.
export default defineConfig({
  plugins: [react()],
  // Android phones often run an outdated System WebView. Chrome 80 (Android 10 era) still gets
  // the syntax it understands; missing runtime APIs come from src/polyfills.ts.
  build: {
    target: ["es2020", "chrome80"],
  },
  server: {
    proxy: {
      "/proxy/eminus": proxy("https://eminus.uv.mx", false),
      "/proxy/miuv/dsiapes": miuvProxy("dsiapes"),
      "/proxy/miuv/dsia": miuvProxy("dsia"),
    },
  },
  test: {
    environment: "jsdom",
  },
})
