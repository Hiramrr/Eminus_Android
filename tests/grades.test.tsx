import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { NavContext, type Navigation, type Route } from "../src/app/nav"
import { campus } from "../src/core/store"
import type { Activity, Course } from "../src/core/models"
import { averageOf, formatActivityGrade, gradedInCourse, gradeTone, overallAverage } from "../src/screens/grades/calc"
import { GradesCourseScreen } from "../src/screens/grades/GradesCourseScreen"
import { GradesScreen } from "../src/screens/grades/GradesScreen"
import { screens } from "../src/screens/grades"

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

function makeNav(stack: Route[] = [{ screen: "grades" }]): Navigation {
  return {
    tab: "grades",
    stack,
    push: vi.fn(),
    pop: vi.fn(),
    replace: vi.fn(),
    selectTab: vi.fn(),
  }
}

describe("grades calculations", () => {
  const courses: Course[] = [
    { id: "c1", title: "REDES", teacher: "", current: true, favorite: false },
    { id: "c2", title: "INGLES", teacher: "", current: true, favorite: false },
    { id: "old", title: "ALGEBRA", teacher: "", current: false, favorite: false },
  ]

  const activities: Activity[] = [
    { id: "a1", courseID: "c1", remoteID: "1", title: "Lab 1", submitted: true, grade: 18, maximumGrade: 20, deadline: 200 },
    { id: "a2", courseID: "c1", remoteID: "2", title: "Quiz 1", submitted: true, grade: 0, maximumGrade: 10, deadline: 100 },
    { id: "a3", courseID: "c1", remoteID: "3", title: "Sin nota", submitted: false },
    { id: "a4", courseID: "old", remoteID: "4", title: "Final", submitted: true, grade: 10, maximumGrade: 10 },
  ]

  it("treats grade 0 as a valid graded activity", () => {
    const graded = gradedInCourse(activities, "c1")
    expect(graded.map((a) => a.id)).toEqual(["a1", "a2"])
    expect(formatActivityGrade(activities[1]!)).toBe("0 / 10")
  })

  it("normalizes scores with maximumGrade and excludes past courses from overall average", () => {
    // a1 = 18/20 = 0.9, a2 = 0/10 = 0.0 -> average = 4.5 / 10
    expect(averageOf(gradedInCourse(activities, "c1"))).toBeCloseTo(4.5, 5)
    expect(overallAverage(courses, activities)).toBeCloseTo(4.5, 5)
    expect(gradeTone(9)).toBe("success")
    expect(gradeTone(7.5)).toBe("accent")
    expect(gradeTone(6.2)).toBe("warning")
    expect(gradeTone(0)).toBe("danger")
  })
})

describe("GradesScreen & GradesCourseScreen", () => {
  it("exports grades and gradesCourse screen routes", () => {
    expect(screens.grades).toBe(GradesScreen)
    expect(screens.gradesCourse).toBe(GradesCourseScreen)
  })

  it("shows overall average, navigates to MiUV grades and course grade detail", () => {
    const nav = makeNav()
    render(
      <NavContext.Provider value={nav}>
        <GradesScreen />
      </NavContext.Provider>,
    )

    // Sample current graded activities: 9.5/10, 8/10, 7.2/10, 0/10 -> avg 6.175 -> "6.2"
    expect(screen.getByRole("img", { name: "Promedio 6.2 de 10" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: /Calificaciones de MiUV/i }))
    expect(nav.selectTab).toHaveBeenCalledWith("miuv", { screen: "miuvGrades" })

    fireEvent.click(screen.getByRole("button", { name: /Inglés II/i }))
    expect(nav.push).toHaveBeenCalledWith({ screen: "gradesCourse", params: { courseID: "104" } })
  })

  it("renders course graded activities including grade 0 and pushes activity detail", () => {
    const nav = makeNav([{ screen: "grades" }, { screen: "gradesCourse", params: { courseID: "104" } }])
    render(
      <NavContext.Provider value={nav}>
        <GradesCourseScreen params={{ courseID: "104" }} />
      </NavContext.Provider>,
    )

    expect(screen.getAllByText("0 / 10")).toHaveLength(2)
    fireEvent.click(screen.getByRole("button", { name: /Listening practice unit 4/i }))
    expect(nav.push).toHaveBeenCalledWith({ screen: "activity", params: { id: "104-10" } })
  })

  it("exposes named controls to ui-sdk agents", async () => {
    const nav = makeNav()
    render(
      <NavContext.Provider value={nav}>
        <GradesScreen />
      </NavContext.Provider>,
    )

    const components = agent.snapshot().filter((e) => !e.offPage && e.component !== "more")
    for (const entry of components) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    }
    const miuvEntry = components.find((e) => e.label.includes("Calificaciones de MiUV"))
    expect(miuvEntry).toBeTruthy()

    const result = await agent.act({
      steps: [{ ref: miuvEntry!.ref, action: "press" }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(nav.selectTab).toHaveBeenCalledWith("miuv", { screen: "miuvGrades" })
  })
})
