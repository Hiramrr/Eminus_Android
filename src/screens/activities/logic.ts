import { dueGroup, dueGroups, identifier, plainTextToHTML, type Activity, type DueGroup } from "../../core/models"
import type { CampusState } from "../../core/store"
import { usesLegacyDeliveryAPI, type Delivery } from "../../core/api"
import { formatGrade, relative } from "../../core/format"
import { plainText } from "../../core/richtext"

export type Filter = "pending" | "ready" | "archived"

export const filters: { value: Filter; label: string }[] = [
  { value: "pending", label: "Pendientes" },
  { value: "ready", label: "Listas" },
  { value: "archived", label: "Archivadas" },
]

const day = 86_400_000
export const MAX_UPLOAD = 25_000_000

type Marks = Pick<CampusState, "courses" | "activities" | "ready" | "archived">

function isCurrent(state: Marks, courseID: string) {
  return state.courses.some((c) => c.id === courseID && c.current)
}

export function byDeadline(a: Activity, b: Activity) {
  if ((a.deadline == null) !== (b.deadline == null)) return a.deadline == null ? 1 : -1
  if (a.deadline !== b.deadline) return (a.deadline ?? 0) - (b.deadline ?? 0)
  return a.title.localeCompare(b.title, "es", { numeric: true })
}

// Same rules as CampusStore.agenda on iOS: pending hides what is ready, archived or two weeks overdue.
export function agenda(state: Marks, filter: Filter, now = Date.now()): Activity[] {
  const window = now - 14 * day
  return state.activities
    .filter((a) => {
      const archived = state.archived.includes(a.id)
      if (filter === "archived") return archived
      const ready = state.ready.includes(a.id)
      if (filter === "ready") return ready && !archived
      if (!isCurrent(state, a.courseID) || a.submitted || ready || archived) return false
      return a.deadline == null || a.deadline >= window
    })
    .sort(byDeadline)
}

// The Activities tab: everything in current courses (or one course), split by local marks.
export function listed(state: Marks, filter: Filter, courseID?: string): Activity[] {
  return state.activities
    .filter((a) => (courseID ? a.courseID === courseID : isCurrent(state, a.courseID)))
    .filter((a) => {
      const archived = state.archived.includes(a.id)
      if (filter === "archived") return archived
      const done = a.submitted || state.ready.includes(a.id)
      return !archived && (filter === "ready" ? done : !done)
    })
    .sort(byDeadline)
}

export interface Group {
  group: DueGroup
  items: Activity[]
}

export function grouped(list: Activity[], now = Date.now()): Group[] {
  const map = new Map<DueGroup, Activity[]>()
  for (const a of list) {
    const g = dueGroup(a, now)
    map.set(g, [...(map.get(g) ?? []), a])
  }
  return dueGroups.filter((g) => map.has(g)).map((group) => ({ group, items: map.get(group)! }))
}

const week: DueGroup[] = ["Hoy", "Mañana", "Próximos 7 días"]

export function summary(groups: Group[]) {
  const count = (list: Group[]) => list.reduce((n, g) => n + g.items.length, 0)
  const thisWeek = groups.filter((g) => week.includes(g.group))
  return {
    pending: count(groups),
    week: count(thisWeek),
    overdue: groups.find((g) => g.group === "Vencidas")?.items.length ?? 0,
    first: groups[0]?.group,
    firstThisWeek: thisWeek[0]?.group,
  }
}

export function nextDue(groups: Group[]): Activity | undefined {
  return groups.find((g) => g.group !== "Vencidas" && g.group !== "Sin fecha límite")?.items[0]
}

const time = new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
const weekday = new Intl.DateTimeFormat("es-MX", { weekday: "long" })
const short = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" })
const full = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
const compactDate = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function chip(activity: Activity, now = Date.now()): string {
  const date = activity.deadline
  if (date == null) return "Sin fecha"
  switch (dueGroup(activity, now)) {
    case "Vencidas":
      return `Venció ${relative(date, now)}`
    case "Hoy":
      return `Hoy, ${time.format(date)}`
    case "Mañana":
      return `Mañana, ${time.format(date)}`
    case "Próximos 7 días":
      return `${capital(weekday.format(date))}, ${time.format(date)}`
    default:
      return short.format(date).replace(".", "")
  }
}

export function fullDate(t: number) {
  return capital(full.format(t))
}

export function compact(t: number) {
  return compactDate.format(t).replace(".", "")
}

export function remaining(until: number, now = Date.now()): string {
  const seconds = (until - now) / 1000
  if (seconds <= 60) return "Menos de un minuto"
  const d = Math.floor(seconds / 86_400)
  const h = Math.floor((seconds % 86_400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const parts = d > 0 ? [`${d} d`, h > 0 ? `${h} h` : ""] : h > 0 ? [`${h} h`, m > 0 ? `${m} min` : ""] : [`${m} min`]
  const first = d > 0 ? d : h > 0 ? h : m
  return `${first === 1 ? "Falta" : "Faltan"} ${parts.filter(Boolean).join(" ")}`
}

export function relativeAgo(t: number, now: number) {
  if (now - t < 60_000) return "hace un momento"
  const rtf = new Intl.RelativeTimeFormat("es-MX", { numeric: "auto" })
  const minutes = Math.round((t - now) / 60_000)
  if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute")
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour")
  return rtf.format(Math.round(hours / 24), "day")
}

export function gradeText(grade: number, maximum?: number): string {
  if (!maximum || maximum <= 0 || maximum === 10) return formatGrade(grade)
  return `${formatGrade(grade)} / ${formatGrade(maximum)}`
}

export type Status = "notSubmitted" | "draft" | "submitted" | "graded" | "overdue"

export const statusTitle: Record<Status, string> = {
  notSubmitted: "Sin entregar",
  draft: "Borrador",
  submitted: "Entregada",
  graded: "Calificada",
  overdue: "Vencida",
}

export const statusTone: Record<Status, "neutral" | "accent" | "success" | "warning" | "danger"> = {
  notSubmitted: "accent",
  draft: "warning",
  submitted: "success",
  graded: "success",
  overdue: "danger",
}

export function status(activity: Activity, delivery?: Delivery, now = Date.now()): Status {
  if ((activity.grade ?? delivery?.grade) != null) return "graded"
  if (activity.submitted || delivery?.submitted === true) return "submitted"
  if (delivery && (delivery.id !== "0" || delivery.text.trim() || delivery.files.length)) return "draft"
  if (activity.deadline != null && activity.deadline < now) return "overdue"
  return "notSubmitted"
}

export function isOpen(activity: Activity, now = Date.now()) {
  const notOpened = activity.startsAt != null && activity.startsAt > now
  return !notOpened && (activity.deadline == null || activity.deadline > now)
}

export interface DeliveryWindow {
  title: string
  note?: string
  prominent: boolean
  visible: boolean
}

export function deliveryWindow(activity: Activity, s: Status, now = Date.now()): DeliveryWindow {
  const notOpened = activity.startsAt != null && activity.startsAt > now
  const closed = activity.deadline != null && activity.deadline < now
  if (activity.submitted || s === "submitted") {
    return { title: "Ver mi entrega", note: closed ? `El plazo terminó el ${compact(activity.deadline!)}` : undefined, prominent: !closed, visible: true }
  }
  if (notOpened) return { title: "Ver mi borrador", note: `Abre el ${fullDate(activity.startsAt!)}`, prominent: false, visible: s === "draft" }
  if (closed) return { title: "Ver mi borrador", note: `El plazo terminó el ${compact(activity.deadline!)}`, prominent: false, visible: s === "draft" }
  if (s === "draft") return { title: "Continuar borrador", note: "Falta enviar la entrega", prominent: true, visible: true }
  return { title: "Preparar entrega", prominent: true, visible: true }
}

export interface Upload {
  key: string
  name: string
  type: string
  data: Blob
}

export type DeliveryTarget = Pick<Delivery, "id" | "teamID" | "isTeamActivity">

export interface DeliveryAPI {
  createDelivery(activity: Pick<Activity, "courseID" | "remoteID">): Promise<string>
  saveDelivery(
    activity: Pick<Activity, "courseID" | "remoteID">,
    delivery: DeliveryTarget,
    text: string,
    draft: boolean,
    hasAttachments: boolean,
  ): Promise<string>
  upload(
    activity: Pick<Activity, "courseID" | "remoteID">,
    delivery: DeliveryTarget,
    file: { name: string; type: string; data: Blob },
  ): Promise<void>
}

export interface SendResult {
  id: string
  submitted: boolean
  uploadedNames: string[]
  failed: { key: string; name: string; error: string }[]
}

export interface SendEvents {
  step?: (step: string) => void
  saved?: (id: string) => void
  uploaded?: (key: string, name: string) => void
}

// docs/api.md «Entregar una tarea»:
// - Individual (main API): create draft if no id -> upload each file -> save/submit with visible 3/1 and tieneAdjuntos.
// - Team (new API): with new files, save a draft for the id -> upload each file -> submit with the same id.
// A failed upload leaves the delivery as a draft and keeps failed files pending for retry.
export async function sendDelivery(
  api: DeliveryAPI,
  activity: Pick<Activity, "courseID" | "remoteID">,
  delivery: DeliveryTarget,
  text: string,
  files: Upload[],
  draft: boolean,
  on: SendEvents = {},
  existingAttachmentsCount = 0,
): Promise<SendResult> {
  const legacy = usesLegacyDeliveryAPI(delivery)
  const uploadedNames: string[] = []
  const failed: SendResult["failed"] = []

  if (legacy) {
    let id = delivery.id
    if (!identifier(id)) {
      on.step?.("Guardando borrador…")
      id = await api.createDelivery(activity)
      on.saved?.(id)
    }
    const current: DeliveryTarget = { id, teamID: delivery.teamID, isTeamActivity: delivery.isTeamActivity }
    for (const [index, file] of files.entries()) {
      on.step?.(files.length === 1 ? "Subiendo archivo…" : `Subiendo archivo ${index + 1} de ${files.length}…`)
      try {
        await api.upload(activity, current, file)
        uploadedNames.push(file.name)
        on.uploaded?.(file.key, file.name)
      } catch (error) {
        failed.push({ key: file.key, name: file.name, error: error instanceof Error ? error.message : "No se pudo subir." })
      }
    }
    if (failed.length) return { id, submitted: false, uploadedNames, failed }
    const hasAttachments = existingAttachmentsCount + uploadedNames.length > 0
    on.step?.(draft ? "Guardando borrador…" : "Confirmando entrega…")
    const final = await api.saveDelivery(activity, current, text, draft, hasAttachments)
    on.saved?.(final)
    return { id: final, submitted: !draft, uploadedNames, failed }
  }

  const hasAttachments = existingAttachmentsCount + files.length > 0
  if (!files.length) {
    on.step?.(draft ? "Guardando borrador…" : "Confirmando entrega…")
    const id = await api.saveDelivery(activity, delivery, text, draft, hasAttachments)
    on.saved?.(id)
    return { id, submitted: !draft, uploadedNames, failed }
  }
  on.step?.("Guardando borrador…")
  const id = await api.saveDelivery(activity, delivery, text, true, hasAttachments)
  on.saved?.(id)
  const current: DeliveryTarget = { id, teamID: delivery.teamID, isTeamActivity: delivery.isTeamActivity }
  for (const [index, file] of files.entries()) {
    on.step?.(files.length === 1 ? "Subiendo archivo…" : `Subiendo archivo ${index + 1} de ${files.length}…`)
    try {
      await api.upload(activity, current, file)
      uploadedNames.push(file.name)
      on.uploaded?.(file.key, file.name)
    } catch (error) {
      failed.push({ key: file.key, name: file.name, error: error instanceof Error ? error.message : "No se pudo subir." })
    }
  }
  if (draft || failed.length) return { id, submitted: false, uploadedNames, failed }
  on.step?.("Confirmando entrega…")
  const final = await api.saveDelivery(activity, current, text, false, existingAttachmentsCount + uploadedNames.length > 0)
  on.saved?.(final)
  return { id: final, submitted: true, uploadedNames, failed }
}

export interface PendingDeliveryCheck {
  id: string
  text: string
  filesCount: number
  uploadedNames: string[]
}

export function uploadName(name: string): string {
  return name.replace(/["\r\n]/g, "_").toLowerCase()
}

function normalizedText(text: string): string {
  return text.trim().split(/\s+/).filter(Boolean).join(" ")
}

export function deliveryMatches(verified: Delivery, expected: PendingDeliveryCheck): boolean {
  if (expected.id !== "0" && verified.id !== expected.id) return false
  const remoteText = plainText(verified.text)
  const expectedText = plainText(plainTextToHTML(expected.text))
  if (normalizedText(remoteText) !== normalizedText(expectedText)) return false
  if (verified.files.length < expected.filesCount) return false
  const remoteNames = new Map<string, number>()
  for (const file of verified.files) {
    const key = uploadName(file.name)
    remoteNames.set(key, (remoteNames.get(key) ?? 0) + 1)
  }
  const needed = new Map<string, number>()
  for (const name of expected.uploadedNames) {
    const key = uploadName(name)
    needed.set(key, (needed.get(key) ?? 0) + 1)
  }
  for (const [name, count] of needed) {
    if ((remoteNames.get(name) ?? 0) < count) return false
  }
  return true
}

export function slug(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
}
