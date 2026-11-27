import { Preferences } from "@capacitor/preferences"
import { SecureStorage } from "@aparajita/capacitor-secure-storage"
import { isNative } from "./http"

// Secrets (token, password) go to the Android Keystore; caches and preferences to Preferences.
export const secure = {
  async get<T>(key: string): Promise<T | undefined> {
    try {
      if (!isNative) {
        const raw = sessionStorage.getItem(`secure.${key}`)
        return raw ? (JSON.parse(raw) as T) : undefined
      }
      const value = await SecureStorage.get(key)
      return (value ?? undefined) as T | undefined
    } catch {
      return undefined
    }
  },
  async set(key: string, value: unknown): Promise<void> {
    if (!isNative) {
      sessionStorage.setItem(`secure.${key}`, JSON.stringify(value))
      return
    }
    await SecureStorage.set(key, value as string)
  },
  async remove(key: string): Promise<void> {
    try {
      if (!isNative) sessionStorage.removeItem(`secure.${key}`)
      else await SecureStorage.remove(key)
    } catch {
      /* already gone */
    }
  },
}

export const prefs = {
  async get<T>(key: string): Promise<T | undefined> {
    try {
      const { value } = await Preferences.get({ key })
      return value ? (JSON.parse(value) as T) : undefined
    } catch {
      return undefined
    }
  },
  async set(key: string, value: unknown): Promise<void> {
    await Preferences.set({ key, value: JSON.stringify(value) })
  },
  async remove(key: string): Promise<void> {
    await Preferences.remove({ key })
  },
}
