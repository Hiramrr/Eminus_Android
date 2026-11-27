import { createContext, useContext, type ComponentType } from "react"

export type Tab = "today" | "activities" | "courses" | "grades" | "miuv"

export interface Route {
  screen: string
  params?: Record<string, string | undefined>
  title?: string
}

export interface Navigation {
  tab: Tab
  stack: Route[]
  push(route: Route): void
  pop(): void
  replace(route: Route): void
  selectTab(tab: Tab, route?: Route): void
}

export const NavContext = createContext<Navigation | null>(null)

export function useNav(): Navigation {
  const nav = useContext(NavContext)
  if (!nav) throw new Error("useNav outside NavContext")
  return nav
}

export interface ScreenProps {
  params: Record<string, string | undefined>
}

export type ScreenMap = Record<string, ComponentType<ScreenProps>>
