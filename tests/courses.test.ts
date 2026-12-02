import { createElement, type ComponentType } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { NavContext, type Navigation, type Route, type ScreenProps } from "../src/app/nav"
import { campus } from "../src/core/store"
import type { Course } from "../src/core/models"
import {
  courseDate,
  elementKind,
  exam,
  examStatus,
  fraction,
  groupMembers,
  joinTitle,
  mailLink,
  member,
  messageDetail,
  pendingIn,
  resource,
  tracking,
} from "../src/screens/courses/resources"
import { sortCourses } from "../src/screens/courses/CoursesScreen"
import { screens } from "../src/screens/courses"

beforeAll(() => {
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

afterEach(cleanup)

describe("course rows", () => {
  it("reads a resource row like NativeAPI.resource", () => {
    const item = resource(
      { idForo: 7, titulo: "Dudas", descripcion: "<p>Hola</p>", totalComentarios: 4, nuevosComentarios: "1", url: "http://inseguro.mx", leido: 0 },
      "Foro 1",
    )
    expect(item).toMatchObject({ id: "7", title: "Dudas", text: "<p>Hola</p>", commentCount: 4, newCommentCount: 1, unread: true })
    expect(item.link).toBeUndefined()
    expect(resource({}, "Foro 2")).toMatchObject({ id: "Foro 2", title: "Foro 2", unread: false })
    expect(resource({ enlace: "https://zoom.us/j/1" }, "Sala").link).toBe("https://zoom.us/j/1")
  })

  it("reads members with photo, role and local last access", () => {
    const m = member(
      { idUsuario: 5, nombre: "ANA", paterno: "LÓPEZ", materno: "CRUZ", tipoPerfil: "Estudiante", correo: "a@uv.mx", ruta: "\\profiles\\a.png", ultimoAcceso: "2026-10-23T01:13:46.35" },
      0,
    )
    expect(m.title).toBe("Ana López Cruz")
    expect(m.photoURL).toBe("https://eminus.uv.mx/eminusapi/profiles/a.png")
    expect(m.lastAccess).toBe(new Date(2026, 9, 23, 1, 13, 46, 350).getTime())
    expect(member({ ultimoAcceso: "0001-01-01T00:00:00" }, 1).lastAccess).toBeUndefined()
  })

  it("puts teachers first and filters by name, role or email", () => {
    const items = [
      member({ nombre: "Zoe", tipoPerfil: "Estudiante", correo: "z@uv.mx" }, 0),
      member({ nombre: "Luis", tipoPerfil: "Facilitador" }, 1),
      member({ nombre: "Ana", tipoPerfil: "Alumno" }, 2),
    ]
    const groups = groupMembers(items, "")
    expect(groups.map((g) => g.role)).toEqual(["Docentes", "Estudiantes"])
    expect(groups[1].members.map((m) => m.title)).toEqual(["Ana", "Zoe"])
    expect(groupMembers(items, "z@uv")).toHaveLength(1)
    expect(groupMembers(items, "docentes")[0].members[0].title).toBe("Luis")
  })

  it("only builds mailto for a plain address", () => {
    expect(mailLink("a@uv.mx")).toBe("mailto:a@uv.mx")
    expect(mailLink("a@uv.mx?cc=b@x.mx")).toBeUndefined()
    expect(mailLink("sin-arroba")).toBeUndefined()
  })

  it("replies to the sender, or to the first recipient that isn't me", () => {
    const sender = { idUsuario: "zs1", nombre: "Docente" }
    const incoming = messageDetail([{ idMensaje: 9, asunto: "Hola", remitente: sender }, { idMensaje: 10, mensaje: "<p>Re</p>" }], "zs2")
    expect(incoming.replyTo).toBe(sender)
    expect(incoming.author).toBe("Docente")
    expect(incoming.responses).toHaveLength(1)
    const recipient = { idUsuario: "zs3" }
    const mine = messageDetail([{ idMensaje: 9, remitente: { idUsuario: "zs2" }, destinatarios: [{ idUsuario: "zs2" }, recipient] }], "zs2")
    expect(mine.replyTo).toBe(recipient)
  })

  it("reads exams and their status", () => {
    const info = exam({ idExamen: 1, titulo: "Parcial", fechaInicio: "2026-11-01T10:00:00", fechaTermino: "2026-11-01T12:00:00", tiempo: 45, calificacion: 9, valor: 10 }, 0)
    expect(info.grade).toBe("Calificación: 9 / 10")
    expect(info.duration).toBe("45 min")
    expect(examStatus(info, new Date(2026, 10, 1, 11).getTime()).title).toBe("Abierto")
    expect(examStatus(info, new Date(2026, 10, 2).getTime()).title).toBe("Cerrado")
    expect(examStatus(info, new Date(2026, 9, 30).getTime()).title).toBe("Próximo")
    expect(exam({ tiempo: "" }, 1).grade).toBe("Sin calificación")
    expect(examStatus(exam({}, 2)).title).toBe("Vigencia sin confirmar")
  })

  it("reads tracking totals and breakdown", () => {
    const data = tracking([
      { totalRecursos: "3 / 5", totalPuntos: "28 / 50", detalle: { actividades: [{ titulo: "Uno", valor: "10", realizado: "2026-01-01" }, { titulo: "Dos" }], foros: [] } },
    ])
    expect(data.resources).toBe("3 / 5")
    expect(data.groups[0].items.map((i) => [i.title, i.detail, i.done])).toEqual([
      ["Uno", "10 · Realizado", true],
      ["Dos", "Sin realizar", false],
    ])
    expect(fraction("3 / 5")).toBeCloseTo(0.6)
    expect(fraction("40%")).toBeCloseTo(0.4)
    expect(fraction("Sin datos")).toBeUndefined()
  })

  it("classifies elements and meeting links", () => {
    expect(elementKind({ text: "", files: [], link: "https://youtu.be/x" }).label).toBe("Video")
    expect(elementKind({ text: "", files: [{ id: "1", name: "a.pdf", url: "https://eminus.uv.mx/a.pdf" }] }).label).toBe("Archivo")
    expect(elementKind({ text: '<a href="https://uv.mx">uv</a>', files: [] }).label).toBe("Enlace")
    expect(elementKind({ text: "<p>Hola</p>", files: [] }).label).toBe("Texto")
    expect(joinTitle("https://teams.microsoft.com/l/1")).toBe("Unirse en Teams")
    expect(joinTitle("https://example.com")).toBe("Unirse a la reunión")
    expect(courseDate("2026-11-01T10:00:00Z")).toBe(Date.UTC(2026, 10, 1, 10))
  })
})

describe("course list", () => {
  it("sorts favorites first and counts pending work", () => {
    campus.startDemo()
    const state = campus.get()
    const sorted = sortCourses(state.courses.map((c) => ({ ...c, favorite: c.id === "103" })))
    expect(sorted[0].id).toBe("103")
    const redes = state.courses.find((c) => c.id === "101") as Course
    expect(pendingIn(state, redes).map((a) => a.remoteID)).toEqual(["1", "2"])
    expect(pendingIn(state, { ...redes, current: false })).toEqual([])
  })
})

function mount(name: string, params: Record<string, string> = {}) {
  const pushed: Route[] = []
  const nav: Navigation = {
    tab: "courses",
    stack: [{ screen: "courses" }, { screen: name, params }],
    push: (r) => pushed.push(r),
    pop: () => {},
    replace: () => {},
    selectTab: () => {},
  }
  const Component = screens[name] as ComponentType<ScreenProps>
  render(createElement(NavContext.Provider, { value: nav }, createElement(Component, { params })))
  return pushed
}

describe("course screens in demo mode", () => {
  const agent = createAgent()

  it("lists current and past courses and opens a course", async () => {
    campus.startDemo()
    const pushed = mount("courses")
    expect(screen.getByText("Redes de Computadoras")).toBeTruthy()
    expect(screen.queryByText("Álgebra Lineal")).toBeNull()
    const result = await agent.act({ steps: [{ ref: "Periodo", action: "setValue", args: ["past"] }] })
    expect(result.ok, result.error?.message).toBe(true)
    expect(await screen.findByText("Álgebra Lineal")).toBeTruthy()
    fireEvent.click(screen.getByText("Álgebra Lineal"))
    expect(pushed.at(-1)).toEqual({ screen: "course", params: { courseID: "090" } })
  })

  it("names every control on the course overview", () => {
    campus.startDemo()
    const pushed = mount("course", { courseID: "101" })
    const entries = agent.snapshot().filter((e) => !e.offPage && e.component !== "more")
    for (const entry of entries) expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    fireEvent.click(screen.getByText("Práctica 3: subredes VLSM"))
    expect(pushed.at(-1)).toEqual({ screen: "activity", params: { id: "101-1" } })
    fireEvent.click(screen.getByText("Integrantes"))
    expect(pushed.at(-1)).toEqual({ screen: "courseMembers", params: { courseID: "101" } })
    cleanup()
    mount("course", { courseID: "102" })
    fireEvent.click(screen.getByRole("button", { name: "Favorito" }))
    expect(campus.get().favorites).toContain("102")
  })

  it("posts a demo forum comment only when the button is pressed", async () => {
    campus.startDemo()
    mount("courseForums", { courseID: "101" })
    fireEvent.click(await screen.findByText("Problemas de conexión"))
    cleanup()
    mount("courseForum", { courseID: "101", forumID: "forum-discussion", title: "Problemas de conexión" })
    expect(await screen.findByText("¿Podemos hablar de un problema con la red de casa?")).toBeTruthy()
    const box = screen.getByLabelText("Escribir comentario")
    fireEvent.input(box, { target: { value: "Mi router se reinicia" } })
    expect(screen.queryByText("Mi router se reinicia", { selector: "p" })).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Publicar comentario/ }))
    })
    expect(await screen.findByText("Mi router se reinicia", { selector: "p" })).toBeTruthy()
  })

  it("saves a course appearance", async () => {
    campus.startDemo()
    mount("courseAppearance", { courseID: "102" })
    fireEvent.click(screen.getByRole("radio", { name: "Rojo" }))
    fireEvent.click(screen.getByRole("radio", { name: "Laboratorio" }))
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    expect(campus.get().appearances["102"]).toEqual({ color: "#FF3B30", icon: "flask" })
  })

  it("renders members, exams, tracking, lounge, messages and content", async () => {
    campus.startDemo()
    mount("courseMembers", { courseID: "101" })
    expect(await screen.findByText("Diego Cruz Ramos")).toBeTruthy()
    expect(screen.getByText("Docentes · 1")).toBeTruthy()
    cleanup()
    mount("courseExams", { courseID: "101" })
    expect(await screen.findByText("Protocolos de red")).toBeTruthy()
    expect(screen.getByText("Cerrado")).toBeTruthy()
    cleanup()
    mount("courseTracking", { courseID: "101" })
    expect(await screen.findByText("Puntos registrados")).toBeTruthy()
    cleanup()
    mount("courseLounge", { courseID: "101" })
    expect(await screen.findByText("Unirse en Teams")).toBeTruthy()
    cleanup()
    mount("courseMessages", { courseID: "101" })
    expect(await screen.findByText("Material para la próxima clase")).toBeTruthy()
    cleanup()
    mount("courseContent", { courseID: "101" })
    expect(await screen.findByText("Instrucciones del curso")).toBeTruthy()
    expect(screen.getByText("Protocolos y servicios")).toBeTruthy()
  })
})
