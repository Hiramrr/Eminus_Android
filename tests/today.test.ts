import { createElement } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { NavContext, type Navigation, type Route, type Tab } from "../src/app/nav"
import { miuv } from "../src/core/miuv"
import { campus } from "../src/core/store"
import { greeting } from "../src/screens/today/greeting"
import { TodayScreen } from "../src/screens/today/TodayScreen"

function withNav(pushed: Route[], tabs: { tab: Tab; route?: Route }[] = []) {
  const nav: Navigation = {
    tab: "today",
    stack: [{ screen: "today" }],
    push: (r) => pushed.push(r),
    pop: () => {},
    replace: () => {},
    selectTab: (tab, route) => tabs.push({ tab, route }),
  }
  return render(createElement(NavContext.Provider, { value: nav }, createElement(TodayScreen)))
}

afterEach(cleanup)

describe("greeting", () => {
  it("uses the first name and the time of day", () => {
    const profile = { firstName: "MARÍA JOSÉ", lastNames: "", email: "" }
    expect(greeting({ profile }, new Date(2026, 0, 1, 9).getTime())).toBe("Buenos días, María")
    expect(greeting({ profile }, new Date(2026, 0, 1, 15).getTime())).toBe("Buenas tardes, María")
    expect(greeting({}, new Date(2026, 0, 1, 21).getTime())).toBe("Buenas noches")
  })
})

describe("Hoy in demo mode", () => {
  it("shows the summary, next deadline and agenda, and opens search, profile and an activity", () => {
    campus.startDemo()
    const pushed: Route[] = []
    withNav(pushed)
    expect(screen.getByText(/Alejandra/)).toBeTruthy()
    expect(screen.getByText("Siguiente entrega")).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Vencidas" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }))
    fireEvent.click(screen.getByRole("button", { name: "Perfil" }))
    fireEvent.click(screen.getByText("Siguiente entrega"))
    expect(pushed).toEqual([{ screen: "search" }, { screen: "profile" }, { screen: "activity", params: { id: "101-1" } }])
  })

  it("marks an activity as ready and moves it to Listas", () => {
    campus.startDemo()
    vi.spyOn(campus, "notify").mockImplementation(() => {})
    withNav([])
    const toggle = screen.getAllByRole("button", { name: "Marcar lista para enviar" })[0]
    fireEvent.click(toggle)
    expect(campus.state.ready).toHaveLength(1)
    fireEvent.click(screen.getByRole("radio", { name: "Listas" }))
    expect(screen.getByRole("button", { name: "Quitar de listas" })).toBeTruthy()
  })

  it("shows MiUV classes card and opens schedule and credential", async () => {
    campus.startDemo()
    await miuv.connect("demo", { demo: true, signedOut: false })
    const tabs: { tab: Tab; route?: Route }[] = []
    withNav([], tabs)
    expect(screen.getByRole("heading", { name: /^Clases / })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Credencial" }))
    fireEvent.click(screen.getByRole("button", { name: /^Abrir horario:/ }))
    expect(tabs[0]).toEqual({ tab: "miuv", route: { screen: "miuvCredential" } })
    expect(tabs[1]?.tab).toBe("miuv")
    expect(tabs[1]?.route?.screen).toBe("miuvSchedule")
    expect(tabs[1]?.route?.params?.day).toMatch(/^[1-7]$/)
  })

  it("shows Conecta MiUV card when MiUV is not connected", async () => {
    campus.startDemo()
    await miuv.connect("demo", { demo: true, signedOut: true })
    const tabs: { tab: Tab; route?: Route }[] = []
    withNav([], tabs)
    fireEvent.click(screen.getByText("Conecta MiUV"))
    expect(tabs).toEqual([{ tab: "miuv", route: undefined }])
  })
})
