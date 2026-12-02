import { SystemBars, SystemBarsStyle } from "@capacitor/core"
import { isNative } from "../core/http"
import { prefs } from "../core/storage"

// The Personalization screen (screens/profile) owns the theme list and writes this value.
export interface AppearanceSettings {
  theme: string
  scheme: "system" | "light" | "dark"
}

export const defaultAppearance: AppearanceSettings = { theme: "clasico", scheme: "system" }

export async function loadAppearance(): Promise<AppearanceSettings> {
  return { ...defaultAppearance, ...((await prefs.get<AppearanceSettings>("appearance")) ?? {}) }
}

export function setAppearance(settings: AppearanceSettings) {
  const root = document.documentElement
  root.dataset.theme = settings.theme
  if (settings.scheme === "system") delete root.dataset.scheme
  else root.dataset.scheme = settings.scheme

  if (isNative) {
    const style = settings.scheme === "dark" || (settings.theme === "oled" && settings.scheme !== "light")
      ? SystemBarsStyle.Dark
      : settings.scheme === "light" ? SystemBarsStyle.Light : SystemBarsStyle.Default
    void SystemBars.setStyle({ style }).catch(() => {})
  }
}

export async function applyAppearance() {
  setAppearance(await loadAppearance())
}

export async function saveAppearance(settings: AppearanceSettings) {
  setAppearance(settings)
  await prefs.set("appearance", settings)
}
