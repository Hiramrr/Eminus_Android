import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { App as CapApp } from "@capacitor/app"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { Toast, ToastDescription, ToastRegion, ToastTitle } from "@ui-sdk/react/toast"
import { NavContext, type Navigation, type Route, type Tab } from "./nav"
import { screens } from "./registry"
import { notifications, useNotifications } from "../core/notifications"
import { share, useShare } from "../core/share"
import { campus, useCampus } from "../core/store"
import { applyAppearance } from "./appearance"
import { LoginScreen } from "../screens/login/LoginScreen"
import { Icon } from "../ui/Icon"
import { Empty, Loading, Screen } from "../ui/kit"

const tabs: { id: Tab; label: string; icon: string }[] = [
  { id: "today", label: "Hoy", icon: "sun" },
  { id: "activities", label: "Actividades", icon: "checklist" },
  { id: "courses", label: "Cursos", icon: "courses" },
  { id: "grades", label: "Calificaciones", icon: "grades" },
  { id: "miuv", label: "MiUV", icon: "id" },
]

type Stacks = Record<Tab, Route[]>

const rootStacks = (): Stacks => ({
  today: [{ screen: "today" }],
  activities: [{ screen: "activities" }],
  courses: [{ screen: "courses" }],
  grades: [{ screen: "grades" }],
  miuv: [{ screen: "miuv" }],
})

function Missing({ name }: { name: string }) {
  return (
    <Screen title="No disponible">
      <Empty title="Pantalla no encontrada" text={name} />
    </Screen>
  )
}

function TabStack({ tab, stack, nav }: { tab: Tab; stack: Route[]; nav: Omit<Navigation, "stack"> }) {
  const value = useMemo(() => ({ ...nav, stack }), [nav, stack])
  const top = stack[stack.length - 1]
  const Component = screens[top.screen]
  return (
    <NavContext.Provider value={value}>
      <div className="stack" key={`${tab}-${stack.length}-${top.screen}`}>
        {Component ? <Component params={top.params ?? {}} /> : <Missing name={top.screen} />}
      </div>
    </NavContext.Provider>
  )
}

function Main() {
  const [tab, setTab] = useState<Tab>("today")
  const [stacks, setStacks] = useState<Stacks>(rootStacks)
  const state = useRef({ tab, stacks })
  useEffect(() => {
    state.current = { tab, stacks }
  }, [tab, stacks])

  const update = useCallback((fn: (stack: Route[]) => Route[], target?: Tab) => {
    const t = target ?? state.current.tab
    setStacks((s) => ({ ...s, [t]: fn(s[t]) }))
  }, [])

  const nav = useMemo<Omit<Navigation, "stack">>(
    () => ({
      tab,
      push: (route) => update((s) => [...s, route]),
      pop: () => update((s) => (s.length > 1 ? s.slice(0, -1) : s)),
      replace: (route) => update((s) => [...s.slice(0, -1), route]),
      selectTab: (next, route) => {
        setTab(next)
        if (route) update(() => [rootStacks()[next][0], route], next)
      },
    }),
    [tab, update],
  )

  const pendingTarget = useNotifications().pendingTarget

  useEffect(() => {
    if (!pendingTarget) return
    const target = notifications.consumeTarget()
    if (!target) return
    nav.selectTab(target.tab, { screen: target.screen, params: target.params })
  }, [pendingTarget, nav])

  // A file shared from another app opens "Compartir en Eminus" once, also after signing in.
  const shared = useShare()
  const sharedBatch = shared.pending?.id
  useEffect(() => {
    if (!sharedBatch || shared.opened === sharedBatch) return
    share.markOpened(sharedBatch)
    nav.selectTab("activities", { screen: "share", params: { batch: sharedBatch } })
  }, [sharedBatch, shared.opened, nav])

  useEffect(() => {
    const handle = CapApp.addListener("backButton", () => {
      const { tab: current, stacks: all } = state.current
      if (all[current].length > 1) update((s) => s.slice(0, -1))
      else if (current !== "today") setTab("today")
      else void CapApp.exitApp()
    })
    return () => {
      void handle.then((h) => h.remove())
    }
  }, [update])

  return (
    <Tabs className="app-tabs" value={tab} onValueChange={(v) => v && setTab(v as Tab)}>
      <TabsList aria-label="Secciones" className="tab-bar">
        {tabs.map((t) => (
          <TabsTab
            key={t.id}
            value={t.id}
            className="tab-bar-item"
            onClick={() => {
              if (t.id === tab && stacks[t.id].length > 1) update((s) => s.slice(0, 1), t.id)
            }}
          >
            <span className="tab-bar-pill" aria-hidden="true">
              <Icon name={t.icon} size={21} strokeWidth={t.id === tab ? 2.2 : 1.85} />
            </span>
            <span className="tab-bar-label">{t.label}</span>
          </TabsTab>
        ))}
      </TabsList>
      {tabs.map((t) => (
        <TabsPanel key={t.id} value={t.id} className="tab-panel">
          <TabStack tab={t.id} stack={stacks[t.id]} nav={nav} />
        </TabsPanel>
      ))}
    </Tabs>
  )
}

export function App() {
  const status = useCampus().status
  useEffect(() => {
    void applyAppearance()
    void notifications.init()
    share.init()
    const demo = new URLSearchParams(location.search).has("demo")
    void campus.start(demo)
  }, [])

  return (
    <>
      {status === "starting" && <Loading label="Abriendo Eminus…" />}
      {status === "signedOut" && <LoginScreen />}
      {status === "signedIn" && <Main />}
      <ToastRegion className="toast-region">
        {() => (
          <Toast className="toast">
            <ToastTitle />
            <ToastDescription />
          </Toast>
        )}
      </ToastRegion>
    </>
  )
}
