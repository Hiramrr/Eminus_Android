import { createElement } from "react"
import { IncomingMessage } from "node:http"
import { Socket } from "node:net"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { NavContext, type Navigation } from "../src/app/nav"
import { request, type HttpRequest, type HttpResponse } from "../src/core/http"
import { rewriteMiUVProxyResponse } from "../src/core/miuvProxy"
import { session } from "../src/core/session"
import {
  allowsMiUV,
  classesOn,
  decodeHTML,
  encodeForm,
  examEntries,
  MIUV_STALE_AFTER_MS,
  MiUVClient,
  MiUVError,
  miuvHTML,
  miuvParse,
  MiUVStore,
  miuvWeekday,
  nextClassDay,
  periodAverage,
  sessionEnd,
  sessionStart,
  miuv,
  type MiUVSnapshot,
  type MiUVStorage,
} from "../src/core/miuv"
import { MiUVScreen } from "../src/screens/miuv/MiUVScreen"
import { MiUVCredentialScreen } from "../src/screens/miuv/MiUVCredentialScreen"
import { MiUVScheduleScreen } from "../src/screens/miuv/MiUVScheduleScreen"
import { MiUVGradesScreen } from "../src/screens/miuv/MiUVGradesScreen"
import { MiUVProgressScreen } from "../src/screens/miuv/MiUVProgressScreen"
import { MiUVExamsScreen } from "../src/screens/miuv/MiUVExamsScreen"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

HTMLElement.prototype.showPopover = function () {}
HTMLElement.prototype.hidePopover = function () {}
Element.prototype.getAnimations = () => []
Element.prototype.scrollIntoView = function () {}
Element.prototype.checkVisibility = () => true
Element.prototype.getClientRects = () => [] as unknown as DOMRectList
document.elementFromPoint = () => null
document.elementsFromPoint = () => []
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
document.head.append(
  Object.assign(document.createElement("style"), {
    textContent: "[popover] { display: block !important }",
  }),
)

const agent = createAgent()

afterEach(() => {
  cleanup()
})

const scheduleHTML = `
<span id="content_ctl00_dlHorario" class="dlHorario"><span>
 <div id="divTileHr" class="divTileHr">
  <div id="content_ctl00_dlHorario_divEncabezadoTile_0"><span id="content_ctl00_dlHorario_lblCampoExp_0" class="x">SERVICIO SOCIAL</span><br /></div>
  <span id="content_ctl00_dlHorario_dlHorariosDias_0" class="spDias"><span>
   <div id="content_ctl00_dlHorario_dlHorariosDias_0_divCollapse01_0">
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblAcademico_0">Académico. </span><span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCampoAcademico_0">PÉREZ LUNA ANA</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCorreo_0">Correo: aperez@uv.mx</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblMiercoles_0">Mi&#233;rcoles </span><span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCampoMiercoles_0">09:00-10:59</span><span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCampoII_0"></span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCampoEdificio_0">FEI</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblSalon_0">Salón </span><span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCampoSalon_0">F102</span>
   </div>
  </span><br /><span>
   <div id="content_ctl00_dlHorario_dlHorariosDias_0_divCollapse01_1" style="display:none;">
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCampoAcademico_1">PÉREZ LUNA ANA</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCorreo_1">Correo: aperez@uv.mx</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCampoLunes_1">07:00-08:59</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCampoEdificio_1">ECONEX</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_0_lblCampoSalon_1">AULA 106</span>
   </div>
  </span></span>
  <span id="content_ctl00_dlHorario_lblCampoNRC_0">22004</span>
  <span id="content_ctl00_dlHorario_lblCampoSituacion_0">ORDINARIO</span>
  <span id="content_ctl00_dlHorario_lblCampoDireccion_0" class="lblDireccion">AV. XALAPA <BR /> 815</span>
  <span id="content_ctl00_dlHorario_lblModalidad_0">Presencial</span>
  <span id="content_ctl00_dlHorario_lblCampoCreditos_0">12</span><span id="content_ctl00_dlHorario_lblCreditos_0"> créditos</span>
 </div>
</span><span>
 <div id="divTileHr" class="divTileHr">
  <span id="content_ctl00_dlHorario_lblCampoExp_1">CIENCIA DE DATOS</span>
  <span id="content_ctl00_dlHorario_dlHorariosDias_1" class="spDias"><span>
   <div><span id="content_ctl00_dlHorario_dlHorariosDias_1_lblCampoAcademico_0">RUIZ SOTO LUIS</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_1_lblCampoJueves_0">09:00-10:59</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_1_lblCampoViernes_0">09:00-10:59</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_1_lblCampoEdificio_0">FEI</span>
    <span id="content_ctl00_dlHorario_dlHorariosDias_1_lblCampoSalon_0">F102</span></div>
  </span></span>
  <span id="content_ctl00_dlHorario_lblCampoNRC_1">22206</span>
  <span id="content_ctl00_dlHorario_lblCampoCreditos_1">6</span>
 </div>
</span></span>
`

function gradesHTML(period: string): string {
  const selected = (value: string) => (value === period ? ' selected="selected"' : "")
  const rows =
    period === "202651"
      ? `
    <span id="content_wucCali_dlCalifica_lblMateria_0">49104-CIBERSEGURIDAD APLICADA</span>
    <span id="content_wucCali_dlCalifica_lblCalifica_0">10</span>
    <span id="content_wucCali_dlCalifica_lblCardex_0">Registrada en  C&Aacute;RDEX</span>
    <span id="content_wucCali_dlCalifica_lblCar_0">SI</span>
    <span id="content_wucCali_dlCalifica_lblFechaAprob_0">22/06/2026</span>
    <span id="content_wucCali_dlCalifica_lblInscripción_0">PRIMERA</span>
    <span id="content_wucCali_dlCalifica_lblModoExa_0">ORDINARIO</span>
    <span id="content_wucCali_dlCalifica_lblCreditos_0">9</span>
    `
      : `
    <span id="content_wucCali_dlCalifica_lblMateria_0">22206-CIENCIA DE DATOS</span>
    <span id="content_wucCali_dlCalifica_lblError_0">Sin Calificar</span>
    <span id="content_wucCali_dlCalifica_lblCar_0"></span>
    <span id="content_wucCali_dlCalifica_lblInscripción_0">PRIMERA</span>
    <span id="content_wucCali_dlCalifica_lblCreditos_0">6</span>
    `
  return `
    <form method="post" action="./szipaca2.aspx" id="form1">
    <input type="hidden" name="__EVENTTARGET" id="__EVENTTARGET" value="" />
    <input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="vs+/=&amp;1" />
    <input type="hidden" name="ctl00$hdnApp" id="hdnApp" value="LOCAL" />
    <select name="ctl00$content$wucCali$ddlPeriodo" onchange="javascript:setTimeout(&#39;__doPostBack()&#39;, 0)" id="content_wucCali_ddlPeriodo">
     <option${selected("202701")} value="202701">AGOSTO 2026 - ENERO 2027</option>
     <option${selected("202651")} value="202651">FEBRERO - JULIO 2026</option>
    </select>
    ${rows}
    </form>
  `
}

const progressHTML = `
<span id="content_wucAvan_lblCreProgram">360</span><span id="content_wucAvan_lblCreObt">292</span><span id="content_wucAvan_lblCreXcu">68</span>
<span id="content_wucAvan_lblTiAreaBg">AREA DE FORMACION BASICA</span><span id="content_wucAvan_lblTituTileBG">GENERAL</span>
<a id="content_wucAvan_lblBgPor" class="p">100%</a>
<span id="content_wucAvan_lblBgCrMin">20</span><span id="content_wucAvan_lblBgCrOb">20</span><span id="content_wucAvan_lblBgCub">0</span>
<span id="content_wucAvan_lbltituTileID">INICIACION A LA DISCIPLINA</span>
<a id="content_wucAvan_lblIdPor">100%</a><span id="content_wucAvan_lblIdCrMin">57</span><span id="content_wucAvan_lblIdCrOb">57</span>
<span id="content_wucAvan_lblTiAreaFD">AREA DE FORMACION DISCIPLINARIA</span><span id="content_wucAvan_lbltituTileFD"></span>
<a id="content_wucAvan_lblFdPor">92%</a><span id="content_wucAvan_lblFdCrMin">213</span><span id="content_wucAvan_lblFdCrOb">197</span>
`

const pixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

const cardHTML = `
<img id="content_imgFoto2" class="foto" src="data:image/jpeg;charset=utf-8;base64,${pixel}" />
<span id="content_lblNombreE">Alex Ejemplo P&eacute;rez</span><span id="content_lblPrograma">Ingeniería de Software</span>
<span id="content_lblCampus">Xalapa</span><span id="content_lblMatricula">S00000000</span><span id="content_lblVigencia">AGO-ENE 2027</span>
<img id="content_imagen" src="data:image/jpeg;charset=utf-8;base64,${pixel}">
`

const examsHTML = `
<table class="tb-calen" id="content_wucCalenExam_gvCalendario">
<tbody><tr><th scope="col">&nbsp;</th></tr>
<tr class="fila1"><td class="colNrc">48913</td><td class="colEEd">DESARROLLO MOVIL </td><td class="colFe">11/06/2026</td><td class="colHi">&nbsp;</td><td class="coleFe">19/06/2026</td><td class="coltFe">26/06/2026</td><td class="colEdA">FEI</td><td class="colSalA">F102</td><td class="colAca">ANA  PÉREZ</td></tr>
<tr class="fila2"><td class="colNrc">22004</td><td class="colEEd">SERVICIO SOCIAL</td><td class="colFe">&nbsp;</td><td class="colAca">LUIS RUIZ</td></tr>
</tbody></table>
`

const loginHTML = `
<form method="post" action="./login.aspx" id="form1">
<input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="abc+/=" />
<input type="hidden" name="__EVENTVALIDATION" id="__EVENTVALIDATION" value="ev" />
<input type="hidden" name="hdmNavega" id="hdmNavega" value="" />
<input name="txtUser" type="text" maxlength="30" id="txtUser" />
<input name="txtPassword" type="password" id="txtPassword" />
<input type="submit" name="btnValidacion" value="Iniciar sesión" id="btnValidacion" />
</form>
`

function makeMemoryStorage(): MiUVStorage & { secureData: Map<string, unknown>; prefsData: Map<string, unknown> } {
  const secureData = new Map<string, unknown>()
  const prefsData = new Map<string, unknown>()
  return {
    secureData,
    prefsData,
    secure: {
      async get<T>(key: string) {
        return secureData.get(key) as T | undefined
      },
      async set(key: string, value: unknown) {
        secureData.set(key, value)
      },
      async remove(key: string) {
        secureData.delete(key)
      },
    },
    prefs: {
      async get<T>(key: string) {
        return prefsData.get(key) as T | undefined
      },
      async set(key: string, value: unknown) {
        prefsData.set(key, value)
      },
      async remove(key: string) {
        prefsData.delete(key)
      },
    },
  }
}

function makeNav(overrides: Partial<Navigation> = {}): Navigation {
  return {
    tab: "miuv",
    stack: [{ screen: "miuv" }],
    push: () => {},
    pop: () => {},
    replace: () => {},
    selectTab: () => {},
    ...overrides,
  }
}

describe("MiUV HTML parsing", () => {
  it("parses leaf labels, entities, and schedule sessions", () => {
    const labels = miuvHTML.labels(scheduleHTML)
    expect(labels["content_ctl00_dlHorario_dlHorariosDias_0_lblCampoAcademico_0"]).toBe("PÉREZ LUNA ANA")
    expect(labels["content_ctl00_dlHorario_dlHorariosDias_0_lblMiercoles_0"]).toBe("Miércoles")
    expect(labels["content_ctl00_dlHorario_lblCampoDireccion_0"]).toBe("AV. XALAPA 815")
    expect(labels["content_ctl00_dlHorario_dlHorariosDias_0"]).toBeUndefined()
    expect(decodeHTML("a&amp;b&nbsp;&#x41;&#233;&bogus; &")).toBe("a&b Aé&bogus; &")

    const schedule = miuvParse.schedule(scheduleHTML)
    expect(schedule).toHaveLength(2)
    expect(schedule[0]).toMatchObject({
      name: "SERVICIO SOCIAL",
      nrc: "22004",
      credits: "12",
      modality: "Presencial",
      situation: "ORDINARIO",
    })
    expect(schedule[0].sessions.map((s) => s.weekday)).toEqual([1, 3])
    expect(schedule[0].sessions[1]).toEqual({
      weekday: 3,
      time: "09:00-10:59",
      building: "FEI",
      room: "F102",
      teacher: "PÉREZ LUNA ANA",
      email: "aperez@uv.mx",
    })
    expect(schedule[0].sessions[0].room).toBe("AULA 106")
    expect(sessionStart(schedule[0].sessions[0])).toBe(420)
    expect(sessionEnd(schedule[0].sessions[0])).toBe(539)
    expect(schedule[1].sessions.map((s) => s.weekday)).toEqual([4, 5])
    expect(schedule[1].sessions[0].email).toBe("")
  })

  it("computes weekday and nextClassDay accurately", () => {
    const schedule = miuvParse.schedule(scheduleHTML)
    const snapshot: MiUVSnapshot = { classes: schedule, periods: [], exams: [], updated: Date.now() }

    expect(classesOn(snapshot, 3).map((e) => e.item.name)).toEqual(["SERVICIO SOCIAL"])
    expect(classesOn(snapshot, 6)).toHaveLength(0)

    const friday = new Date(2026, 9, 23, 12, 0)
    expect(miuvWeekday(friday)).toBe(5)
    expect(miuvWeekday(new Date(2026, 9, 25, 12, 0))).toBe(7)

    const mondayMorning = new Date(2026, 9, 19, 8, 0)
    expect(nextClassDay(snapshot, mondayMorning)?.isToday).toBe(true)

    const afterMonday = new Date(2026, 9, 19, 9, 0)
    expect(nextClassDay(snapshot, afterMonday)?.weekday).toBe(3)

    const tuesday = new Date(2026, 9, 20, 8, 0)
    expect(nextClassDay(snapshot, tuesday)?.isTomorrow).toBe(true)

    const weekend = new Date(2026, 9, 24, 12, 0)
    expect(nextClassDay(snapshot, weekend)?.weekday).toBe(1)

    expect(nextClassDay({ classes: [], periods: [], exams: [], updated: 0 }, mondayMorning)).toBeUndefined()
  })

  it("parses grades, progress, card, exams, and form controls", () => {
    const current = miuvParse.grades(gradesHTML("202701"))
    expect(current).toEqual([
      {
        id: "22206-CIENCIA DE DATOS",
        course: "22206-CIENCIA DE DATOS",
        grade: undefined,
        status: "Sin Calificar",
        inKardex: false,
        date: "",
        attempt: "PRIMERA",
        exam: "",
        credits: "6",
      },
    ])

    const past = miuvParse.grades(gradesHTML("202651"))
    expect(past[0]).toMatchObject({
      grade: "10",
      inKardex: true,
      date: "22/06/2026",
      status: "",
    })
    expect(periodAverage({ id: "p", name: "Periodo", grades: current })).toBeUndefined()
    expect(periodAverage({ id: "p", name: "Periodo", grades: [...past, ...current] })).toBe(10)

    const progress = miuvParse.progress(progressHTML)
    expect(progress).toBeDefined()
    expect(progress?.total).toBe(360)
    expect(progress?.earned).toBe(292)
    expect(progress?.remaining).toBe(68)
    expect(progress?.areas.map((a) => a.name)).toEqual([
      "Area de Formacion Basica General",
      "Iniciacion a la Disciplina",
      "Area de Formacion Disciplinaria",
    ])
    expect(progress?.areas[2]).toMatchObject({ percent: 92, earned: 197, required: 213 })
    expect(miuvParse.progress("<html></html>")).toBeUndefined()

    const card = miuvParse.card(cardHTML)
    expect(card.name).toBe("Alex Ejemplo Pérez")
    expect(card.enrollment).toBe("S00000000")
    expect(card.validity).toBe("AGO-ENE 2027")
    expect(card.photo).toBe(`data:image/jpeg;base64,${pixel}`)
    expect(card.qr).toBe(`data:image/jpeg;base64,${pixel}`)

    const exams = miuvParse.exams(examsHTML)
    expect(exams).toHaveLength(2)
    expect(exams[0]).toMatchObject({
      course: "DESARROLLO MOVIL",
      ordinary: "11/06/2026",
      ordinaryTime: "",
      extraordinary: "19/06/2026",
      title: "26/06/2026",
      room: "F102",
    })
    expect(exams[1].ordinary).toBe("")
    expect(examEntries(exams)).toHaveLength(3)

    const select = miuvHTML.select(gradesHTML("202701"), "ddlPeriodo")
    expect(select?.name).toBe("ctl00$content$wucCali$ddlPeriodo")
    expect(select?.options.map((o) => o.selected)).toEqual([true, false])
    expect(miuvHTML.hiddenFields(gradesHTML("202701")).find(([k]) => k === "__VIEWSTATE")?.[1]).toBe("vs+/=&1")
    expect(new URLSearchParams(encodeForm([["a$b", "x+/= &ñ"]])).get("a$b")).toBe("x+/= &ñ")
  })
})

describe("MiUV transport", () => {
  it("exposes redirects through fetch and scopes the portal cookies by server", async () => {
    const response = new IncomingMessage(new Socket())
    response.statusCode = 302
    response.headers.location = "https://dsiapes.uv.mx/MIUV/Escritorio/login.aspx"
    response.headers["set-cookie"] = [
      "ASP.NET_SessionId=local; Path=/; HttpOnly; SameSite=Lax",
      "UVCookie=compartida; Domain=.uv.mx; Path=/; Expires=Wed, 01 Dec 2027 00:00:00 GMT; Secure; HttpOnly",
    ]
    rewriteMiUVProxyResponse(response, "dsia", true)
    expect(response.statusCode).toBe(200)
    expect(response.headers["set-cookie"]).toEqual(expect.arrayContaining([
      "ASP.NET_SessionId=; Max-Age=0; HttpOnly; Path=/proxy/miuv/dsiapes",
      "ASP.NET_SessionId=local; HttpOnly; SameSite=Lax; Path=/proxy/miuv/dsia",
      "UVCookie=compartida; Expires=Wed, 01 Dec 2027 00:00:00 GMT; Secure; HttpOnly; Path=/proxy/miuv",
    ]))

    const fetchMock = vi.fn().mockResolvedValue(new Response("", {
      status: response.statusCode,
      headers: {
        Location: response.headers.location,
        "X-MiUV-Redirect-Status": String(response.headers["x-miuv-redirect-status"]),
      },
    }))
    vi.stubGlobal("fetch", fetchMock)
    try {
      const url = "https://dsia.uv.mx/miuv/escritorio/login.aspx"
      await expect(request({ url, disableRedirects: true, responseType: "text" })).resolves.toMatchObject({
        status: 302,
        headers: { location: response.headers.location },
        url,
      })
      expect(fetchMock).toHaveBeenCalledWith("/proxy/miuv/dsia/miuv/escritorio/login.aspx", expect.objectContaining({
        redirect: "manual",
        credentials: "include",
      }))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("sends the exact form string and reads redirect metadata from the native bridge", async () => {
    const url = "https://dsia.uv.mx/miuv/escritorio/login.aspx"
    const nativeRequest = vi.fn().mockResolvedValue({
      status: 302,
      data: "",
      headers: {
        Location: ["/MIUV/Escritorio/smutiles.aspx"],
        "Set-Cookie": "ASP.NET_SessionId=local; Path=/; HttpOnly, UVCookie=compartida; Domain=.uv.mx",
      },
      url,
    })
    vi.resetModules()
    vi.doMock("@capacitor/core", () => ({
      Capacitor: { isNativePlatform: () => true },
      CapacitorHttp: { request: nativeRequest },
    }))
    try {
      const native = await import("../src/core/http")
      const data = encodeForm([["__VIEWSTATE", "abc+/="], ["txtPassword", "niño& +"]])
      await expect(native.request({
        url,
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        data,
        responseType: "text",
        disableRedirects: true,
      })).resolves.toMatchObject({
        status: 302,
        data: "",
        headers: { location: "/MIUV/Escritorio/smutiles.aspx" },
        url,
      })
      expect(nativeRequest).toHaveBeenCalledWith(expect.objectContaining({
        data: "__VIEWSTATE=abc%2B%2F%3D&txtPassword=ni%C3%B1o%26+%2B",
        disableRedirects: true,
        responseType: "text",
      }))
      expect(nativeRequest.mock.calls[0][0].headers).not.toHaveProperty("Cookie")
    } finally {
      vi.doUnmock("@capacitor/core")
      vi.resetModules()
    }
  })
})

describe("MiUVClient login, redirects, and pages", () => {
  it("handles sign-in, dsiapes redirect chain, period postback, and strict redirect guards", async () => {
    let signedIn = false
    let loginRedirects = false
    let loginRedirect = "https://dsia.uv.mx/MIUV/Escritorio/smutiles.aspx"
    let portalRedirect: string | undefined
    let onlyPes = false
    let customResponder: ((req: HttpRequest) => HttpResponse) | undefined
    const log: string[] = []

    const runner = async (req: HttpRequest): Promise<HttpResponse> => {
      const url = new URL(req.url)
      expect(["dsia.uv.mx", "dsiapes.uv.mx"]).toContain(url.hostname)
      expect(url.protocol).toBe("https:")
      const page = url.pathname.split("/").pop() ?? ""
      const pes = url.hostname === "dsiapes.uv.mx"
      log.push(`${req.method ?? "GET"} ${pes ? "pes:" : ""}${page}`)

      if (customResponder) return customResponder(req)

      if (pes && page.toLowerCase() === "login.aspx") {
        return {
          status: 302,
          data: "",
          headers: { location: "https://dsiapes.uv.mx/MIUV/Escritorio/smutiles.aspx" },
          url: req.url,
        }
      }
      if (page.toLowerCase() === "smutiles.aspx") {
        return { status: 200, data: "<html>escritorio</html>", headers: {}, url: req.url }
      }
      if (page.toLowerCase() === "login.aspx") {
        if (req.method === "POST") {
          const params = new URLSearchParams(String(req.data ?? ""))
          expect(params.get("__VIEWSTATE")).toBe("abc+/=")
          expect(params.get("__EVENTVALIDATION")).toBe("ev")
          expect(params.get("txtUser")).toBe("zs00000000")
          expect(params.get("btnValidacion")).toBe("Iniciar sesión")
          expect(params.get("hdmNavega")).toBe("Chrome")
          signedIn = params.get("txtPassword") === "correcta"
          if (signedIn && loginRedirects) {
            return { status: 302, data: "", headers: { location: loginRedirect }, url: req.url }
          }
          if (signedIn) return { status: 200, data: "", headers: {}, url: req.url }
        }
        return { status: 200, data: loginHTML, headers: {}, url: req.url }
      }
      if (!signedIn) {
        return {
          status: 200,
          data: loginHTML,
          headers: {},
          url: "https://dsia.uv.mx/miuv/escritorio/login.aspx",
        }
      }
      if (portalRedirect) {
        return { status: 302, data: "", headers: { location: portalRedirect }, url: req.url }
      }
      if (onlyPes && !pes) {
        return {
          status: 302,
          data: "",
          headers: { location: "https://dsia.uv.mx/MIUV/Portales/errorpage.html" },
          url: req.url,
        }
      }
      switch (page.toLowerCase()) {
        case "szicred.aspx":
          return { status: 200, data: cardHTML, headers: {}, url: req.url }
        case "szihorc.aspx":
          return { status: 200, data: scheduleHTML, headers: {}, url: req.url }
        case "szipalc.aspx":
          return { status: 200, data: progressHTML, headers: {}, url: req.url }
        case "szibec.aspx":
          return { status: 200, data: examsHTML, headers: {}, url: req.url }
        case "szipaca2.aspx": {
          if (req.method !== "POST") return { status: 200, data: gradesHTML("202701"), headers: {}, url: req.url }
          const params = new URLSearchParams(String(req.data ?? ""))
          expect(params.get("__EVENTTARGET")).toBe("ctl00$content$wucCali$ddlPeriodo")
          expect(params.get("__VIEWSTATE")).toBe("vs+/=&1")
          expect(params.get("ctl00$hdnApp")).toBe("LOCAL")
          return {
            status: 200,
            data: gradesHTML(params.get("ctl00$content$wucCali$ddlPeriodo") ?? ""),
            headers: {},
            url: req.url,
          }
        }
        default:
          return { status: 404, data: "", headers: {}, url: req.url }
      }
    }

    await expect(new MiUVClient(runner).signIn("zs00000000", "mala")).rejects.toMatchObject({
      kind: "invalidCredentials",
      message: "MiUV no aceptó el usuario o la contraseña.",
    })

    log.length = 0
    const client = new MiUVClient(runner)
    await client.signIn("zs00000000", "correcta")
    const snapshot = await client.load()
    expect(log).toEqual([
      "GET login.aspx",
      "POST login.aspx",
      "GET szicred.aspx",
      "GET szicred.aspx",
      "GET szihorc.aspx",
      "GET szipalc.aspx",
      "GET szibec.aspx",
      "GET szipaca2.aspx",
      "POST szipaca2.aspx",
    ])
    expect(snapshot.card?.name).toBe("Alex Ejemplo Pérez")
    expect(snapshot.classes).toHaveLength(2)
    expect(snapshot.progress?.earned).toBe(292)
    expect(snapshot.periods.map((p) => p.id)).toEqual(["202701", "202651"])
    expect(snapshot.periods[1].grades[0].grade).toBe("10")
    expect(snapshot.classes.map((c) => c.name)).toEqual(["SERVICIO SOCIAL", "CIENCIA DE DATOS"])

    loginRedirects = true
    for (const dest of [
      "https://dsia.uv.mx/MIUV/Escritorio/smutiles.aspx",
      "/MIUV/escritorio/SMUTILES.aspx",
      "smutiles.aspx?id=1",
    ]) {
      loginRedirect = dest
      log.length = 0
      await client.signIn("zs00000000", "correcta")
      expect(log).toHaveLength(4)
      expect(log[2].toLowerCase()).toBe("get smutiles.aspx")
    }

    loginRedirect = "https://dsiapes.uv.mx/MIUV/Escritorio/login.aspx?t=1"
    onlyPes = true
    log.length = 0
    const pesClient = new MiUVClient(runner)
    await pesClient.signIn("zs00000000", "correcta")
    expect(new URL(pesClient.portal).hostname).toBe("dsiapes.uv.mx")
    expect(log).toEqual([
      "GET login.aspx",
      "POST login.aspx",
      "GET pes:login.aspx",
      "GET pes:smutiles.aspx",
      "GET pes:szicred.aspx",
    ])
    const pesSnapshot = await pesClient.load()
    expect(pesSnapshot.periods).toHaveLength(2)
    expect(log.slice(5).every((entry) => entry.includes("pes:"))).toBe(true)

    await expect(client.load()).rejects.toMatchObject({ kind: "expired" })
    onlyPes = false

    for (const [destination, expectedPath] of [
      ["/MIUV/Escritorio/Default.aspx", "/MIUV/Escritorio/Default.aspx"],
      ["http://dsia.uv.mx/MIUV/escritorio/smutiles.aspx", "/MIUV/escritorio/smutiles.aspx"],
      ["https://otro.example/MIUV/Escritorio/login.aspx", "otro.example"],
    ]) {
      loginRedirect = destination
      log.length = 0
      await expect(client.signIn("zs00000000", "correcta")).rejects.toMatchObject({
        kind: "redirected",
        path: expectedPath,
      })
      expect(log).toEqual(["GET login.aspx", "POST login.aspx"])
    }
    loginRedirect = "https://dsia.uv.mx/MIUV/Escritorio/smutiles.aspx"

    portalRedirect = "/MIUV/Escritorio/smutiles.aspx?token=secreto"
    log.length = 0
    await expect(client.signIn("zs00000000", "correcta")).rejects.toMatchObject({
      kind: "redirected",
      path: "/MIUV/Escritorio/smutiles.aspx",
    })
    expect(log).toEqual(["GET login.aspx", "POST login.aspx", "GET smutiles.aspx", "GET szicred.aspx"])

    portalRedirect = "https://otro.example/x?y=1"
    await expect(client.load()).rejects.toMatchObject({ kind: "redirected", path: "otro.example" })

    portalRedirect = "/MIUV/Escritorio/login.aspx?ReturnUrl=%2fMIUV"
    await expect(client.load()).rejects.toMatchObject({ kind: "expired" })
    portalRedirect = undefined
    loginRedirects = false

    for (const blocked of [
      "https://dsia.uv.mx/MIUV/Escritorio/smutiles.aspx",
      "https://otro.example/login.aspx",
      "http://dsia.uv.mx/MIUV/portales/estudiantes/szicred.aspx",
      "https://dsia.uv.mx:8443/MIUV/portales/estudiantes/szicred.aspx",
      "https://dsia.uv.mx/MIUV/portales/estudiantes/../szicred.aspx",
      "https://dsia.uv.mx/MIUV/portales/estudiantes/szigral.aspx",
    ]) {
      expect(allowsMiUV(new URL(blocked))).toBe(false)
    }
    for (const ok of [
      "https://dsia.uv.mx/miuv/escritorio/login.aspx",
      "https://dsia.uv.mx/MIUV/portales/estudiantes/szihorc.aspx",
      "https://dsiapes.uv.mx/MIUV/Escritorio/login.aspx?t=1",
      "https://dsiapes.uv.mx/MIUV/portales/estudiantes/szipaca2.aspx",
    ]) {
      expect(allowsMiUV(new URL(ok))).toBe(true)
    }

    customResponder = (req) => ({ status: 200, data: "<html>Servicio no disponible</html>", headers: {}, url: req.url })
    log.length = 0
    await expect(client.signIn("zs00000000", "correcta")).rejects.toMatchObject({ kind: "unexpected" })
    expect(log).toEqual(["GET login.aspx"])
    customResponder = undefined

    signedIn = false
    await expect(client.load()).rejects.toMatchObject({ kind: "expired" })
  })
})

describe("MiUVStore", () => {
  it("reuses retained Eminus credentials once and rejects a login form from an older session", async () => {
    const storage = makeMemoryStorage()
    const retained = vi.spyOn(session, "retainedCredentials").mockReturnValue({
      user: "zs00000000",
      password: "demo",
    })
    const requests: HttpRequest[] = []
    const store = new MiUVStore(storage)
    store.makeClient = () => new MiUVClient(async (req) => {
      requests.push(req)
      return { status: 200, data: loginHTML, url: req.url, headers: {} }
    })
    try {
      await store.connect("a@uv.mx")
      expect(store.get().needsPassword).toBe(false)
      await Promise.all([store.refreshIfStale(), store.refreshIfStale()])
      expect(requests.map((req) => req.method ?? "GET")).toEqual(["GET", "POST"])
      expect(store.get()).toMatchObject({ loading: false, needsPassword: true })
      expect(store.get().error).toBe(new MiUVError("invalidCredentials").message)
      expect(retained).toHaveBeenCalledWith("a@uv.mx")
      await store.refreshIfStale()
      expect(requests).toHaveLength(2)
    } finally {
      retained.mockRestore()
    }
  })

  it("persists credentials separately, caches per account, respects 6h staleness, keeps old data on error, and handles demo mode", async () => {
    const storage = makeMemoryStorage()
    let failCard = false
    let networkCalls = 0
    let signedIn = false

    const runner = async (req: HttpRequest): Promise<HttpResponse> => {
      networkCalls += 1
      const page = new URL(req.url).pathname.split("/").pop()?.toLowerCase() ?? ""
      if (page === "login.aspx") {
        if (req.method === "POST") {
          signedIn = new URLSearchParams(String(req.data ?? "")).get("txtPassword") === "correcta"
          if (signedIn) return { status: 200, data: "", headers: {}, url: req.url }
        }
        return { status: 200, data: loginHTML, headers: {}, url: req.url }
      }
      if (!signedIn) {
        return { status: 200, data: loginHTML, headers: {}, url: "https://dsia.uv.mx/miuv/escritorio/login.aspx" }
      }
      if (page === "szicred.aspx") {
        return { status: 200, data: failCard ? "<html>Servicio no disponible</html>" : cardHTML, headers: {}, url: req.url }
      }
      if (page === "szihorc.aspx") return { status: 200, data: scheduleHTML, headers: {}, url: req.url }
      if (page === "szipalc.aspx") return { status: 200, data: progressHTML, headers: {}, url: req.url }
      if (page === "szibec.aspx") return { status: 200, data: examsHTML, headers: {}, url: req.url }
      if (page === "szipaca2.aspx") {
        const period = req.method === "POST" ? new URLSearchParams(String(req.data ?? "")).get("ctl00$content$wucCali$ddlPeriodo") ?? "202701" : "202701"
        return { status: 200, data: gradesHTML(period), headers: {}, url: req.url }
      }
      return { status: 404, data: "", headers: {}, url: req.url }
    }

    const store = new MiUVStore(storage)
    store.makeClient = () => new MiUVClient(runner)

    await store.connect("a@uv.mx")
    await store.refreshIfStale()
    expect(store.get().needsPassword).toBe(true)
    expect(store.get().snapshot).toBeUndefined()

    await store.refresh("zs00000000", "mala")
    expect(store.get().needsPassword).toBe(true)
    expect(store.get().error).toBe(new MiUVError("invalidCredentials").message)

    await store.refresh("zs00000000", "correcta")
    expect(store.get().needsPassword).toBe(false)
    expect(store.get().error).toBeUndefined()
    expect(store.get().snapshot?.classes).toHaveLength(2)
    expect(storage.secureData.has("miuv.credentials")).toBe(true)

    const cached = store.get().snapshot
    const callsBeforeStale = networkCalls
    await store.refreshIfStale()
    expect(networkCalls).toBe(callsBeforeStale)

    storage.prefsData.set("miuv.cache.a@uv.mx", { ...cached!, updated: Date.now() - MIUV_STALE_AFTER_MS - 1000 })
    const store2 = new MiUVStore(storage)
    store2.makeClient = () => new MiUVClient(runner)
    await store2.connect("a@uv.mx")
    await store2.refreshIfStale()
    expect(networkCalls).toBeGreaterThan(callsBeforeStale)

    failCard = true
    await store.refresh()
    expect(store.get().snapshot).toEqual(cached)
    expect(store.get().error).toBe(new MiUVError("unexpected").message)
    failCard = false

    store.switchAccount()
    expect(store.get().needsPassword).toBe(true)
    expect(store.get().snapshot).toEqual(cached)
    const callsBeforeSwitch = networkCalls
    await store.refreshIfStale()
    await store.refresh()
    expect(networkCalls).toBe(callsBeforeSwitch)

    await store.refresh("zs00000000", "correcta")
    expect(store.get().needsPassword).toBe(false)

    await store.connect("b@uv.mx")
    expect(store.get().snapshot).toBeUndefined()
    await store.connect("a@uv.mx")
    expect(store.get().snapshot?.classes).toHaveLength(2)

    await store.forget()
    expect(storage.secureData.has("miuv.credentials")).toBe(false)
    await store.connect("a@uv.mx")
    expect(store.get().snapshot).toBeUndefined()

    const demoStore = new MiUVStore(storage)
    let touchedNetwork = false
    demoStore.makeClient = () => {
      touchedNetwork = true
      return new MiUVClient(runner)
    }
    await demoStore.connect("demo", { demo: true, signedOut: true })
    expect(demoStore.get().needsPassword).toBe(true)
    expect(demoStore.get().snapshot).toBeUndefined()
    await demoStore.refresh("cualquiera", "secreto")
    expect(touchedNetwork).toBe(false)
    expect(demoStore.get().needsPassword).toBe(false)
    expect(demoStore.get().snapshot?.card?.name).toBe("Alex Ejemplo Pérez")
  })
})

describe("MiUV UI screens and agent readiness", () => {
  it("signs in on the welcome screen in demo mode and names every control", async () => {
    await miuv.connect("demo", { demo: true, signedOut: true })
    const pushed: string[] = []
    const nav = makeNav({ push: (route) => pushed.push(route.screen) })

    render(createElement(NavContext.Provider, { value: nav }, createElement(MiUVScreen)))

    const entries = agent.snapshot().filter((e) => !e.offPage && e.component !== "more")
    for (const entry of entries) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    }
    const labels = entries.map((e) => e.label)
    for (const expected of ["Usuario o matrícula", "Contraseña", "Entrar a MiUV", "Opciones de MiUV"]) {
      expect(labels).toContain(expected)
    }

    const res = await agent.act({
      steps: [
        { ref: "Usuario o matrícula", action: "setValue", args: ["zs21000000"] },
        { ref: "Contraseña", action: "setValue", args: ["demo123"] },
        { ref: "Entrar a MiUV", action: "press" },
      ],
    })
    expect(res.ok, res.error?.message).toBe(true)

    await waitFor(() => {
      expect(screen.getByText("Alex Ejemplo Pérez")).toBeTruthy()
    })

    const openSchedule = await agent.act({
      steps: [{ ref: "Horario", action: "press" }],
    })
    expect(openSchedule.ok, openSchedule.error?.message).toBe(true)
    expect(pushed).toContain("miuvSchedule")
  })

  it("renders schedule, grades, progress, exams, and credential screens cleanly", async () => {
    await miuv.connect("demo", { demo: true, signedOut: false })
    const nav = makeNav({ stack: [{ screen: "miuv" }, { screen: "miuvGrades" }] })

    const { unmount } = render(createElement(NavContext.Provider, { value: nav }, createElement(MiUVGradesScreen)))
    expect(screen.getByText("Internet de las Cosas")).toBeTruthy()
    const switchPeriod = await agent.act({
      steps: [{ ref: "Periodo", action: "setValue", args: ["Febrero - Julio 2026"] }],
    })
    expect(switchPeriod.ok, switchPeriod.error?.message).toBe(true)
    await waitFor(() => {
      expect(screen.getByText("Ciberseguridad Aplicada")).toBeTruthy()
    })
    unmount()

    const sched = render(
      createElement(NavContext.Provider, { value: nav }, createElement(MiUVScheduleScreen, { params: { day: "1" } })),
    )
    expect(screen.getByText("Ciencia de Datos")).toBeTruthy()
    const pickTuesday = await agent.act({
      steps: [{ ref: "Día de la semana", action: "setValue", args: ["Mar"] }],
    })
    expect(pickTuesday.ok, pickTuesday.error?.message).toBe(true)
    sched.unmount()

    const prog = render(createElement(NavContext.Provider, { value: nav }, createElement(MiUVProgressScreen)))
    expect(screen.getByText("81%")).toBeTruthy()
    expect(screen.getByText("292")).toBeTruthy()
    prog.unmount()

    const exams = render(createElement(NavContext.Provider, { value: nav }, createElement(MiUVExamsScreen)))
    expect(screen.getByText("Próximos")).toBeTruthy()
    expect(screen.getByText(/Anteriores/)).toBeTruthy()
    exams.unmount()

    const cred = render(createElement(NavContext.Provider, { value: nav }, createElement(MiUVCredentialScreen)))
    expect(screen.getByText("Alex Ejemplo Pérez")).toBeTruthy()
    expect(screen.getByAltText("Código QR de la credencial de MiUV")).toBeTruthy()
    cred.unmount()
  })
})
