import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

const proxy = (target: string) => ({
  target,
  changeOrigin: true,
  secure: true,
  rewrite: (path: string) => path.replace(/^\/proxy\/[a-z]+/, ""),
  cookieDomainRewrite: "localhost",
})

// The proxy is for browser development only. The Android build calls the APIs through CapacitorHttp.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/proxy/eminus": proxy("https://eminus.uv.mx"),
      "/proxy/dsiapes": proxy("https://dsiapes.uv.mx"),
      "/proxy/dsia": proxy("https://dsia.uv.mx"),
    },
  },
  test: {
    environment: "jsdom",
  },
})
