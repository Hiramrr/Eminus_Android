import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@ui-sdk/core/web.css"
import "./styles/theme.css"
import "./styles/themes.css"
import "./styles/app.css"
import { App } from "./app/App"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
