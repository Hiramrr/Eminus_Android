import type { CapacitorConfig } from "@capacitor/cli"

const config: CapacitorConfig = {
  appId: "io.github.hiramrr.eminus",
  appName: "Eminus",
  webDir: "dist",
  android: {
    allowMixedContent: false,
    // The bundle targets Chrome 80 (see vite.config.ts). Older WebViews get a page explaining how to update it.
    minWebViewVersion: 80,
  },
  server: {
    errorPath: "actualizar-webview.html",
  },
  plugins: {
    SystemBars: { insetsHandling: "css" },
    CapacitorHttp: { enabled: false },
    CapacitorCookies: { enabled: true },
    LocalNotifications: { iconColor: "#1F5EFF" },
  },
}

export default config
