import type { AppearanceSettings } from "../../app/appearance"

export type ThemeId =
  | "clasico"
  | "medianoche"
  | "bosque"
  | "atardecer"
  | "oceano"
  | "sakura"
  | "grafito"
  | "oled"

export interface ThemeOption {
  id: ThemeId
  name: string
  accentLight: string
  accentDark: string
  bgLight: string
  bgDark: string
  surfaceLight: string
  surfaceDark: string
  forcesDark?: boolean
}

export const themes: ThemeOption[] = [
  {
    id: "clasico",
    name: "Clásico",
    accentLight: "#0e7480",
    accentDark: "#2bb5c4",
    bgLight: "#f2f4f7",
    bgDark: "#0c0f14",
    surfaceLight: "#ffffff",
    surfaceDark: "#171b22",
  },
  {
    id: "medianoche",
    name: "Medianoche",
    accentLight: "#4c49cc",
    accentDark: "#8c8aff",
    bgLight: "#f2f3fa",
    bgDark: "#090b15",
    surfaceLight: "#ffffff",
    surfaceDark: "#141726",
  },
  {
    id: "bosque",
    name: "Bosque",
    accentLight: "#1d7a42",
    accentDark: "#3dc474",
    bgLight: "#f2f6f3",
    bgDark: "#0a100d",
    surfaceLight: "#ffffff",
    surfaceDark: "#141d18",
  },
  {
    id: "atardecer",
    name: "Atardecer",
    accentLight: "#c03a1c",
    accentDark: "#ff7a59",
    bgLight: "#faf4f2",
    bgDark: "#120d0c",
    surfaceLight: "#ffffff",
    surfaceDark: "#1d1615",
  },
  {
    id: "oceano",
    name: "Océano",
    accentLight: "#086f8f",
    accentDark: "#32b4da",
    bgLight: "#f0f6f9",
    bgDark: "#080f14",
    surfaceLight: "#ffffff",
    surfaceDark: "#121c24",
  },
  {
    id: "sakura",
    name: "Sakura",
    accentLight: "#b83363",
    accentDark: "#f27ea7",
    bgLight: "#faf3f6",
    bgDark: "#120c10",
    surfaceLight: "#ffffff",
    surfaceDark: "#1e151a",
  },
  {
    id: "grafito",
    name: "Grafito",
    accentLight: "#474e5c",
    accentDark: "#a6aebf",
    bgLight: "#f3f4f6",
    bgDark: "#0d0e12",
    surfaceLight: "#ffffff",
    surfaceDark: "#181a20",
  },
  {
    id: "oled",
    name: "OLED",
    accentLight: "#8228b5",
    accentDark: "#cf7dff",
    bgLight: "#f6f3f9",
    bgDark: "#000000",
    surfaceLight: "#ffffff",
    surfaceDark: "#0e0e12",
    forcesDark: true,
  },
]

export const schemes: { value: AppearanceSettings["scheme"]; label: string }[] = [
  { value: "system", label: "Sistema" },
  { value: "light", label: "Claro" },
  { value: "dark", label: "Oscuro" },
]

export function themeName(id: string): string {
  return themes.find((t) => t.id === id)?.name ?? "Clásico"
}

export function schemeLabel(scheme: AppearanceSettings["scheme"]): string {
  return schemes.find((s) => s.value === scheme)?.label ?? "Sistema"
}
