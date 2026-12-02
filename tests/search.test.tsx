import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { NavContext, type Navigation } from "../src/app/nav"
import { campus } from "../src/core/store"
import { sampleActivities, sampleCourses } from "../src/core/sample"
import { searchCampus } from "../src/screens/search/search"
import { SearchScreen } from "../src/screens/search/SearchScreen"
import { screens } from "../src/screens/search"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}

const agent = createAgent()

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
})

beforeEach(() => {
  campus.startDemo()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function makeNav(): Navigation {
  return {
    tab: "today",
    stack: [{ screen: "today" }, { screen: "search" }],
    push: vi.fn(),
    pop: vi.fn(),
    replace: vi.fn(),
    selectTab: vi.fn(),
  }
}

describe("searchCampus", () => {
  const courses = sampleCourses()
  const activities = sampleActivities()

  it("matches courses, teachers and activities case- and accent-insensitively", () => {
    const byCourseAccent = searchCampus(courses, activities, "calculo")
    expect(byCourseAccent.courses.map((c) => c.id)).toEqual(["103"])

    const byTeacher = searchCampus(courses, activities, "maria elena")
    expect(byTeacher.courses.map((c) => c.id)).toEqual(["102"])

    const byActivity = searchCampus(courses, activities, "practica vlsm")
    expect(byActivity.activities.map((a) => a.id)).toEqual(["101-1"])
  })
})

describe("SearchScreen", () => {
  it("exports search screen route", () => {
    expect(screens.search).toBe(SearchScreen)
  })

  it("navigates to course and activity results and filters by scope", async () => {
    const nav = makeNav()
    render(
      <NavContext.Provider value={nav}>
        <SearchScreen />
      </NavContext.Provider>,
    )

    const input = screen.getByRole("searchbox", { name: "Buscar en Eminus" })
    fireEvent.input(input, { target: { value: "martinez" } })

    fireEvent.click(screen.getByRole("button", { name: /Redes de Computadoras/i }))
    expect(nav.push).toHaveBeenCalledWith({ screen: "course", params: { courseID: "101" } })

    fireEvent.input(input, { target: { value: "vlsm" } })
    fireEvent.click(screen.getByRole("button", { name: /Práctica 3: subredes VLSM/i }))
    expect(nav.push).toHaveBeenCalledWith({ screen: "activity", params: { id: "101-1" } })
  })

  it("is operable by a ui-sdk agent", async () => {
    const nav = makeNav()
    render(
      <NavContext.Provider value={nav}>
        <SearchScreen />
      </NavContext.Provider>,
    )

    const initialComponents = agent.snapshot().filter((e) => !e.offPage && e.component !== "more")
    for (const entry of initialComponents) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    }
    expect(initialComponents.map((e) => e.label)).toContain("Buscar en Eminus")

    const result = await agent.act({
      steps: [
        { ref: "Buscar en Eminus", action: "setValue", args: ["calculo"] },
        { ref: "Filtrar resultados", action: "setValue", args: ["Cursos (1)"] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(screen.getByRole("button", { name: /Cálculo Integral/i })).toBeTruthy()
  })
})
