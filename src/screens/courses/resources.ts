import { EminusError, files, fullName, localDate } from "../../core/api"
import { formatDate, formatDateTime, formatTime, relative } from "../../core/format"
import { dueGroup, flag, mediaURL, num, str, titleCase, type Activity, type CampusFile, type Course, type Row } from "../../core/models"
import { links, safeLink } from "../../core/richtext"
import { isDone, type CampusState } from "../../core/store"

export interface Resource {
  id: string
  title: string
  subtitle: string
  text: string
  files: CampusFile[]
  link?: string
  author?: string
  date?: number
  email?: string
  photoURL?: string
  lastAccess?: number
  commentCount?: number
  newCommentCount?: number
  unread: boolean
  responses: Resource[]
  replyTo?: Row
}

function pick(row: Row, keys: string[]): string {
  for (const key of keys) {
    const value = str(row[key])
    if (value) return value
  }
  return ""
}

export function courseDate(raw: unknown): number | undefined {
  const text = str(raw)
  if (!text || text.startsWith("0001-")) return undefined
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(text)) {
    const t = Date.parse(text)
    return Number.isNaN(t) ? undefined : t
  }
  return localDate(text)
}

function author(row: Row): string {
  const sender = row.remitente
  if (sender && typeof sender === "object" && !Array.isArray(sender)) {
    const name = fullName(sender as Row)
    if (name) return titleCase(name)
  }
  const name = pick(row, ["nombreCompleto", "nombreRemitente", "autor", "nombreUsuario"]) || fullName(row)
  return name ? titleCase(name) : ""
}

export function resource(row: Row, fallback: string): Resource {
  const id = pick(row, ["idElemento", "idMensaje", "idForo", "idExamen", "idUsuario", "idComentarioForo", "id", "idSalonInteractivo", "idUnidad"])
  const title = pick(row, ["titulo", "nombre", "asunto", "nombreElemento", "unidad", "nombreUnidad"])
  const link = safeLink(pick(row, ["url", "enlace", "link", "urlReunion"]))
  const date = courseDate(pick(row, ["fecha", "fechaEnvio", "fechaRegistro", "fechaCreacion"]))
  return {
    id: id || fallback,
    title: title || fallback,
    subtitle: pick(row, ["nombreCompleto", "fecha", "fechaEnvio", "tipoPerfil"]),
    text: pick(row, ["descripcion", "contenido", "mensaje", "texto", "contenidoRecortado"]),
    files: files(row),
    link: link?.startsWith("https://") ? link : undefined,
    author: author(row) || undefined,
    date,
    commentCount: num(row.totalComentarios),
    newCommentCount: num(row.nuevosComentarios),
    unread: row.leido != null && !flag(row.leido),
    responses: [],
  }
}

export function member(row: Row, index: number): Resource {
  const item = resource(row, `Integrante ${index + 1}`)
  const name = ["nombre", "paterno", "materno"].map((k) => str(row[k])).filter(Boolean).join(" ")
  return {
    ...item,
    title: titleCase(name || str(row.nombreCompleto) || item.title),
    subtitle: str(row.tipoPerfil),
    email: str(row.correo),
    photoURL: mediaURL(row.ruta),
    lastAccess: localDate(row.ultimoAcceso),
  }
}

export function memberRole(item: Resource): string {
  const role = item.subtitle.trim()
  switch (role.toLowerCase()) {
    case "facilitador":
    case "facilitadora":
    case "docente":
    case "profesor":
    case "profesora":
      return "Docentes"
    case "alumno":
    case "alumna":
    case "estudiante":
      return "Estudiantes"
    case "":
      return "Sin rol"
    default:
      return role
  }
}

export function groupMembers(items: Resource[], query: string): { role: string; members: Resource[] }[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const matches = items.filter((item) => {
    const text = fold([item.title, item.subtitle, memberRole(item), item.email ?? ""].join(" "))
    return words.every((w) => text.includes(w))
  })
  const groups = new Map<string, Resource[]>()
  for (const item of matches) {
    const role = memberRole(item)
    groups.set(role, [...(groups.get(role) ?? []), item])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === "Docentes" ? -1 : b === "Docentes" ? 1 : a.localeCompare(b, "es")))
    .map(([role, members]) => ({ role, members: members.sort((a, b) => a.title.localeCompare(b.title, "es")) }))
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

export function mailLink(email?: string): string | undefined {
  if (!email) return undefined
  const parts = email.split("@")
  if (parts.length !== 2 || parts.some((p) => !p) || /[\s?#,;:<>]/.test(email)) return undefined
  return `mailto:${email}`
}

export interface ExamInfo {
  id: string
  title: string
  description: string
  start?: number
  end?: number
  startLabel?: string
  endLabel?: string
  duration: string
  grade: string
  files: CampusFile[]
  link?: string
}

function dateLabel(date: number | undefined, raw: string): string | undefined {
  if (date != null) return formatDateTime(date)
  return !raw || raw.startsWith("0001-") ? undefined : raw
}

export function exam(row: Row, index: number): ExamInfo {
  const item = resource(row, `Examen ${index + 1}`)
  const grade = num(row.calificacion)
  const startRaw = str(row.fechaInicio)
  const endRaw = str(row.fechaTermino)
  const time = str(row.tiempo)
  const start = courseDate(startRaw)
  const end = courseDate(endRaw)
  return {
    id: item.id,
    title: item.title,
    description: item.text,
    start,
    end,
    startLabel: dateLabel(start, startRaw),
    endLabel: dateLabel(end, endRaw),
    duration: /^\d+$/.test(time) ? `${time} min` : time,
    grade: grade != null ? `Calificación: ${grade} / ${str(row.valor)}` : "Sin calificación",
    files: item.files,
    link: item.link,
  }
}

export type ExamStatus = { title: string; tone: "neutral" | "accent" | "success" | "warning" }

export function examStatus(info: Pick<ExamInfo, "start" | "end">, now = Date.now()): ExamStatus {
  if (info.end != null && info.end <= now) return { title: "Cerrado", tone: "neutral" }
  if (info.start != null) {
    if (now < info.start) return { title: "Próximo", tone: "accent" }
    if (info.end != null) return { title: "Abierto", tone: "success" }
  }
  return { title: "Vigencia sin confirmar", tone: "warning" }
}

export interface TrackingItem {
  id: string
  title: string
  detail: string
  done: boolean
  text: string
  link?: string
  files: CampusFile[]
}

export interface Tracking {
  resources: string
  points: string
  groups: { key: string; title: string; icon: string; items: TrackingItem[] }[]
}

const trackingGroups = [
  { key: "actividades", title: "Actividades", icon: "checklist" },
  { key: "foros", title: "Foros", icon: "chat" },
  { key: "examenes", title: "Exámenes", icon: "exam" },
]

export function tracking(list: Row[]): Tracking {
  const row = list[0] ?? {}
  const detail = (row.detalle && typeof row.detalle === "object" ? row.detalle : {}) as Row
  return {
    resources: str(row.totalRecursos, "Sin datos"),
    points: str(row.totalPuntos, "Sin datos"),
    groups: trackingGroups.map((group) => ({
      ...group,
      items: (Array.isArray(detail[group.key]) ? (detail[group.key] as Row[]) : []).map((entry, i) => {
        const item = resource(entry, `${group.title} ${i + 1}`)
        const done = !!str(entry.realizado) && !["0", "false"].includes(str(entry.realizado).toLowerCase())
        return {
          id: `${group.key}-${item.id}-${i}`,
          title: item.title,
          detail: [str(entry.valor), done ? "Realizado" : "Sin realizar"].filter(Boolean).join(" · "),
          done,
          text: item.text,
          link: item.link,
          files: item.files,
        }
      }),
    })),
  }
}

export function fraction(value: string): number | undefined {
  const sides = value.split("/").map((s) => num(s.trim()))
  if (sides.length === 2 && sides[0] != null && sides[1] != null && sides[1] > 0 && sides[0] >= 0) return Math.min(sides[0] / sides[1], 1)
  if (value.trim().endsWith("%")) {
    const percent = num(value.trim().slice(0, -1))
    if (percent != null && percent >= 0) return Math.min(percent / 100, 1)
  }
  return undefined
}

export function comments(list: Row[]): Resource[] {
  return list.map((row, i) => ({
    ...resource(row, `Comentario ${i + 1}`),
    responses: (Array.isArray(row.respuestas) ? (row.respuestas as Row[]) : []).map((r, j) => resource(r, `Respuesta ${j + 1}`)),
  }))
}

export function messageDetail(list: Row[], account: string): Resource {
  const row = list[0] ?? {}
  const item = resource(row, "Mensaje")
  const sender = row.remitente && typeof row.remitente === "object" ? (row.remitente as Row) : undefined
  let replyTo: Row | undefined
  if (sender && account && str(sender.idUsuario) === account) {
    const recipients = Array.isArray(row.destinatarios) ? (row.destinatarios as Row[]) : []
    replyTo = recipients.find((r) => str(r.idUsuario) !== account)
  } else replyTo = sender
  return {
    ...item,
    replyTo,
    responses: list.slice(1).map((r, i) => resource(r, `Respuesta ${i + 1}`)),
  }
}

export function recent(t: number, now = Date.now()): string {
  const elapsed = now - t
  if (elapsed >= 0 && elapsed < 7 * 86_400_000) {
    if (elapsed < 60_000) return "Hace un momento"
    const s = relative(t, now)
    return s.charAt(0).toUpperCase() + s.slice(1)
  }
  return formatDateTime(t)
}

export type ElementKind = { icon: string; label: string }

const videoFile = /\.(mp4|mov|m4v|webm)$/i

export function elementKind(item: Pick<Resource, "link" | "text" | "files">): ElementKind {
  const url = item.link ?? links(item.text)[0]?.href
  let host = ""
  try {
    host = url ? new URL(url).hostname.toLowerCase() : ""
  } catch {
    host = ""
  }
  const on = (d: string) => host === d || host.endsWith("." + d)
  const video =
    on("youtube.com") || on("youtu.be") || on("vimeo.com") || host === "video.uv.mx" || (url && videoFile.test(new URL(url).pathname)) ||
    item.files.some((f) => videoFile.test(f.name) || videoFile.test(f.url))
  if (video) return { icon: "video", label: "Video" }
  if (item.files.length) return { icon: "file", label: "Archivo" }
  if (url) return { icon: "link", label: "Enlace" }
  return { icon: "book", label: "Texto" }
}

export function joinTitle(url: string): string {
  const host = (() => {
    try {
      return new URL(url).hostname.toLowerCase()
    } catch {
      return ""
    }
  })()
  if (host.endsWith("teams.microsoft.com") || host.endsWith("teams.live.com")) return "Unirse en Teams"
  if (host === "zoom.us" || host.endsWith(".zoom.us")) return "Unirse en Zoom"
  if (host === "meet.google.com") return "Unirse en Meet"
  return "Unirse a la reunión"
}

export function isMeeting(url: string): boolean {
  return joinTitle(url) !== "Unirse a la reunión"
}

export function pendingIn(state: CampusState, course: Course, now = Date.now()): Activity[] {
  if (!course.current) return []
  const window = now - 14 * 86_400_000
  return activitiesIn(state, course).filter(
    (a) => !isDone(state, a) && !state.archived.includes(a.id) && (a.deadline == null || a.deadline >= window),
  )
}

export function activitiesIn(state: CampusState, course: Course): Activity[] {
  return state.activities
    .filter((a) => a.courseID === course.id)
    .sort((a, b) => (a.deadline ?? Infinity) - (b.deadline ?? Infinity) || a.title.localeCompare(b.title, "es"))
}

export function dueChip(activity: Activity, now = Date.now()): string {
  const date = activity.deadline
  if (date == null) return "Sin fecha"
  switch (dueGroup(activity, now)) {
    case "Vencidas":
      return "Venció " + relative(date, now)
    case "Hoy":
      return "Hoy, " + formatTime(date)
    case "Mañana":
      return "Mañana, " + formatTime(date)
    case "Próximos 7 días": {
      const day = new Intl.DateTimeFormat("es-MX", { weekday: "long" }).format(date)
      return day.charAt(0).toUpperCase() + day.slice(1) + ", " + formatTime(date)
    }
    default:
      return formatDate(date)
  }
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

export function errorText(error: unknown): string {
  if (error instanceof EminusError && error.kind === "forbidden") return "Eminus no permite consultar esta sección con tu cuenta."
  if (error instanceof Error && error.message) return error.message
  return "No se pudo cargar."
}
