import { createElement } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { NavContext, type Navigation, type Route } from "../src/app/nav"
import { EminusAPI } from "../src/core/api"
import { campus } from "../src/core/store"
import { ActivityScreen } from "../src/screens/activities/ActivityScreen"
import { DeliveryScreen } from "../src/screens/activities/DeliveryScreen"
import type { Activity, Course } from "../src/core/models"
import {
  agenda,
  chip,
  deliveryMatches,
  deliveryWindow,
  grouped,
  listed,
  nextDue,
  remaining,
  sendDelivery,
  status,
  summary,
  type DeliveryAPI,
} from "../src/screens/activities/logic"

const hour = 3_600_000
const day = 24 * hour
const now = new Date(2026, 10, 26, 10, 0).getTime()

const course = (id: string, current = true): Course => ({ id, title: `Curso ${id}`, teacher: "", current, favorite: false })
const act = (id: string, deadline: number | undefined, extra: Partial<Activity> = {}): Activity => ({
  id: `1-${id}`,
  courseID: "1",
  remoteID: id,
  title: `Actividad ${id}`,
  deadline,
  submitted: false,
  ...extra,
})

const base = {
  courses: [course("1"), course("2", false)],
  activities: [
    act("1", now + 2 * hour),
    act("2", now + day + hour),
    act("3", now - day),
    act("4", now - 20 * day),
    act("5", undefined),
    act("6", now + 3 * day, { submitted: true }),
    act("7", now + 4 * day),
    act("8", now + 5 * day),
    { ...act("9", now + day), courseID: "2", id: "2-9" },
  ],
  ready: ["1-7"],
  archived: ["1-8"],
}

describe("agenda", () => {
  it("pending skips submitted, ready, archived, past courses and two-week-old deadlines", () => {
    expect(agenda(base, "pending", now).map((a) => a.remoteID)).toEqual(["3", "1", "2", "5"])
  })

  it("ready and archived follow the local marks", () => {
    expect(agenda(base, "ready", now).map((a) => a.remoteID)).toEqual(["7"])
    expect(agenda(base, "archived", now).map((a) => a.remoteID)).toEqual(["8"])
  })

  it("groups by due date and counts the summary", () => {
    const groups = grouped(agenda(base, "pending", now), now)
    expect(groups.map((g) => g.group)).toEqual(["Vencidas", "Hoy", "Mañana", "Sin fecha límite"])
    expect(summary(groups)).toMatchObject({ pending: 4, week: 2, overdue: 1, first: "Vencidas", firstThisWeek: "Hoy" })
    expect(nextDue(groups)?.remoteID).toBe("1")
  })
})

describe("activities list", () => {
  it("puts submitted and ready in Listas, keeps old overdue in Pendientes", () => {
    expect(listed(base, "pending").map((a) => a.remoteID)).toEqual(["4", "3", "1", "2", "5"])
    expect(listed(base, "ready").map((a) => a.remoteID)).toEqual(["6", "7"])
    expect(listed(base, "archived").map((a) => a.remoteID)).toEqual(["8"])
  })

  it("filters by course, including past ones", () => {
    expect(listed(base, "pending", "2").map((a) => a.id)).toEqual(["2-9"])
  })
})

describe("formatting", () => {
  it("describes deadlines like iOS", () => {
    expect(chip(act("1", now + 2 * hour), now)).toBe("Hoy, 12:00")
    expect(chip(act("2", now + day + hour), now)).toBe("Mañana, 11:00")
    expect(chip(act("3", now - day), now)).toBe("Venció ayer")
    expect(chip(act("5", undefined), now)).toBe("Sin fecha")
    expect(remaining(now + 26 * hour, now)).toBe("Falta 1 d 2 h")
    expect(remaining(now + 3 * hour + 5 * 60_000, now)).toBe("Faltan 3 h 5 min")
    expect(remaining(now + 30_000, now)).toBe("Menos de un minuto")
  })
})

describe("delivery status", () => {
  const empty = { id: "0", teamID: "0", rubricID: "0", isTeamActivity: false, text: "", feedback: "", files: [], reviewFiles: [] }
  it("reads grade, submission, draft and overdue", () => {
    expect(status(act("1", now + day, { grade: 9 }), undefined, now)).toBe("graded")
    expect(status(act("1", now + day, { submitted: true }), undefined, now)).toBe("submitted")
    expect(status(act("1", now + day), { ...empty, id: "55", submitted: true }, now)).toBe("submitted")
    expect(status(act("1", now + day), { ...empty, id: "55" }, now)).toBe("draft")
    expect(status(act("1", now - day), empty, now)).toBe("overdue")
    expect(status(act("1", now + day), empty, now)).toBe("notSubmitted")
  })

  it("offers the right delivery button", () => {
    expect(deliveryWindow(act("1", now + day), "notSubmitted", now)).toMatchObject({ title: "Preparar entrega", prominent: true })
    expect(deliveryWindow(act("1", now + day), "draft", now)).toMatchObject({ title: "Continuar borrador" })
    expect(deliveryWindow(act("1", now - day), "overdue", now)).toMatchObject({ visible: false })
    expect(deliveryWindow(act("1", now - day, { submitted: true }), "submitted", now)).toMatchObject({ title: "Ver mi entrega", prominent: false })
    expect(deliveryWindow(act("1", now + day), "submitted", now)).toMatchObject({ title: "Ver mi entrega", prominent: true })
  })
})

function fakeAPI(failing: string[] = []) {
  const calls: string[] = []
  const api: DeliveryAPI = {
    createDelivery: vi.fn(async () => {
      calls.push("create")
      return "41"
    }),
    saveDelivery: vi.fn(async (_a, d, text: string, draft: boolean, hasAttachments: boolean) => {
      calls.push(`save:${d.id}:${draft ? 1 : 0}:${hasAttachments ? 1 : 0}:${text}`)
      return d.id === "0" ? "77" : d.id
    }),
    upload: vi.fn(async (_a, d, file: { name: string }) => {
      calls.push(`upload:${d.id}:${file.name}`)
      if (failing.includes(file.name)) throw new Error("Código 500")
    }),
  }
  return { api, calls }
}

const ref = { courseID: "1", remoteID: "5" }
const file = (name: string) => ({ key: name, name, type: "application/pdf", data: new Blob(["x"]) })

describe("sendDelivery", () => {
  const legacyNew = { id: "0", teamID: "0", isTeamActivity: false }
  const teamNew = { id: "0", teamID: "5", isTeamActivity: true }

  it("individual activity creates a draft if needed, uploads files, and saves with tieneAdjuntos", async () => {
    const { api, calls } = fakeAPI()
    const uploaded: string[] = []
    const result = await sendDelivery(api, ref, legacyNew, "hola", [file("a.pdf"), file("b.pdf")], false, {
      uploaded: (k) => uploaded.push(k),
    })
    expect(calls).toEqual(["create", "upload:41:a.pdf", "upload:41:b.pdf", "save:41:0:1:hola"])
    expect(uploaded).toEqual(["a.pdf", "b.pdf"])
    expect(result).toEqual({ id: "41", submitted: true, uploadedNames: ["a.pdf", "b.pdf"], failed: [] })
  })

  it("individual activity with existing id skips createDelivery and saves draft with files", async () => {
    const { api, calls } = fakeAPI()
    const result = await sendDelivery(api, ref, { id: "41", teamID: "0", isTeamActivity: false }, "borrador", [file("a.pdf")], true)
    expect(calls).toEqual(["upload:41:a.pdf", "save:41:1:1:borrador"])
    expect(result.submitted).toBe(false)
  })

  it("individual activity leaves failed uploads pending and tracks prior uploads on retry", async () => {
    const first = fakeAPI(["b.pdf"])
    const r1 = await sendDelivery(first.api, ref, legacyNew, "hola", [file("a.pdf"), file("b.pdf")], false)
    expect(first.calls).toEqual(["create", "upload:41:a.pdf", "upload:41:b.pdf"])
    expect(r1).toEqual({
      id: "41",
      submitted: false,
      uploadedNames: ["a.pdf"],
      failed: [{ key: "b.pdf", name: "b.pdf", error: "Código 500" }],
    })

    // Retry with existing id and previously uploaded count, even if b.pdf was removed
    const second = fakeAPI()
    const r2 = await sendDelivery(second.api, ref, { id: "41", teamID: "0", isTeamActivity: false }, "hola", [], false, {}, 1)
    expect(second.calls).toEqual(["save:41:0:1:hola"])
    expect(r2.submitted).toBe(true)
  })

  it("team activity sends text only in one request", async () => {
    const { api, calls } = fakeAPI()
    const result = await sendDelivery(api, ref, teamNew, "hola", [], false)
    expect(calls).toEqual(["save:0:0:0:hola"])
    expect(result).toEqual({ id: "77", submitted: true, uploadedNames: [], failed: [] })
  })

  it("team activity with files saves a draft, uploads each and submits with the same id", async () => {
    const { api, calls } = fakeAPI()
    const uploaded: string[] = []
    const result = await sendDelivery(api, ref, teamNew, "hola", [file("a.pdf"), file("b.pdf")], false, {
      uploaded: (k) => uploaded.push(k),
    })
    expect(calls).toEqual(["save:0:1:1:hola", "upload:77:a.pdf", "upload:77:b.pdf", "save:77:0:1:hola"])
    expect(uploaded).toEqual(["a.pdf", "b.pdf"])
    expect(result.submitted).toBe(true)
  })

  it("team draft with files does not submit", async () => {
    const { api, calls } = fakeAPI()
    await sendDelivery(api, ref, { id: "12", teamID: "3", isTeamActivity: true }, "", [file("a.pdf")], true)
    expect(calls).toEqual(["save:12:1:1:", "upload:12:a.pdf"])
  })

  it("team activity keeps failed uploads pending and leaves the delivery as a draft", async () => {
    const { api, calls } = fakeAPI(["b.pdf"])
    const result = await sendDelivery(api, ref, teamNew, "hola", [file("a.pdf"), file("b.pdf")], false)
    expect(calls).toEqual(["save:0:1:1:hola", "upload:77:a.pdf", "upload:77:b.pdf"])
    expect(result).toEqual({
      id: "77",
      submitted: false,
      uploadedNames: ["a.pdf"],
      failed: [{ key: "b.pdf", name: "b.pdf", error: "Código 500" }],
    })
  })
})

describe("deliveryMatches", () => {
  const verified = {
    id: "41",
    teamID: "0",
    rubricID: "0",
    isTeamActivity: false,
    submitted: true,
    text: "<p>Hola &amp; mundo<br>linea 2</p>",
    feedback: "",
    files: [{ id: "1", name: "Tarea_1.pdf", url: "https://eminus.uv.mx/eminusapi/api/actividad/descargaEntregaArchivo/1/5/1" }],
    reviewFiles: [],
  }

  it("confirms matching id, normalized text and uploaded file names", () => {
    expect(
      deliveryMatches(verified, { id: "41", text: "Hola & mundo\nlinea 2", filesCount: 1, uploadedNames: ['tarea"1.pdf'] }),
    ).toBe(true)
    expect(deliveryMatches(verified, { id: "99", text: "Hola & mundo\nlinea 2", filesCount: 1, uploadedNames: [] })).toBe(false)
    expect(deliveryMatches(verified, { id: "41", text: "Otro texto", filesCount: 1, uploadedNames: [] })).toBe(false)
    expect(deliveryMatches(verified, { id: "41", text: "Hola & mundo\nlinea 2", filesCount: 1, uploadedNames: ["faltante.pdf"] })).toBe(false)
  })
})

function show(component: typeof DeliveryScreen, id: string, pushed: Route[] = []) {
  const nav: Navigation = {
    tab: "activities",
    stack: [{ screen: "activities" }, { screen: "activity", params: { id } }],
    push: (r) => pushed.push(r),
    pop: () => {},
    replace: () => {},
    selectTab: () => {},
  }
  return render(createElement(NavContext.Provider, { value: nav }, createElement(component, { params: { id } })))
}

// jsdom gaps listed in the ui-sdk testing guide.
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
document.head.append(Object.assign(document.createElement("style"), { textContent: "[popover] { display: block !important }" }))

describe("screens in demo mode", () => {
  afterEach(cleanup)

  it("detail shows demo instructions and opens the delivery", async () => {
    campus.startDemo()
    const pushed: Route[] = []
    show(ActivityScreen, "101-1", pushed)
    expect(await screen.findByText("Objetivo")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /Preparar entrega/ }))
    expect(pushed).toEqual([{ screen: "delivery", params: { id: "101-1" } }])
  })

  it("delivery sends nothing until confirmed, then simulates the submission", async () => {
    campus.startDemo()
    vi.spyOn(campus, "notify").mockImplementation(() => {})
    show(DeliveryScreen, "101-1")
    const box = await screen.findByRole("textbox", { name: "Texto de entrega" })
    fireEvent.input(box, { target: { value: "Mi respuesta" } })
    expect(await screen.findByText("Sin guardar")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /Entregar/ }))
    expect(campus.state.activities.find((a) => a.id === "101-1")?.submitted).toBe(false)
    const dialog = await screen.findByRole("alertdialog")
    fireEvent.click(Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent === "Entregar")!)
    expect(await screen.findByText("Entrega simulada.", undefined, { timeout: 3000 })).toBeTruthy()
    expect(campus.state.activities.find((a) => a.id === "101-1")?.submitted).toBe(true)
  })

  it("delivery screen submits an individual activity via the main API and verifies status immediately", async () => {
    campus.startDemo()
    campus.state = { ...campus.state, demo: false }
    campus.api = new EminusAPI("fixture")
    let saved = false
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes("/Activity/getActividadEstudiante/101/1")) {
        return new Response(JSON.stringify({ contenido: [{ idEquipo: 0, porEquipos: false }] }))
      }
      if (url.includes("/Actividad/getActUsuarioMiRevision/101/1/0")) {
        if (!saved) return new Response("\uFEFF", { status: 200 })
        return new Response(
          JSON.stringify({
            idActividadEntrega: 41,
            idEstado: 1,
            descEntrega: "<p>Respuesta real</p>",
            calificacion: 0,
            fechaRevision: "0001-01-01T00:00:00",
          }),
        )
      }
      if (url.includes("/Actividad/InsertaActividadEntrega")) {
        const body = JSON.parse(String(init?.body))
        if (body.idActividadEntrega === 0) return new Response(JSON.stringify([{ salida: "41" }]))
        saved = true
        expect(body).toMatchObject({
          idActividad: 1,
          idCurso: 101,
          idEquipo: 0,
          idActividadEntrega: 41,
          texto: "<p>Respuesta real</p>",
          fechaEntrega: null,
          tieneAdjuntos: 0,
          visible: 1,
        })
        return new Response("OK", { status: 200, headers: { "Content-Type": "text/plain" } })
      }
      if (url.includes("/Activity/getActividadesEstudiante/101")) {
        return new Response(
          JSON.stringify({
            contenido: [
              {
                idActividad: 1,
                titulo: "Ensayo de ejemplo",
                fechaTerminoEpoch: Math.floor((Date.now() + day) / 1000),
                idEstado: 0,
              },
            ],
          }),
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal("fetch", fetchMock)
    try {
      show(DeliveryScreen, "101-1")
      const box = await screen.findByRole("textbox", { name: "Texto de entrega" })
      fireEvent.input(box, { target: { value: "Respuesta real" } })
      fireEvent.click(screen.getByRole("button", { name: /^Entregar$/ }))
      const dialog = await screen.findByRole("alertdialog")
      fireEvent.click(Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent === "Entregar")!)
      expect(await screen.findByText("Entrega verificada.")).toBeTruthy()
      expect(screen.getByText("Entregada")).toBeTruthy()
      expect(screen.getByRole("button", { name: /Actualizar entrega/ })).toBeTruthy()
    } finally {
      vi.unstubAllGlobals()
      campus.startDemo()
    }
  })
})
