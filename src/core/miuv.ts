import { useSyncExternalStore } from "react"
import { CapacitorCookies } from "@capacitor/core"
import { isNative, request, type HttpRequest, type HttpResponse } from "./http"
import { titleCase } from "./models"
import { prefs, secure } from "./storage"
import { campus, type CampusState } from "./store"
import { session } from "./session"
import { sampleMiUVSnapshot } from "./miuvSample"

export interface MiUVCard {
  name: string
  program: string
  campus: string
  enrollment: string
  validity: string
  photo?: string
  qr?: string
}

export interface MiUVSession {
  weekday: number
  time: string
  building: string
  room: string
  teacher: string
  email: string
}

export interface MiUVClass {
  id: string
  name: string
  nrc: string
  credits: string
  modality: string
  situation: string
  sessions: MiUVSession[]
}

export interface MiUVClassEntry {
  item: MiUVClass
  session: MiUVSession
}

export interface MiUVProgressArea {
  name: string
  required: number
  earned: number
  percent: number
}

export interface MiUVProgress {
  total: number
  earned: number
  remaining: number
  areas: MiUVProgressArea[]
}

export interface MiUVGrade {
  id: string
  course: string
  grade?: string
  status: string
  inKardex: boolean
  date: string
  attempt: string
  exam: string
  credits: string
}

export interface MiUVPeriod {
  id: string
  name: string
  grades: MiUVGrade[]
}

export interface MiUVExam {
  id: string
  nrc: string
  course: string
  teacher: string
  ordinary: string
  ordinaryTime: string
  extraordinary: string
  title: string
  building: string
  room: string
}

export interface MiUVExamEntry {
  id: string
  exam: MiUVExam
  kind: string
  date?: number
  raw: string
  detail: string
}

export interface MiUVSnapshot {
  card?: MiUVCard
  classes: MiUVClass[]
  progress?: MiUVProgress
  periods: MiUVPeriod[]
  exams: MiUVExam[]
  updated: number
}

export interface MiUVDay {
  weekday: number
  isToday: boolean
  isTomorrow: boolean
  title: string
  items: MiUVClassEntry[]
}

export type MiUVErrorKind = "invalidCredentials" | "expired" | "http" | "redirected" | "unexpected"

export class MiUVError extends Error {
  readonly kind: MiUVErrorKind
  readonly code?: number
  readonly path?: string

  constructor(kind: MiUVErrorKind, detail?: { code?: number; path?: string }) {
    super(errorMessage(kind, detail))
    this.name = "MiUVError"
    this.kind = kind
    this.code = detail?.code
    this.path = detail?.path
  }
}

function errorMessage(kind: MiUVErrorKind, detail?: { code?: number; path?: string }): string {
  switch (kind) {
    case "invalidCredentials":
      return "MiUV no aceptó el usuario o la contraseña."
    case "expired":
      return "La sesión de MiUV terminó. Vuelve a intentarlo."
    case "http":
      return `MiUV respondió con el error ${detail?.code ?? 0}.`
    case "redirected":
      return `MiUV redirigió a ${detail?.path ?? ""}, una página que la app no consulta.`
    case "unexpected":
      return "MiUV respondió algo que la app no reconoce."
  }
}

export const DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const
export const DAY_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const

function parseClockMinutes(text: string | undefined): number {
  if (!text) return 0
  const parts = text.split(":").map((p) => Number(p.trim()))
  return parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) ? parts[0] * 60 + parts[1] : 0
}

export function sessionStart(session: Pick<MiUVSession, "time">): number {
  return parseClockMinutes(session.time.split("-")[0])
}

export function sessionEnd(session: Pick<MiUVSession, "time">): number {
  const parts = session.time.split("-")
  return parseClockMinutes(parts[parts.length - 1])
}

export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
}

export function miuvWeekday(date: Date | number = new Date()): number {
  const d = date instanceof Date ? date : new Date(date)
  return ((d.getDay() + 6) % 7) + 1
}

export function miuvMinute(date: Date | number = new Date()): number {
  const d = date instanceof Date ? date : new Date(date)
  return d.getHours() * 60 + d.getMinutes()
}

export function classesOn(snapshot: MiUVSnapshot, weekday: number): MiUVClassEntry[] {
  const list: MiUVClassEntry[] = []
  for (const item of snapshot.classes) {
    for (const session of item.sessions) {
      if (session.weekday === weekday) list.push({ item, session })
    }
  }
  return list.sort((a, b) => sessionStart(a.session) - sessionStart(b.session))
}

export function nextClassDay(snapshot: MiUVSnapshot | undefined = miuv.get().snapshot, now: Date | number = new Date()): MiUVDay | undefined {
  if (!snapshot || snapshot.classes.length === 0) return undefined
  const today = miuvWeekday(now)
  const minute = miuvMinute(now)
  const todayItems = classesOn(snapshot, today)
  if (todayItems.some((entry) => sessionEnd(entry.session) >= minute)) {
    return { weekday: today, isToday: true, isTomorrow: false, title: "Hoy", items: todayItems }
  }
  for (let offset = 1; offset <= 7; offset++) {
    const day = ((today + offset - 1) % 7) + 1
    const items = classesOn(snapshot, day)
    if (items.length > 0) {
      const isTomorrow = offset === 1
      return {
        weekday: day,
        isToday: false,
        isTomorrow,
        title: isTomorrow ? "Mañana" : DAY_NAMES[day - 1],
        items,
      }
    }
  }
  return undefined
}

export function todayClasses(snapshot: MiUVSnapshot | undefined = miuv.get().snapshot, now: Date | number = new Date()): MiUVClassEntry[] {
  if (!snapshot) return []
  return classesOn(snapshot, miuvWeekday(now))
}

export function periodAverage(period: MiUVPeriod): number | undefined {
  const values = period.grades
    .map((g) => (g.grade != null ? Number(g.grade.replace(",", ".")) : NaN))
    .filter((v) => Number.isFinite(v))
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : undefined
}

export function parseExamDate(raw: string): number | undefined {
  const match = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!match) return undefined
  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  const d = new Date(year, month - 1, day)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return undefined
  return d.getTime()
}

export function examEntries(exams: MiUVExam[]): MiUVExamEntry[] {
  const entries: MiUVExamEntry[] = []
  for (const exam of exams) {
    const place = [exam.ordinaryTime, exam.building, exam.room].filter(Boolean).join(" · ")
    const items: [string, string, string][] = [
      ["Ordinario", exam.ordinary, place],
      ["Extraordinario", exam.extraordinary, ""],
      ["Título de suficiencia", exam.title, ""],
    ]
    for (const [kind, raw, detail] of items) {
      if (!raw) continue
      entries.push({
        id: `${exam.id}-${kind}`,
        exam,
        kind,
        date: parseExamDate(raw),
        raw,
        detail,
      })
    }
  }
  return entries.sort((a, b) => (a.date ?? Number.POSITIVE_INFINITY) - (b.date ?? Number.POSITIVE_INFINITY))
}

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  ntilde: "ñ",
  uuml: "ü",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  Ntilde: "Ñ",
  Uuml: "Ü",
}

export function decodeHTML(text: string): string {
  if (!text.includes("&")) return text
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, name: string) => {
    if (name.startsWith("#x") || name.startsWith("#X")) {
      const code = Number.parseInt(name.slice(2), 16)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full
    }
    if (name.startsWith("#")) {
      const code = Number.parseInt(name.slice(1), 10)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full
    }
    return ENTITIES[name] ?? full
  })
}

export function stripHTMLText(fragment: string): string {
  return decodeHTML(fragment.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim()
}

export function htmlAttribute(name: string, tag: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i")
  const match = tag.match(re)
  if (!match) return undefined
  return match[1] !== undefined ? match[1] : match[2]
}

// Reads text only from leaf span/a/label elements with an id, never inserting HTML into the DOM.
export const miuvHTML = {
  labels(html: string): Record<string, string> {
    const result: Record<string, string> = {}
    const re = /<(span|a|label)\b([^>]*)>((?:(?!<(?:span|a|label)\b).)*?)<\/\1>/gis
    for (const match of html.matchAll(re)) {
      const id = htmlAttribute("id", match[2])
      if (id) result[id] = stripHTMLText(match[3])
    }
    return result
  },

  hiddenFields(html: string): [string, string][] {
    const fields: [string, string][] = []
    for (const match of html.matchAll(/<input\b[^>]*>/gi)) {
      const tag = match[0]
      if (htmlAttribute("type", tag)?.toLowerCase() !== "hidden") continue
      const name = htmlAttribute("name", tag)
      if (!name) continue
      fields.push([name, decodeHTML(htmlAttribute("value", tag) ?? "")])
    }
    return fields
  },

  select(html: string, idSuffix: string): { name: string; options: { value: string; text: string; selected: boolean }[] } | undefined {
    const lowerSuffix = idSuffix.toLowerCase()
    for (const match of html.matchAll(/<select\b([^>]*)>(.*?)<\/select>/gis)) {
      const id = htmlAttribute("id", match[1])
      const name = htmlAttribute("name", match[1])
      if (!id || !name || !id.toLowerCase().endsWith(lowerSuffix)) continue
      const options = [...match[2].matchAll(/<option\b([^>]*)>(.*?)<\/option>/gis)].map((opt) => ({
        value: decodeHTML(htmlAttribute("value", opt[1]) ?? ""),
        text: stripHTMLText(opt[2]),
        selected: /\bselected\b/i.test(opt[1]),
      }))
      return { name, options }
    }
    return undefined
  },

  imageDataURI(html: string, idSuffix: string): string | undefined {
    for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
      const id = htmlAttribute("id", match[0])
      if (!id || !id.endsWith(idSuffix)) continue
      const src = htmlAttribute("src", match[0])
      if (!src) continue
      const parsed = src.match(/^data:(image\/(?:jpeg|jpg|png|gif|webp))(?:;[^,;]*)?;base64,([\s\S]+)$/i)
      if (!parsed) continue
      const mime = parsed[1].toLowerCase() === "image/jpg" ? "image/jpeg" : parsed[1].toLowerCase()
      const b64 = parsed[2].replace(/\s+/g, "")
      if (!b64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) continue
      return `data:${mime};base64,${b64}`
    }
    return undefined
  },

  rows(html: string, tableSuffix: string): Record<string, string>[] {
    let body: string | undefined
    for (const match of html.matchAll(/<table\b([^>]*)>(.*?)<\/table>/gis)) {
      if (htmlAttribute("id", match[1])?.endsWith(tableSuffix)) {
        body = match[2]
        break
      }
    }
    if (!body) return []
    const out: Record<string, string>[] = []
    for (const row of body.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gis)) {
      const cells: Record<string, string> = {}
      for (const cell of row[1].matchAll(/<td\b([^>]*)>(.*?)<\/td>/gis)) {
        const cls = htmlAttribute("class", cell[1])
        if (cls) cells[cls] = stripHTMLText(cell[2])
      }
      if (Object.keys(cells).length > 0) out.push(cells)
    }
    return out
  },
}

function labelValue(labels: Record<string, string>, pattern: string): string {
  const re = new RegExp(`_${pattern}$`, "i")
  for (const [k, v] of Object.entries(labels)) {
    if (re.test(k)) return v
  }
  return ""
}

function labelIndices(labels: Record<string, string>, pattern: string): number[] {
  const re = new RegExp(`_${pattern}_(\\d+)$`, "i")
  const set = new Set<number>()
  for (const k of Object.keys(labels)) {
    const m = k.match(re)
    if (m) set.add(Number(m[1]))
  }
  return [...set].sort((a, b) => a - b)
}

function strictInt(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (!/^-?\d+$/.test(trimmed)) return undefined
  const n = Number(trimmed)
  return Number.isSafeInteger(n) ? n : undefined
}

const DAY_PATTERNS = ["Lunes", "Martes", "Mi.rcoles", "Jueves", "Viernes", "S.bado", "Domingo"]

export const miuvParse = {
  card(html: string): MiUVCard {
    const labels = miuvHTML.labels(html)
    return {
      name: labelValue(labels, "lblNombreE"),
      program: labelValue(labels, "lblPrograma"),
      campus: labelValue(labels, "lblCampus"),
      enrollment: labelValue(labels, "lblMatricula"),
      validity: labelValue(labels, "lblVigencia"),
      photo: miuvHTML.imageDataURI(html, "imgFoto2"),
      qr: miuvHTML.imageDataURI(html, "imagen"),
    }
  },

  schedule(html: string): MiUVClass[] {
    const labels = miuvHTML.labels(html)
    return labelIndices(labels, "dlHorario_lblCampoExp").map((index) => {
      const prefix = `dlHorariosDias_${index}_`
      const sessions: MiUVSession[] = []
      DAY_PATTERNS.forEach((day, offset) => {
        for (const panel of labelIndices(labels, `${prefix}lblCampo${day}`)) {
          const time = labelValue(labels, `${prefix}lblCampo${day}_${panel}`)
          if (!time) continue
          const email = labelValue(labels, `${prefix}lblCorreo_${panel}`).replace(/^Correo:\s*/i, "")
          sessions.push({
            weekday: offset + 1,
            time,
            building: labelValue(labels, `${prefix}lblCampoEdificio_${panel}`),
            room: labelValue(labels, `${prefix}lblCampoSalon_${panel}`),
            teacher: labelValue(labels, `${prefix}lblCampoAcademico_${panel}`),
            email,
          })
        }
      })
      sessions.sort((a, b) => a.weekday - b.weekday || sessionStart(a) - sessionStart(b))
      const name = labelValue(labels, `dlHorario_lblCampoExp_${index}`)
      const nrc = labelValue(labels, `dlHorario_lblCampoNRC_${index}`)
      return {
        id: nrc || name,
        name,
        nrc,
        credits: labelValue(labels, `dlHorario_lblCampoCreditos_${index}`),
        modality: labelValue(labels, `dlHorario_lblModalidad_${index}`),
        situation: labelValue(labels, `dlHorario_lblCampoSituacion_${index}`),
        sessions,
      }
    })
  },

  progress(html: string): MiUVProgress | undefined {
    const labels = miuvHTML.labels(html)
    const total = strictInt(labelValue(labels, "lblCreProgram"))
    if (total === undefined) return undefined
    const areas: MiUVProgressArea[] = []
    for (const key of ["Bg", "Id", "Fd", "Ft", "El"]) {
      const required = strictInt(labelValue(labels, `lbl${key}CrMin`))
      if (required === undefined) continue
      const rawName = [labelValue(labels, `lblTiArea${key}`), labelValue(labels, `lbltituTile${key}`)]
        .filter(Boolean)
        .join(" ")
      const percentDigits = labelValue(labels, `lbl${key}Por`).replace(/\D/g, "")
      areas.push({
        name: titleCase(rawName),
        required,
        earned: strictInt(labelValue(labels, `lbl${key}CrOb`)) ?? 0,
        percent: percentDigits ? Number(percentDigits) : 0,
      })
    }
    return {
      total,
      earned: strictInt(labelValue(labels, "lblCreObt")) ?? 0,
      remaining: strictInt(labelValue(labels, "lblCreXcu")) ?? 0,
      areas,
    }
  },

  grades(html: string): MiUVGrade[] {
    const labels = miuvHTML.labels(html)
    return labelIndices(labels, "dlCalifica_lblMateria").map((index) => {
      const field = (name: string) => labelValue(labels, `dlCalifica_${name}_${index}`)
      const grade = field("lblCalifica")
      const course = field("lblMateria")
      return {
        id: course,
        course,
        grade: grade || undefined,
        status: grade ? "" : field("lblError"),
        inKardex: field("lblCar").toUpperCase() === "SI",
        date: field("lblFechaAprob"),
        attempt: field("lblInscripci.n"),
        exam: field("lblModoExa"),
        credits: field("lblCreditos"),
      }
    })
  },

  exams(html: string): MiUVExam[] {
    const exams: MiUVExam[] = []
    for (const cells of miuvHTML.rows(html, "gvCalendario")) {
      const nrc = cells.colNrc
      if (!nrc) continue
      const course = cells.colEEd ?? ""
      exams.push({
        id: nrc + course,
        nrc,
        course,
        teacher: cells.colAca ?? "",
        ordinary: cells.colFe ?? "",
        ordinaryTime: cells.colHi ?? "",
        extraordinary: cells.coleFe ?? "",
        title: cells.coltFe ?? "",
        building: cells.colEdA ?? "",
        room: cells.colSalA ?? "",
      })
    }
    return exams
  },
}

const LOGIN_URL = "https://dsia.uv.mx/miuv/escritorio/login.aspx"
const HOSTS = new Set(["dsia.uv.mx", "dsiapes.uv.mx"])
const PAGES = ["szicred.aspx", "szihorc.aspx", "szipalc.aspx", "szibec.aspx", "szipaca2.aspx"]
const DEFAULT_PORTAL = "https://dsia.uv.mx/MIUV/portales/estudiantes/"
const DEVICE_FIELDS: Record<string, string> = {
  hdmNavega: "Chrome",
  hdmSO: "Android",
  hdmDispo: "Mobile",
  hdmModCel: "Android",
}

export type HttpRunner = (req: HttpRequest) => Promise<HttpResponse>

export function encodeForm(fields: [string, string][]): string {
  return new URLSearchParams(fields).toString()
}

function parseURL(raw: string | undefined, base?: string): URL | undefined {
  if (!raw) return undefined
  try {
    return new URL(raw, base)
  } catch {
    return undefined
  }
}

function securePath(url: URL | undefined): string | undefined {
  if (!url) return undefined
  if (url.protocol !== "https:") return undefined
  const host = url.hostname.toLowerCase()
  if (!HOSTS.has(host)) return undefined
  if (url.port || url.username || url.password) return undefined
  return url.pathname.toLowerCase()
}

export function allowsMiUV(url: URL | undefined): boolean {
  const path = securePath(url)
  if (!path) return false
  if (path === "/miuv/escritorio/login.aspx") return true
  return PAGES.some((page) => path === `/miuv/portales/estudiantes/${page}`)
}

export function allowsMiUVSignIn(url: URL | undefined): boolean {
  return allowsMiUV(url) || securePath(url) === "/miuv/escritorio/smutiles.aspx"
}

function isLoginURL(url: URL | undefined): boolean {
  return url?.pathname.toLowerCase().endsWith("login.aspx") ?? false
}

function endsSessionURL(url: URL | undefined): boolean {
  return isLoginURL(url) || (url?.pathname.toLowerCase().endsWith("/errorpage.html") ?? false)
}

function redirectPath(target: URL): string {
  const host = target.hostname.toLowerCase()
  return HOSTS.has(host) ? target.pathname : host || target.pathname
}

export class MiUVClient {
  portal = DEFAULT_PORTAL
  private readonly run: HttpRunner

  constructor(run: HttpRunner = request) {
    this.run = run
  }

  async signIn(user: string, password: string): Promise<void> {
    this.portal = DEFAULT_PORTAL
    const formHTML = await this.get(LOGIN_URL, true)
    const hidden = miuvHTML.hiddenFields(formHTML)
    const hasViewState = hidden.some(([name, value]) => name === "__VIEWSTATE" && value.length > 0)
    const hasEventVal = hidden.some(([name, value]) => name === "__EVENTVALIDATION" && value.length > 0)
    if (!hasViewState || !hasEventVal) throw new MiUVError("unexpected")

    const fields: [string, string][] = hidden.map(([name, value]) => [name, DEVICE_FIELDS[name] ?? value])
    fields.push(["txtUser", user], ["txtPassword", password], ["btnValidacion", "Iniciar sesión"])

    let currentUrl = LOGIN_URL
    let response = (await this.post(LOGIN_URL, fields, true)).response

    for (let step = 0; step < 5; step++) {
      if (response.status < 300 || response.status >= 400) break
      const target = this.redirectTarget(response, currentUrl)
      if (!target) break
      if (!allowsMiUVSignIn(target)) throw new MiUVError("redirected", { path: redirectPath(target) })
      currentUrl = target.toString()
      response = await this.raw({ url: currentUrl })
    }

    if (response.status >= 300 && response.status < 400) throw new MiUVError("unexpected")
    if (response.status !== 200) throw new MiUVError("http", { code: response.status })

    const finalUrl = parseURL(response.url || currentUrl, currentUrl)
    const host = finalUrl?.hostname.toLowerCase()
    if (!finalUrl || !allowsMiUVSignIn(finalUrl)) throw new MiUVError("unexpected")
    if (isLoginURL(finalUrl) && typeof response.data === "string" &&
        miuvHTML.hiddenFields(response.data).some(([name]) => name === "__EVENTVALIDATION")) {
      throw new MiUVError("invalidCredentials")
    }
    if (host && !isLoginURL(finalUrl)) {
      this.portal = `https://${host}/MIUV/portales/estudiantes/`
    }

    try {
      await this.page("szicred.aspx")
    } catch (error) {
      if (error instanceof MiUVError && error.kind === "expired") throw new MiUVError("invalidCredentials")
      throw error
    }
  }

  async load(): Promise<MiUVSnapshot> {
    const card = miuvParse.card(await this.page("szicred.aspx"))
    if (!card.name || !card.enrollment) throw new MiUVError("unexpected")

    const classes = miuvParse.schedule(await this.page("szihorc.aspx"))
    const progress = miuvParse.progress(await this.page("szipalc.aspx"))
    const exams = miuvParse.exams(await this.page("szibec.aspx"))
    const periods = await this.loadPeriods()

    const fullNames = periods.flatMap((p) => p.grades).map((g) => g.course)
    for (const item of classes) {
      if (!item.nrc) continue
      const prefix = `${item.nrc}-`
      const match = fullNames.find((course) => course.startsWith(prefix))
      if (match) item.name = match.slice(prefix.length)
    }

    return {
      card,
      classes,
      progress,
      periods,
      exams,
      updated: Date.now(),
    }
  }

  private async loadPeriods(): Promise<MiUVPeriod[]> {
    const url = `${this.portal}szipaca2.aspx`
    const html = await this.get(url)
    const select = miuvHTML.select(html, "ddlPeriodo")
    if (!select) {
      return [{ id: "", name: "Periodo actual", grades: miuvParse.grades(html) }]
    }
    const periods: MiUVPeriod[] = []
    for (const option of select.options.filter((option) => option.value).slice(0, 3)) {
      if (option.selected) {
        periods.push({ id: option.value, name: option.text, grades: miuvParse.grades(html) })
        continue
      }
      const fields: [string, string][] = miuvHTML
        .hiddenFields(html)
        .filter(([name]) => name !== "__EVENTTARGET")
      fields.push(["__EVENTTARGET", select.name], [select.name, option.value])
      const { text, finalUrl } = await this.post(url, fields)
      if (endsSessionURL(finalUrl)) throw new MiUVError("expired")
      periods.push({ id: option.value, name: option.text, grades: miuvParse.grades(text) })
    }
    return periods
  }

  private page(name: string): Promise<string> {
    return this.get(`${this.portal}${name}`)
  }

  private raw(req: HttpRequest): Promise<HttpResponse> {
    return this.run({
      ...req,
      responseType: "text",
      disableRedirects: true,
    })
  }

  private redirectTarget(res: HttpResponse, requestUrl: string): URL | undefined {
    const location = res.headers["location"]?.trim()
    if (!location) return undefined
    const base = parseURL(res.url || requestUrl, requestUrl)
    return parseURL(location, base?.toString() ?? requestUrl)
  }

  private checkResponse(res: HttpResponse, requestUrl: string): URL {
    if (res.status >= 300 && res.status < 400) {
      const target = this.redirectTarget(res, requestUrl)
      if (!target) throw new MiUVError("http", { code: res.status })
      const known = HOSTS.has(target.hostname.toLowerCase())
      if (known && endsSessionURL(target)) throw new MiUVError("expired")
      throw new MiUVError("redirected", { path: redirectPath(target) })
    }
    if (res.status !== 200) throw new MiUVError("http", { code: res.status })
    const finalUrl = parseURL(res.url || requestUrl, requestUrl)
    if (!allowsMiUV(finalUrl)) throw new MiUVError("unexpected")
    return finalUrl!
  }

  private async get(url: string, allowLogin = false): Promise<string> {
    let currentUrl = url
    let res = await this.raw({
      url: currentUrl,
      headers: allowLogin && !isNative ? { "X-MiUV-New-Session": "1" } : undefined,
    })
    for (let step = 0; step < 5; step++) {
      if (res.status < 300 || res.status >= 400) break
      const target = this.redirectTarget(res, currentUrl)
      if (!target) throw new MiUVError("http", { code: res.status })
      const known = HOSTS.has(target.hostname.toLowerCase())
      if (!allowLogin && known && endsSessionURL(target)) throw new MiUVError("expired")
      if (!allowsMiUV(target)) throw new MiUVError("redirected", { path: redirectPath(target) })
      currentUrl = target.toString()
      res = await this.raw({ url: currentUrl })
    }
    const finalUrl = this.checkResponse(res, currentUrl)
    if (!allowLogin && endsSessionURL(finalUrl)) throw new MiUVError("expired")
    return typeof res.data === "string" ? res.data : ""
  }

  private async post(
    url: string,
    fields: [string, string][],
    signingIn = false,
  ): Promise<{ text: string; response: HttpResponse; finalUrl: URL }> {
    const response = await this.raw({
      url,
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      data: encodeForm(fields),
    })
    if (signingIn && response.status >= 300 && response.status < 400) {
      return {
        text: typeof response.data === "string" ? response.data : "",
        response,
        finalUrl: parseURL(response.url || url, url) ?? new URL(url),
      }
    }
    const finalUrl = this.checkResponse(response, url)
    return {
      text: typeof response.data === "string" ? response.data : "",
      response,
      finalUrl,
    }
  }
}

export interface MiUVState {
  snapshot?: MiUVSnapshot
  loading: boolean
  error?: string
  needsPassword: boolean
  demo: boolean
  account: string
}

interface SavedMiUVCredentials {
  account: string
  user: string
  password: string
}

export interface MiUVStorage {
  secure: typeof secure
  prefs: typeof prefs
}

const CREDENTIALS_KEY = "miuv.credentials"
export const MIUV_STALE_AFTER_MS = 6 * 60 * 60 * 1000

const initialState: MiUVState = {
  loading: false,
  needsPassword: false,
  demo: false,
  account: "",
}

export class MiUVStore {
  state: MiUVState = initialState
  makeClient: () => MiUVClient = () => new MiUVClient()
  private readonly storage: MiUVStorage
  private listeners = new Set<() => void>()
  private typed?: { user: string; password: string }
  private skipsSaved = false
  private generation = 0
  private ready?: Promise<void>
  private connectedAccount?: string
  private wasSignedIn = false
  private pendingRefresh?: Promise<void>

  constructor(storage: MiUVStorage = { secure, prefs }) {
    this.storage = storage
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  get = (): MiUVState => this.state

  private set(patch: Partial<MiUVState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((l) => l())
  }

  private cacheKey(account: string): string {
    return `miuv.cache.${account}`
  }

  syncFromCampus(campusState: CampusState) {
    if (campusState.status === "starting") return
    if (campusState.status === "signedOut") {
      if (this.wasSignedIn) {
        this.wasSignedIn = false
        void this.forget()
      }
      return
    }
    this.wasSignedIn = true
    const account = campusState.demo ? "demo" : campusState.account || campusState.username
    const signedOutDemo =
      campusState.demo &&
      typeof location !== "undefined" &&
      new URLSearchParams(location.search).has("demo-miuv-signed-out")
    void this.connect(account, { demo: campusState.demo, signedOut: signedOutDemo })
  }

  async connect(account: string, options?: { demo?: boolean; signedOut?: boolean }): Promise<void> {
    const demo = options?.demo ?? false
    const key = demo ? `demo:${options?.signedOut ? "out" : "in"}` : account
    if (this.connectedAccount === key) return this.ready
    this.connectedAccount = key
    this.generation += 1
    const current = this.generation
    this.typed = undefined
    this.skipsSaved = false

    if (demo) {
      const signedOut = options?.signedOut ?? false
      this.ready = Promise.resolve()
      this.set({
        snapshot: signedOut ? undefined : sampleMiUVSnapshot(),
        loading: false,
        error: undefined,
        needsPassword: signedOut,
        demo: true,
        account: "demo",
      })
      return
    }

    if (!account) {
      this.ready = Promise.resolve()
      this.set({ ...initialState })
      return
    }

    this.set({
      snapshot: undefined,
      loading: false,
      error: undefined,
      needsPassword: false,
      demo: false,
      account,
    })

    this.ready = (async () => {
      const [cached, saved] = await Promise.all([
        this.storage.prefs.get<MiUVSnapshot>(this.cacheKey(account)),
        this.savedCredentials(account),
      ])
      if (current !== this.generation) return
      this.set({
        snapshot: cached,
        needsPassword: !saved,
      })
    })()

    await this.ready
  }

  private async savedCredentials(account: string) {
    const saved = await this.storage.secure.get<SavedMiUVCredentials>(CREDENTIALS_KEY)
    if (saved?.account === account && saved.user && saved.password) return saved
    return session.retainedCredentials(account)
  }

  private async clearNativeCookies(): Promise<void> {
    // MiUV is the only service in this app that uses the native cookie jar.
    if (isNative) await CapacitorCookies.clearAllCookies()
  }

  async forget(): Promise<void> {
    const account = this.state.account
    const wasDemo = this.state.demo
    this.connectedAccount = undefined
    this.generation += 1
    this.typed = undefined
    this.skipsSaved = false
    this.ready = undefined
    const previousRefresh = this.pendingRefresh
    const cleanup = wasDemo ? undefined : (async () => {
      await previousRefresh
      await Promise.allSettled([
        account ? this.storage.prefs.remove(this.cacheKey(account)) : Promise.resolve(),
        this.storage.secure.remove(CREDENTIALS_KEY),
        this.clearNativeCookies(),
      ])
    })()
    this.pendingRefresh = cleanup ?? previousRefresh
    this.set({ ...initialState })
    await cleanup
    if (this.pendingRefresh === cleanup) this.pendingRefresh = undefined
  }

  switchAccount(): void {
    this.generation += 1
    this.typed = undefined
    this.skipsSaved = true
    this.set({
      loading: false,
      error: undefined,
      needsPassword: true,
    })
  }

  async refreshIfStale(): Promise<void> {
    if (this.ready) await this.ready
    if (!this.state.account || this.state.demo || this.state.loading || this.state.needsPassword) return
    const updated = this.state.snapshot?.updated
    if (updated != null && Date.now() - updated < MIUV_STALE_AFTER_MS) return
    await this.refresh()
  }

  async refresh(user?: string, password?: string): Promise<void> {
    const current = this.generation
    if (this.ready) await this.ready
    if (current !== this.generation) return
    if (this.state.demo) {
      if (user !== undefined || password !== undefined) {
        if (!user?.trim() || !password) {
          this.set({ error: "Escribe tu usuario y tu contraseña." })
          return
        }
        this.set({
          snapshot: sampleMiUVSnapshot(),
          needsPassword: false,
          error: undefined,
          loading: false,
        })
      } else if (this.state.snapshot) {
        this.set({
          snapshot: { ...this.state.snapshot, updated: Date.now() },
          error: undefined,
        })
      }
      return
    }

    const account = this.state.account
    const typed = user !== undefined && password !== undefined
    if (!account || this.state.loading || (this.state.needsPassword && !typed)) return

    this.set({ loading: true, error: undefined })
    const previousRefresh = this.pendingRefresh
    const refresh = (async () => {
      try {
        await previousRefresh
        if (current !== this.generation) return
        const credentials = typed
          ? { user: user.trim(), password }
          : this.typed ?? (this.skipsSaved ? undefined : await this.savedCredentials(account))
        if (current !== this.generation) return
        if (!credentials?.user || !credentials.password) {
          this.set({ needsPassword: true })
          return
        }

        await this.clearNativeCookies()
        if (current !== this.generation) return
        const client = this.makeClient()
        await client.signIn(credentials.user, credentials.password)
        if (current !== this.generation) return
        const fresh = await client.load()
        if (current !== this.generation) return
        this.typed = credentials
        this.skipsSaved = false
        await Promise.allSettled([
          this.storage.prefs.set(this.cacheKey(account), fresh),
          typed ? this.storage.secure.set(CREDENTIALS_KEY, { ...credentials, account }) : Promise.resolve(),
        ])
        if (current === this.generation) this.set({ snapshot: fresh, needsPassword: false })
      } catch (error) {
        if (current !== this.generation) return
        const invalid = error instanceof MiUVError && error.kind === "invalidCredentials"
        if (invalid) {
          this.typed = undefined
          this.skipsSaved = true
          await this.storage.secure.remove(CREDENTIALS_KEY)
        }
        if (current !== this.generation) return
        this.set({
          needsPassword: invalid || this.state.needsPassword,
          error: error instanceof MiUVError ? error.message : "No se pudo consultar MiUV. Revisa tu conexión.",
        })
      } finally {
        if (current === this.generation) this.set({ loading: false })
      }
    })()
    this.pendingRefresh = refresh
    try {
      await refresh
    } finally {
      if (this.pendingRefresh === refresh) this.pendingRefresh = undefined
    }
  }
}

export const miuv = new MiUVStore()
campus.subscribe(() => miuv.syncFromCampus(campus.get()))
miuv.syncFromCampus(campus.get())

export function useMiUV(): MiUVState {
  return useSyncExternalStore(miuv.subscribe, miuv.get)
}
