import { createElement } from "react"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { App } from "../src/app/App"
import { NavContext, type Navigation } from "../src/app/nav"
import type { Activity, Course, Row } from "../src/core/models"
import {
  buildReminders,
  defaultNotificationSettings,
  diffUpdates,
  extractTarget,
  notifications,
  stableNotificationId,
} from "../src/core/notifications"
import { campus } from "../src/core/store"
import { NotificationsScreen } from "../src/screens/profile/NotificationsScreen"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  history.replaceState(null, "", "/")
  notifications.consumeTarget()
})

const courses: Course[] = [
  { id: "101", title: "Internet de las Cosas (22201)", teacher: "Ana Pérez", current: true, favorite: false },
  { id: "202", title: "Álgebra Lineal", teacher: "Luis Ruiz", current: false, favorite: false },
]

const baseActivities: Activity[] = [
  {
    id: "101-1",
    courseID: "101",
    remoteID: "1",
    title: "Reporte de sensores",
    deadline: Date.now() + 48 * 60 * 60_000,
    submitted: false,
  },
  {
    id: "101-2",
    courseID: "101",
    remoteID: "2",
    title: "Práctica de laboratorio",
    deadline: Date.now() + 72 * 60 * 60_000,
    submitted: true,
  },
]

const readMessage: Row = {
  idMensaje: 10,
  idCurso: 101,
  leido: 1,
  asunto: "Bienvenida",
  remitente: { nombre: "Ana", paterno: "Pérez", materno: "" },
}

describe("notifications change detection", () => {
  it("establishes a silent baseline on first sync and stays silent when nothing changes", () => {
    const first = diffUpdates(undefined, {
      account: "zs1",
      courses,
      activities: baseActivities,
      messages: [readMessage],
    })
    expect(first.events).toEqual([])
    expect(first.baseline.activityIds).toEqual(["101-1", "101-2"])

    const second = diffUpdates(first.baseline, {
      account: "zs1",
      courses,
      activities: baseActivities,
      messages: [readMessage],
    })
    expect(second.events).toEqual([])
  })

  it("emits notifications with direct targets for new activity, new grade (including 0), and new unread message", () => {
    const { baseline } = diffUpdates(undefined, {
      account: "zs1",
      courses,
      activities: baseActivities,
      messages: [readMessage],
    })

    const nextActivities: Activity[] = [
      { ...baseActivities[0], grade: 0, maximumGrade: 10 },
      { ...baseActivities[1], grade: 9.5, maximumGrade: 10 },
      {
        id: "101-3",
        courseID: "101",
        remoteID: "3",
        title: "Proyecto final",
        deadline: Date.now() + 96 * 60 * 60_000,
        submitted: false,
      },
      {
        id: "202-9",
        courseID: "202",
        remoteID: "9",
        title: "Tarea curso anterior",
        submitted: false,
      },
    ]

    const unreadMessage: Row = {
      idMensaje: 11,
      idCurso: 101,
      leido: 0,
      asunto: "Cambio de salón",
      remitente: { nombre: "ANA", paterno: "PÉREZ", materno: "LUNA" },
    }
    const newReadMessage: Row = {
      idMensaje: 12,
      idCurso: 101,
      leido: 1,
      asunto: "Ya leído",
    }

    const result = diffUpdates(baseline, {
      account: "zs1",
      courses,
      activities: nextActivities,
      messages: [readMessage, unreadMessage, newReadMessage],
    })

    expect(result.events.map((e) => e.kind)).toEqual(["newGrade", "newGrade", "newActivity", "newMessage"])
    expect(result.events[0]).toMatchObject({
      title: "Nueva calificación",
      target: { tab: "activities", screen: "activity", params: { id: "101-1" } },
    })
    expect(result.events[0].body).toContain("0 / 10")
    expect(result.events[2]).toMatchObject({
      title: "Nueva actividad",
      target: { tab: "activities", screen: "activity", params: { id: "101-3" } },
    })
    expect(result.events[3]).toMatchObject({
      title: "Nuevo mensaje",
      target: { tab: "courses", screen: "courseMessage", params: { courseID: "101", messageID: "11" } },
    })

    // Re-running with the updated baseline produces zero duplicate notifications.
    const repeat = diffUpdates(result.baseline, {
      account: "zs1",
      courses,
      activities: nextActivities,
      messages: [readMessage, unreadMessage, newReadMessage],
    })
    expect(repeat.events).toEqual([])
  })

  it("schedules only upcoming reminders for pending, non-ready, non-archived activities in current courses", () => {
    const now = new Date(2026, 10, 27, 10, 0).getTime()
    const list: Activity[] = [
      { id: "101-1", courseID: "101", remoteID: "1", title: "Activa", deadline: now + 30 * 60 * 60_000, submitted: false },
      { id: "101-2", courseID: "101", remoteID: "2", title: "Entregada", deadline: now + 30 * 60 * 60_000, submitted: true },
      { id: "101-3", courseID: "101", remoteID: "3", title: "Lista", deadline: now + 30 * 60 * 60_000, submitted: false },
      { id: "101-4", courseID: "101", remoteID: "4", title: "Archivada", deadline: now + 30 * 60 * 60_000, submitted: false },
      { id: "202-1", courseID: "202", remoteID: "1", title: "Curso pasado", deadline: now + 30 * 60 * 60_000, submitted: false },
    ]
    const reminders = buildReminders(list, courses, ["101-3"], ["101-4"], defaultNotificationSettings, now)
    expect(reminders).toHaveLength(3)
    expect(reminders.every((r) => r.target.params?.id === "101-1")).toBe(true)
    expect(reminders[0].title).toBe("Vence en 24 horas")
    expect(reminders[2].title).toBe("Vence en 10 minutos")
  })

  it("extracts valid deep-link targets and produces stable positive IDs", () => {
    expect(extractTarget({ target: { tab: "activities", screen: "activity", params: { id: "101-1" } } })).toEqual({
      tab: "activities",
      screen: "activity",
      params: { id: "101-1" },
    })
    expect(extractTarget({ tab: "invalid", screen: "x" })).toBeUndefined()
    const id = stableNotificationId("new-activity:101-1")
    expect(id).toBeGreaterThan(0)
    expect(id).toBe(stableNotificationId("new-activity:101-1"))
  })
})

describe("notifications navigation and settings UI", () => {
  it("opens the exact activity directly when a notification target is dispatched", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    Object.defineProperty(Element.prototype, "getAnimations", { configurable: true, value: () => [] })
    history.replaceState(null, "", "/?demo")
    // Simulate cold-start notification tap before App renders.
    notifications.dispatchTarget({ tab: "activities", screen: "activity", params: { id: "101-1" } })
    render(createElement(App))

    await waitFor(() => {
      const panel = within(screen.getByRole("tabpanel"))
      expect(panel.getByRole("heading", { name: "Actividad", level: 1 })).toBeTruthy()
      expect(panel.getByText(/Práctica 3: subredes VLSM/i)).toBeTruthy()
    })
  })

  it("renders NotificationsScreen and persists interval changes", async () => {
    campus.startDemo()
    const nav: Navigation = {
      tab: "today",
      stack: [{ screen: "today" }, { screen: "profile" }, { screen: "notifications" }],
      push: () => {},
      pop: () => {},
      replace: () => {},
      selectTab: () => {},
    }
    render(createElement(NavContext.Provider, { value: nav }, createElement(NotificationsScreen)))
    expect(screen.getByRole("heading", { name: "Notificaciones", level: 1 })).toBeTruthy()
    expect(screen.getByText("Avisar cuando haya novedades")).toBeTruthy()
    expect(screen.getByText("Recordar entregas pendientes")).toBeTruthy()

    await notifications.updateSettings({ intervalMinutes: 60 })
    expect(notifications.get().settings.intervalMinutes).toBe(60)
    fireEvent.click(screen.getByRole("button", { name: "Atrás" }))
  })
})
