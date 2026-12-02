import "./polyfills"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@ui-sdk/core/web.css"
import "./styles/theme.css"
import "./styles/themes.css"
import "./styles/app.css"
import { App } from "./app/App"

// An outdated Android System WebView (no CSS cascade layers or :has) gets UI SDK styles it can read.
if (typeof (window as { CSSLayerBlockRule?: unknown }).CSSLayerBlockRule === "undefined" || !supportsHas()) {
  void import("./legacyStyles").then((m) => m.applyLegacyStyles())
}

function supportsHas() {
  try {
    return CSS.supports("selector(:has(*))")
  } catch {
    return false
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
