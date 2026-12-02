import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { App } from "../src/app/App"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  history.replaceState(null, "", "/")
})

it("opens every bottom tab and returns from the demo detail screens", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  Object.defineProperty(Element.prototype, "getAnimations", { configurable: true, value: () => [] })
  history.replaceState(null, "", "/?demo")
  render(<App />)
  await screen.findByRole("heading", { name: "Hoy", level: 1 })

  const tabs = within(screen.getByRole("tablist", { name: "Secciones" }))
  const active = () => within(screen.getByRole("tabpanel"))
  const heading = (name: string | RegExp) => expect(active().getByRole("heading", { name, level: 1 })).toBeTruthy()
  const select = (name: string) => {
    const tab = tabs.getByRole("tab", { name })
    fireEvent.click(tab)
    expect(tab.getAttribute("aria-selected")).toBe("true")
    heading(name)
  }
  const open = (name: string | RegExp, title: string | RegExp) => {
    fireEvent.click(active().getByRole("button", { name }))
    heading(title)
  }
  const back = (title: string | RegExp) => open("Atrás", title)

  select("Hoy")
  open("Buscar", "Buscar")
  back("Hoy")
  open("Perfil", "Perfil")
  back("Hoy")

  select("Actividades")
  open(/^Práctica 3/, "Actividad")
  open(/preparar entrega|mi entrega/i, "Mi entrega")
  back("Actividad")
  back("Actividades")

  select("Cursos")
  open(/^Redes de Computadoras/i, /^Redes de Computadoras/i)
  back("Cursos")

  select("Calificaciones")
  select("MiUV")
  open(/^Credencial UV de /, "Credencial UV")
  back("MiUV")
  open(/^Horario/, "Horario")
  back("MiUV")
  open(/^Calificaciones/, "Calificaciones")
  back("MiUV")
  select("Hoy")
})
