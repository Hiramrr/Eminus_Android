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
}

export async function applyAppearance() {
  setAppearance(await loadAppearance())
}

export async function saveAppearance(settings: AppearanceSettings) {
  setAppearance(settings)
  await prefs.set("appearance", settings)
}
