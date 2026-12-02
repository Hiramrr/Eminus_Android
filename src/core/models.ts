export interface CourseAppearance {
  icon?: string
  color?: string
}

export interface Course {
  id: string
  title: string
  teacher: string
  current: boolean
  endsAt?: number
  favorite: boolean
  color?: string
  imageURL?: string
  appearance?: CourseAppearance
}

export interface Activity {
  id: string
  courseID: string
  remoteID: string
  title: string
  deadline?: number
  submitted: boolean
  grade?: number
  maximumGrade?: number
  startsAt?: number
  submittedAt?: number
  reviewedAt?: number
}

export interface CampusFile {
  id: string
  name: string
  size?: number
  url: string
}

export interface ActivityContent {
  description: string
  attachments: CampusFile[]
  teamID: string
  rubricID: string
  isTeamActivity: boolean
}

export interface Profile {
  firstName: string
  lastNames: string
  email: string
  photoURL?: string
}

export type Row = Record<string, unknown>

export function str(raw: unknown, fallback = ""): string {
  let value = ""
  if (typeof raw === "string") value = raw.trim()
  else if (typeof raw === "number" && Number.isFinite(raw)) value = String(raw)
  else if (typeof raw === "boolean") value = String(raw)
  return value === "" ? fallback : value
}

export function num(raw: unknown): number | undefined {
  const value = Number(str(raw).replace(",", "."))
  return str(raw) !== "" && Number.isFinite(value) ? value : undefined
}

export function identifier(raw: unknown): string | undefined {
  const value = str(raw)
  return /^\d{1,19}$/.test(value) && /[1-9]/.test(value) ? value : undefined
}

export function epoch(raw: unknown): number | undefined {
  const seconds = num(raw)
  return seconds && seconds > 0 && seconds < 253_402_300_800 ? seconds * 1000 : undefined
}

export function flag(raw: unknown): boolean {
  const text = str(raw).toLowerCase()
  return text === "true" || text === "1"
}

export function rows(json: unknown): Row[] {
  if (Array.isArray(json)) return json.filter((r): r is Row => !!r && typeof r === "object")
  if (json && typeof json === "object") {
    const o = json as Row
    if (Array.isArray(o.contenido)) return rows(o.contenido)
    if (Array.isArray(o.data)) return rows(o.data)
  }
  throw new Error("Eminus devolvió una respuesta que no se pudo leer.")
}

export const IMAGE_BASE = "https://eminus.uv.mx/eminusapi"

export function mediaURL(raw: unknown): string | undefined {
  let path = str(raw).replace(/\\/g, "/")
  if (!path || path.includes("..") || !/^[A-Za-z0-9/_.-]+$/.test(path)) return undefined
  if (!path.startsWith("/")) path = "/" + path
  if (/usuario_generico\.svg$/i.test(path)) return undefined
  return IMAGE_BASE + path
}

export function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

const minor = new Set(["de", "del", "la", "las", "el", "los", "y", "e", "o", "u", "en", "a", "al", "para", "por", "con"])
const roman = new Set(["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"])

export function titleCase(text: string): string {
  const letters = text.replace(/[^\p{L}]/gu, "")
  if (!letters || letters !== letters.toUpperCase()) return text
  return text
    .toLowerCase()
    .split(" ")
    .map((word, i) => {
      if (roman.has(word)) return word.toUpperCase()
      if (i > 0 && minor.has(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(" ")
}

export function courseTitle(course: Pick<Course, "title">): string {
  const clean = course.title.replace(/\s*\(\d{3,}\).*$/, "").replace(/^[\s\-_]+|[\s\-_]+$/g, "")
  return titleCase(clean || course.title)
}

export function courseColor(course: Course): string {
  return course.appearance?.color ?? course.color ?? "#1697A6"
}

const iconRules: [string[], string][] = [
  [["red", "comunicacion", "telecom"], "network"],
  [["base de datos", "bases de datos", "sql", "datos"], "database"],
  [["programa", "software", "algoritm", "desarrollo", "web", "codigo", "computacion"], "code"],
  [["calculo", "algebra", "matemat", "ecuacion", "discreta"], "function"],
  [["estadistic", "probabilidad"], "chart"],
  [["fisica", "electr", "circuito"], "bolt"],
  [["quimic", "biolog", "laboratorio"], "flask"],
  [["ingles", "frances", "idioma", "lengua", "lectura", "redaccion"], "language"],
  [["internet de las cosas", "iot", "sensor", "embebid", "robot"], "cpu"],
  [["seguridad", "cripto"], "shield"],
  [["arte", "diseno", "dibujo"], "brush"],
  [["salud", "medic", "enfermer"], "health"],
  [["econom", "finanz", "contab", "administra"], "trend"],
  [["investigacion", "tesis", "recepcional", "seminario", "proyecto"], "research"],
  [["etica", "filosof", "derecho", "sociedad", "historia"], "columns"],
]

export function courseIcon(course: Course): string {
  if (course.appearance?.icon) return course.appearance.icon
  const text = fold(course.title)
  return iconRules.find(([words]) => words.some((w) => text.includes(w)))?.[1] ?? "book"
}

// Eminus stores names as «PATERNO MATERNO NOMBRES».
export function firstName(full: string): string {
  const words = titleCase(full).split(" ").filter(Boolean)
  return words.length >= 3 ? words[2] : (words[0] ?? "")
}

export function displayName(full: string): string {
  const words = titleCase(full).split(" ").filter(Boolean)
  return words.length >= 3 ? [...words.slice(2), ...words.slice(0, 2)].join(" ") : words.join(" ")
}

export function score(activity: Activity): number | undefined {
  if (activity.grade == null) return undefined
  const max = activity.maximumGrade && activity.maximumGrade > 0 ? activity.maximumGrade : 10
  return Math.min(Math.max(activity.grade / max, 0), 1)
}

export type DueGroup = "Vencidas" | "Hoy" | "Mañana" | "Próximos 7 días" | "Más adelante" | "Sin fecha límite"
export const dueGroups: DueGroup[] = ["Vencidas", "Hoy", "Mañana", "Próximos 7 días", "Más adelante", "Sin fecha límite"]

function startOfDay(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function dueGroup(activity: Activity, now = Date.now()): DueGroup {
  const date = activity.deadline
  if (date == null) return "Sin fecha límite"
  if (date < now) return "Vencidas"
  const today = startOfDay(now)
  const day = 86_400_000
  if (startOfDay(date) === today) return "Hoy"
  if (startOfDay(date) === startOfDay(today + day + 3_600_000)) return "Mañana"
  if (date < today + 7 * day) return "Próximos 7 días"
  return "Más adelante"
}

export function plainTextToHTML(text: string): string {
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br>")
  return `<p>${escaped}</p>`
}
