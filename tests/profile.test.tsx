import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { defaultAppearance, setAppearance } from "../src/app/appearance"
import { NavContext, type Navigation } from "../src/app/nav"
import { campus } from "../src/core/store"
import { AboutScreen } from "../src/screens/profile/AboutScreen"
import { PersonalizationScreen } from "../src/screens/profile/PersonalizationScreen"
import { ProfileScreen } from "../src/screens/profile/ProfileScreen"
import { screens } from "../src/screens/profile"
import { themes } from "../src/screens/profile/themes"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}

let allowConfirm = false
const agent = createAgent({
  allow: (step) => !step.confirm || allowConfirm,
})

beforeAll(() => {
  globalThis.__UI_SDK_STRICT__ = true
  HTMLElement.prototype.showPopover = function () {}
  HTMLElement.prototype.hidePopover = function () {}
  Element.prototype.getAnimations = () => []
  Element.prototype.scrollIntoView = function () {}
  Element.prototype.checkVisibility = () => true
  Element.prototype.getClientRects = () => [] as unknown as DOMRectList
  document.elementFromPoint = () => null
  document.elementsFromPoint = () => []
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  document.head.append(
    Object.assign(document.createElement("style"), {
      textContent: "[popover] { display: block !important }",
    }),
  )
})

beforeEach(() => {
  allowConfirm = false
  setAppearance(defaultAppearance)
  campus.startDemo()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function makeNav(screenName = "profile"): Navigation {
  return {
    tab: "today",
    stack: [{ screen: "today" }, { screen: screenName }],
    push: vi.fn(),
    pop: vi.fn(),
    replace: vi.fn(),
    selectTab: vi.fn(),
  }
}

function channel(hex: string, offset: number): number {
  const s = parseInt(hex.slice(offset, offset + 2), 16) / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5)
}

function contrast(a: string, b: string): number {
  const l1 = luminance(a)
  const l2 = luminance(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

describe("themes.css palettes and WCAG contrast", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles/themes.css"), "utf8")

  it("defines all eight themes with >= 4.5:1 contrast in light and dark modes", () => {
    expect(themes.map((t) => t.id)).toEqual([
      "clasico",
      "medianoche",
      "bosque",
      "atardecer",
      "oceano",
      "sakura",
      "grafito",
      "oled",
    ])

    for (const theme of themes) {
      const blockRe = new RegExp(`:root\\[data-theme="${theme.id}"\\]\\s*\\{([^}]*)\\}`)
      const block = css.match(blockRe)?.[1]
      expect(block, `Missing block for ${theme.id}`).toBeTruthy()

      const pair = (prop: string, fallback: [string, string]): [string, string] => {
        const m = block!.match(new RegExp(`${prop}:\\s*light-dark\\((#[0-9a-fA-F]{6}),\\s*(#[0-9a-fA-F]{6})\\)`))
        return m ? [m[1]!, m[2]!] : fallback
      }

      const [accentLight, accentDark] = pair("--accent", ["", ""])
      const [strongLight, strongDark] = pair("--accent-strong", ["", ""])
      const [onAccentLight, onAccentDark] = pair("--on-accent", ["", ""])
      const [surfaceLight, surfaceDark] = pair("--surface", ["#ffffff", "#171b22"])

      expect(contrast(onAccentLight, accentLight), `${theme.id} light on-accent/accent`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(onAccentDark, accentDark), `${theme.id} dark on-accent/accent`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(strongLight, surfaceLight), `${theme.id} light accent-strong/surface`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(strongDark, surfaceDark), `${theme.id} dark accent-strong/surface`).toBeGreaterThanOrEqual(4.5)
    }

    expect(css).toContain(":root[data-theme=\"oled\"]:not([data-scheme=\"light\"])")
    expect(css).toContain("#000000")
  })
})

describe("Profile, Personalization and About screens", () => {
  it("exports profile, personalization and about routes", () => {
    expect(screens.profile).toBe(ProfileScreen)
    expect(screens.personalization).toBe(PersonalizationScreen)
    expect(screens.about).toBe(AboutScreen)
  })

  it("shows profile info, triggers refresh, navigates to personalization/about, and confirms signOut", async () => {
    const nav = makeNav("profile")
    const refreshSpy = vi.spyOn(campus, "refresh").mockResolvedValue(undefined)
    const signOutSpy = vi.spyOn(campus, "signOut").mockResolvedValue(undefined)

    render(
      <NavContext.Provider value={nav}>
        <ProfileScreen />
      </NavContext.Provider>,
    )

    expect(screen.getByText("Alejandra Gómez Ramírez")).toBeTruthy()
    expect(screen.getByText("zs21000000@estudiantes.uv.mx")).toBeTruthy()
    expect(screen.getByText("zs21000000")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: /Actualizar ahora/i }))
    expect(refreshSpy).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole("button", { name: /Personalización/i }))
    expect(nav.push).toHaveBeenCalledWith({ screen: "personalization" })

    fireEvent.click(screen.getByRole("button", { name: /Acerca de/i }))
    expect(nav.push).toHaveBeenCalledWith({ screen: "about" })

    // Cancel keeps session signed in.
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }))
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(signOutSpy).not.toHaveBeenCalled()

    // Confirm signs out.
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }))
    fireEvent.click(screen.getByRole("button", { name: "Salir de la cuenta" }))
    await waitFor(() => expect(signOutSpy).toHaveBeenCalledTimes(1))
  })

  it("gates signOut confirmation for ui-sdk agents", async () => {
    const nav = makeNav("profile")
    const signOutSpy = vi.spyOn(campus, "signOut").mockResolvedValue(undefined)

    render(
      <NavContext.Provider value={nav}>
        <ProfileScreen />
      </NavContext.Provider>,
    )

    const refused = await agent.act({
      steps: [{ ref: "Cerrar sesión", action: "press", args: ["Salir de la cuenta"] }],
    })
    expect(refused.ok).toBe(false)
    expect(signOutSpy).not.toHaveBeenCalled()

    allowConfirm = true
    const approved = await agent.act({
      steps: [{ ref: "Cerrar sesión", action: "press", args: ["Salir de la cuenta"] }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    await waitFor(() => expect(signOutSpy).toHaveBeenCalledTimes(1))
  })

  it("lets a person and an agent pick a theme and color scheme and updates document datasets", async () => {
    const nav = makeNav("personalization")
    render(
      <NavContext.Provider value={nav}>
        <PersonalizationScreen />
      </NavContext.Provider>,
    )

    const components = agent.snapshot().filter((e) => !e.offPage && e.component !== "more")
    for (const entry of components) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    }
    const labels = components.map((e) => e.label)
    expect(labels).toContain("Modo de color")
    expect(labels).toContain("Tema de color")

    const result = await agent.act({
      steps: [
        { ref: "Modo de color", action: "setValue", args: ["Oscuro"] },
        { ref: "Tema de color", action: "setValue", args: ["OLED"] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(document.documentElement.dataset.theme).toBe("oled")
    expect(document.documentElement.dataset.scheme).toBe("dark")

    fireEvent.click(screen.getByRole("button", { name: "Restablecer personalización" }))
    expect(document.documentElement.dataset.theme).toBe("clasico")
    expect(document.documentElement.dataset.scheme).toBeUndefined()
  })

  it("renders AboutScreen with unofficial project notice", () => {
    const nav = makeNav("about")
    render(
      <NavContext.Provider value={nav}>
        <AboutScreen />
      </NavContext.Provider>,
    )

    expect(screen.getByText("Proyecto no oficial")).toBeTruthy()
    expect(screen.getByText(/no está afiliada ni respaldada por la Universidad Veracruzana/i)).toBeTruthy()
  })
})
