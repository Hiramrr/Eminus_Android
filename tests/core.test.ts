import { describe, expect, it } from "vitest"
import { readToken, sealPassword } from "../src/core/crypto"
import { courseTitle, displayName, dueGroup, mediaURL, plainTextToHTML, rows } from "../src/core/models"
import { files, localDate } from "../src/core/api"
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
