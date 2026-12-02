import { afterEach, describe, expect, it, vi } from "vitest"
import { readToken, sealPassword } from "../src/core/crypto"
import { courseTitle, displayName, dueGroup, mediaURL, plainTextToHTML, rows } from "../src/core/models"
import { EminusAPI, EminusError, files, localDate, usesLegacyDeliveryAPI } from "../src/core/api"
import { serializeFormData } from "../src/core/http"
import { links, parseHTML, plainText } from "../src/core/richtext"

const range = (from: number) => Uint8Array.from({ length: 16 }, (_, i) => from + i)

describe("auth", () => {
  it("matches the CryptoJS vector from the iOS tests", async () => {
    const sealed = await sealPassword("Secreto-123", { key: "llave-app", salt: range(0), iv: range(16) })
    expect(sealed).toBe("AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh9oZfiMRxMgnOyLHb3eoy2D")
  })

  it("reads exp and the account from the JWT", () => {
    const body = btoa(JSON.stringify({ exp: 2000000000, unique_name: "zs1" })).replace(/=+$/, "")
    expect(readToken(`x.${body}.y`)).toEqual({ exp: 2000000000, account: "zs1" })
  })
})

describe("models", () => {
  it("accepts the three list shapes", () => {
    expect(rows([{ a: 1 }])).toHaveLength(1)
    expect(rows({ contenido: [{ a: 1 }] })).toHaveLength(1)
    expect(rows({ data: [{ a: 1 }] })).toHaveLength(1)
  })

  it("cleans course titles and names", () => {
    expect(courseTitle({ title: "CIENCIA DE DATOS (22206)" })).toBe("Ciencia de Datos")
    expect(displayName("GÓMEZ RAMÍREZ ALEJANDRA")).toBe("Alejandra Gómez Ramírez")
  })

  it("builds media URLs safely", () => {
    expect(mediaURL("\\profiles\\foto.png")).toBe("https://eminus.uv.mx/eminusapi/profiles/foto.png")
    expect(mediaURL("../secret")).toBeUndefined()
  })

  it("groups deadlines", () => {
    const now = new Date(2026, 10, 26, 10).getTime()
    expect(dueGroup({ deadline: now - 1 } as never, now)).toBe("Vencidas")
    expect(dueGroup({ deadline: now + 3_600_000 } as never, now)).toBe("Hoy")
    expect(dueGroup({ deadline: now + 86_400_000 } as never, now)).toBe("Mañana")
    expect(dueGroup({} as never, now)).toBe("Sin fecha límite")
  })

  it("escapes delivery text", () => {
    expect(plainTextToHTML("a < b & c\nd")).toBe("<p>a &lt; b &amp; c<br>d</p>")
  })
})

describe("api helpers", () => {
  it("maps activity files to download routes", () => {
    const list = files({ archivosActsConTamano: [{ idArchivosActividades: 9, nombreOriginal: "guia.pdf" }] }, "1", "2")
    expect(list[0].url).toBe("https://eminus.uv.mx/eminusapi8/api/Activity/descargaArchivo/1/2/9/2")
  })

  it("reads member dates as local time", () => {
    expect(localDate("2026-10-23T01:13:46.35")).toBe(new Date(2026, 9, 23, 1, 13, 46, 350).getTime())
    expect(localDate("0001-01-01T00:00:00")).toBeUndefined()
  })
})

describe("rich text", () => {
  it("keeps text and links, drops scripts", () => {
    const html = `<p>Hola <b>mundo</b> <a href="https://uv.mx">sitio</a></p><script>alert(1)</script><iframe src="https://youtube.com/embed/x"></iframe>`
    expect(plainText(html)).toBe("Hola mundo sitio\nAbrir contenido externo")
    expect(links(html).map((l) => l.href)).toEqual(["https://uv.mx/", "https://youtube.com/embed/x"])
    expect(parseHTML(`<a href="javascript:alert(1)">x</a>`)[0].inlines[0].href).toBeUndefined()
  })
})

describe("http native formData serialization", () => {
  it("converts FormData strings and files to CapacitorHttp base64File entries", async () => {
    const form = new FormData()
    form.append("nota", "hola")
    form.append("files", new File(["Hola UV"], "tarea.pdf", { type: "application/pdf" }))
    const entries = await serializeFormData(form)
    expect(entries).toEqual([
      { key: "nota", value: "hola", type: "string" },
      {
        key: "files",
        value: btoa("Hola UV"),
        type: "base64File",
        fileName: "tarea.pdf",
        contentType: "application/pdf",
      },
    ])
  })
})

describe("delivery API flows", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const act = { courseID: "12", remoteID: "7" }
  const teamAct = { courseID: "12", remoteID: "8" }

  function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
    const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init))
    vi.stubGlobal("fetch", fn)
    return fn
  }

  it("reads individual deliveries from the main API with legacy download URLs", async () => {
    mockFetch((url) => {
      if (url === "/proxy/eminus/eminusapi8/api/Activity/getActividadEstudiante/12/7") {
        return new Response(JSON.stringify({ contenido: [{ idEquipo: null, idRubricaUtilizada: 4, porEquipos: false }] }))
      }
      if (url === "/proxy/eminus/eminusapi/api/Actividad/getActUsuarioMiRevision/12/7/0") {
        return new Response(
          "\uFEFF" +
            JSON.stringify({
              idActividadEntrega: 18,
              idEstado: 1,
              descEntrega: "<p>Mi texto</p>",
              descRevision: "<p>Revisado</p>",
              calificacion: 0,
              archivosEntregaConTamano: [{ idArchivosEntregas: 8, nombreOriginal: "entrega.pdf" }],
              archivosRevisionConTamano: [{ idArchivoActividadRevision: 10, nombreOriginal: "comentarios.pdf" }],
            }),
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    })

    const api = new EminusAPI("fixture")
    const delivery = await api.delivery(act)
    expect(delivery.id).toBe("18")
    expect(delivery.teamID).toBe("0")
    expect(delivery.rubricID).toBe("4")
    expect(delivery.isTeamActivity).toBe(false)
    expect(usesLegacyDeliveryAPI(delivery)).toBe(true)
    expect(delivery.submitted).toBe(true)
    expect(delivery.grade).toBe(0)
    expect(delivery.files.map((f) => f.url)).toEqual(["https://eminus.uv.mx/eminusapi/api/actividad/descargaEntregaArchivo/12/7/8"])
    expect(delivery.reviewFiles.map((f) => f.url)).toEqual(["https://eminus.uv.mx/eminusapi/api/actividad/descargaArchivoActRevision/12/7/10"])
  })

  it("reads team deliveries from eminusapi8 and treats 404 as empty", async () => {
    mockFetch((url) => {
      if (url === "/proxy/eminus/eminusapi8/api/Activity/getActividadEstudiante/12/8") {
        return new Response(JSON.stringify({ contenido: [{ idEquipo: 5, idRubricaUtilizada: 4, porEquipos: true }] }))
      }
      if (url === "/proxy/eminus/eminusapi8/api/Activity/getActUsuarioMiRevision/12/8/5/4") {
        return new Response(
          JSON.stringify({
            contenido: {
              idActividadEntrega: 22,
              idEstado: 0,
              descEntrega: "<p>Equipo</p>",
              descRevision: "<p>Revisado</p>",
              calificacion: 0,
              archivosEntregaConTamano: [{ idArchivosEntregas: 8, nombreOriginal: "entrega.pdf" }],
              archivosRevisionConTamano: [{ idArchivoActividadRevision: 10, nombreOriginal: "comentarios.pdf" }],
            },
          }),
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    })

    const api = new EminusAPI("fixture")
    const delivery = await api.delivery(teamAct)
    expect(delivery.id).toBe("22")
    expect(delivery.teamID).toBe("5")
    expect(delivery.isTeamActivity).toBe(true)
    expect(usesLegacyDeliveryAPI(delivery)).toBe(false)
    expect(delivery.submitted).toBe(false)
    expect(delivery.grade).toBe(0)
    expect(delivery.files.map((f) => f.url)).toEqual(["https://eminus.uv.mx/eminusapi8/api/Activity/descargaArchivo/12/8/8/1"])
    expect(delivery.reviewFiles.map((f) => f.url)).toEqual(["https://eminus.uv.mx/eminusapi8/api/Activity/descargaArchivo/12/8/10/3"])

    mockFetch((url) => {
      if (url === "/proxy/eminus/eminusapi8/api/Activity/getActividadEstudiante/12/8") {
        return new Response(JSON.stringify({ contenido: [{ idEquipo: 5, idRubricaUtilizada: 4, porEquipos: true }] }))
      }
      return new Response("{}", { status: 404 })
    })
    const emptyTeam = await api.delivery(teamAct)
    expect(emptyTeam.id).toBe("0")
    expect(emptyTeam.submitted).toBeUndefined()
  })

  it("handles BOM empty body, ignores unreviewed 0 grade, and rejects non-delivery rows on legacy API", async () => {
    const api = new EminusAPI("fixture")

    mockFetch((url) => {
      if (url.includes("getActividadEstudiante")) return new Response(JSON.stringify({ contenido: [{ idEquipo: 0, porEquipos: false }] }))
      return new Response("\uFEFF   ", { status: 200 })
    })
    const empty = await api.delivery(act)
    expect(empty.id).toBe("0")
    expect(empty.submitted).toBeUndefined()
    expect(empty.files).toEqual([])

    mockFetch((url) => {
      if (url.includes("getActividadEstudiante")) return new Response(JSON.stringify({ contenido: [{ idEquipo: 0, porEquipos: false }] }))
      return new Response(
        JSON.stringify({
          idActividadEntrega: 41,
          idEstado: 0,
          descEntrega: "<p>Borrador</p>",
          fechaEntrega: null,
          calificacion: 0,
          fechaRevision: "0001-01-01T00:00:00",
        }),
      )
    })
    const unreviewed = await api.delivery(act)
    expect(unreviewed.id).toBe("41")
    expect(unreviewed.submitted).toBe(false)
    expect(unreviewed.grade).toBeUndefined()

    mockFetch((url) => {
      if (url.includes("getActividadEstudiante")) return new Response(JSON.stringify({ contenido: [{ idEquipo: 0, porEquipos: false }] }))
      return new Response(JSON.stringify({ ok: true }))
    })
    await expect(api.delivery(act)).rejects.toMatchObject({ kind: "invalid" })
  })

  it("creates, uploads, and saves individual deliveries on the main API and rejects HTML or error payloads", async () => {
    const api = new EminusAPI("fixture")

    // createDelivery from array, object, and contenido
    for (const responseBody of [
      JSON.stringify([{ salida: "41" }]),
      JSON.stringify({ salida: 41 }),
      JSON.stringify({ contenido: { idActividadEntrega: "41" } }),
    ]) {
      const fetchMock = mockFetch(() => new Response(responseBody, { status: 200 }))
      const id = await api.createDelivery(act)
      expect(id).toBe("41")
      const [url, init] = fetchMock.mock.calls[0]
      expect(url).toBe("/proxy/eminus/eminusapi/api/Actividad/InsertaActividadEntrega")
      expect(JSON.parse(String(init?.body))).toEqual({ idActividad: 7, idCurso: 12, idEquipo: 0, idActividadEntrega: 0 })
    }

    mockFetch(() => new Response(JSON.stringify([{ salida: 0 }]), { status: 200 }))
    await expect(api.createDelivery(act)).rejects.toMatchObject({ kind: "invalid" })

    // upload on main API: field "file", application/octet-stream, plain text "OK"
    const legacyDelivery = { id: "41", teamID: "0", isTeamActivity: false }
    const uploadMock = mockFetch(() => new Response("OK", { status: 200, headers: { "Content-Type": "text/plain" } }))
    await api.upload(act, legacyDelivery, {
      name: "tarea.pdf",
      type: "application/pdf",
      data: new Blob(["native-file"], { type: "application/pdf" }),
    })
    const [uploadUrl, uploadInit] = uploadMock.mock.calls[0]
    expect(uploadUrl).toBe("/proxy/eminus/eminusapi/api/actividad/adjuntarEntrega?idCurso=12&idActividad=7&idActividadEntregas=41")
    const formEntries = await serializeFormData(uploadInit?.body as FormData)
    expect(formEntries).toEqual([
      {
        key: "file",
        value: btoa("native-file"),
        type: "base64File",
        fileName: "tarea.pdf",
        contentType: "application/octet-stream",
      },
    ])

    // saveDelivery draft and submit on main API
    const draftMock = mockFetch(() => new Response("OK", { status: 200, headers: { "Content-Type": "text/plain" } }))
    expect(await api.saveDelivery(act, legacyDelivery, "Texto", true, false)).toBe("41")
    expect(JSON.parse(String(draftMock.mock.calls[0][1]?.body))).toEqual({
      idActividad: 7,
      idCurso: 12,
      idEquipo: 0,
      idActividadEntrega: 41,
      texto: "<p>Texto</p>",
      fechaEntrega: null,
      tieneAdjuntos: 0,
      visible: 3,
    })

    const submitMock = mockFetch(() => new Response("", { status: 200 }))
    expect(await api.saveDelivery(act, legacyDelivery, "Texto", false, true)).toBe("41")
    expect(JSON.parse(String(submitMock.mock.calls[0][1]?.body))).toEqual({
      idActividad: 7,
      idCurso: 12,
      idEquipo: 0,
      idActividadEntrega: 41,
      texto: "<p>Texto</p>",
      fechaEntrega: null,
      tieneAdjuntos: 1,
      visible: 1,
    })

    // Rejects text/html maintenance pages and array HTTP errors
    mockFetch(() => new Response("<html>mantenimiento</html>", { status: 200, headers: { "Content-Type": "text/html" } }))
    await expect(api.saveDelivery(act, legacyDelivery, "x", false, false)).rejects.toMatchObject({ kind: "invalid" })

    mockFetch(() => new Response(JSON.stringify([{ codigo: 500, mensaje: "fallo" }]), { status: 200 }))
    await expect(api.saveDelivery(act, legacyDelivery, "x", false, false)).rejects.toEqual(new EminusError("http", 500))
  })

  it("saves and uploads team deliveries via eminusapi8", async () => {
    const api = new EminusAPI("fixture")
    const teamDelivery = { id: "0", teamID: "5", isTeamActivity: true }

    const saveMock = mockFetch(() => new Response(JSON.stringify({ respuestaFechaEntrega: { estado: 201, salida: "22" } }), { status: 201 }))
    const id = await api.saveDelivery(teamAct, teamDelivery, "Hola", true, true)
    expect(id).toBe("22")
    const [saveUrl, saveInit] = saveMock.mock.calls[0]
    expect(saveUrl).toBe("/proxy/eminus/eminusapi8/api/Activity/InsertaActividadEntrega")
    const payload = JSON.parse(String(saveInit?.body))
    expect(payload).toMatchObject({
      idActividad: 8,
      idCurso: 12,
      idEquipo: 5,
      idActividadEntrega: 0,
      texto: "<p>Hola</p>",
      esBorrador: 1,
      visible: 1,
      tieneAdjuntos: 0,
      idEstado: 0,
    })
    expect(typeof payload.fechaEntrega).toBe("string")
    expect(Number.isNaN(Date.parse(payload.fechaEntrega))).toBe(false)

    const uploadMock = mockFetch(() => new Response("{}", { status: 200 }))
    await api.upload(teamAct, { ...teamDelivery, id: "22" }, {
      name: "equipo.pdf",
      type: "application/pdf",
      data: new Blob(["team-file"], { type: "application/pdf" }),
    })
    expect(uploadMock.mock.calls[0][0]).toBe(
      "/proxy/eminus/eminusapi8/api/Activity/adjuntarEntrega?idCurso=12&idActividad=8&idActividadEntregas=22",
    )
    const formEntries = await serializeFormData(uploadMock.mock.calls[0][1]?.body as FormData)
    expect(formEntries[0]).toMatchObject({ key: "files", fileName: "equipo.pdf", contentType: "application/pdf" })

    mockFetch(() => new Response(JSON.stringify({ respuestaFechaEntrega: { estado: 500, salida: "fallo" } }), { status: 200 }))
    await expect(api.saveDelivery(teamAct, { ...teamDelivery, id: "22" }, "x", false, false)).rejects.toMatchObject({ kind: "invalid" })
  })
})
