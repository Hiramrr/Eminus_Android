import { useSyncExternalStore } from "react"
import { App as CapApp } from "@capacitor/app"
import { LocalNotifications, type ActionPerformed, type LocalNotificationSchema } from "@capacitor/local-notifications"
import { BackgroundFetch } from "@transistorsoft/capacitor-background-fetch"
import type { Tab } from "../app/nav"
import { EminusAPI, fullName } from "./api"
import { formatGrade } from "./format"
import { isNative } from "./http"
import { courseTitle, displayName, identifier, num, str, type Activity, type Course, type Row } from "./models"
import { plainText } from "./richtext"
import { session } from "./session"
import { prefs } from "./storage"
import { campus, isDone, type CampusState } from "./store"

export type CheckIntervalMinutes = 15 | 30 | 60 | 120

export interface NotificationSettings {
  reminders: boolean
  dayBefore: boolean
  hourBefore: boolean
  tenMinutesBefore: boolean
  updates: boolean
  intervalMinutes: CheckIntervalMinutes
}

export const defaultNotificationSettings: NotificationSettings = {
  reminders: true,
  dayBefore: true,
  hourBefore: true,
  tenMinutesBefore: true,
  updates: true,
  intervalMinutes: 30,
}

export interface NotificationTarget {
  tab: Tab
  screen: string
  params?: Record<string, string | undefined>
}

export interface NotificationBaseline {
  account: string
  activityIds: string[]
  grades: Record<string, number>
  messageIds: string[]
}

export interface UpdateEvent {
  id: number
  kind: "newActivity" | "newGrade" | "newMessage"
  title: string
  body: string
  target: NotificationTarget
}

export interface ReminderNotification {
  id: number
  title: string
  body: string
  at: number
  target: NotificationTarget
}

export type NotificationPermission = "granted" | "denied" | "prompt" | "unsupported"

/** Android 12+ "Alarms & reminders" access. Without it reminders are inexact and Android may delay them. */
export type ExactAlarmAccess = "granted" | "denied" | "unsupported"

export interface NotificationState {
  permission: NotificationPermission
  exactAlarms: ExactAlarmAccess
  settings: NotificationSettings
  scheduledCount: number
  checking: boolean
  lastCheckedAt?: number
  lastSummary?: string
  error?: string
  pendingTarget?: NotificationTarget
}

export const CHANNEL_UPDATES = "eminus_updates"
export const CHANNEL_REMINDERS = "eminus_reminders"

const SETTINGS_KEY = "eminus.notifications.settings"
const REMINDER_IDS_KEY = "eminus.notifications.reminderIds"
const MAX_REMINDERS = 50
const MAX_UPDATE_BURST = 8
const CONCURRENCY = 6

const baselineKey = (account: string) => `eminus.notifications.baseline.${account}`

// Stable positive 31-bit integer ID for Android NotificationManager.
export function stableNotificationId(key: string): number {
  let hash = 2166136261
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash & 0x7fffffff) || 1
}

function messageInfo(row: Row): { id: string; courseID: string; unread: boolean; subject: string; author: string } | undefined {
  const id = identifier(row.idMensaje ?? row.id)
  if (!id) return undefined
  const readValue = num(row.leido)
  const unread = readValue != null ? readValue === 0 : row.leido === false
  const courseID = identifier(row.idCurso) ?? "0"
  const subject = plainText(str(row.asunto, "Mensaje nuevo")).trim() || "Mensaje nuevo"
  const rawSender = row.remitente
  const sender =
    rawSender && typeof rawSender === "object"
      ? displayName(fullName(rawSender as Row))
      : displayName(str(row.nombreRemitente ?? row.remitente ?? fullName(row)))
  return { id, courseID, unread, subject, author: sender }
}

export function buildBaseline(account: string, activities: Activity[], messages: Row[]): NotificationBaseline {
  const grades: Record<string, number> = {}
  for (const a of activities) {
    if (a.grade != null) grades[a.id] = a.grade
  }
  const messageIds = new Set<string>()
  for (const row of messages) {
    const info = messageInfo(row)
    if (info) messageIds.add(info.id)
  }
  return {
    account,
    activityIds: [...new Set(activities.map((a) => a.id))],
    grades,
    messageIds: [...messageIds],
  }
}

export function diffUpdates(
  previous: NotificationBaseline | undefined,
  current: { account: string; courses: Course[]; activities: Activity[]; messages?: Row[] },
): { baseline: NotificationBaseline; events: UpdateEvent[] } {
  const messages = current.messages ?? []
  const nextBaseline = buildBaseline(current.account, current.activities, messages)

  // If messages could not be fetched on this run, keep previously known message IDs so we don't re-alert later.
  if (current.messages === undefined && previous) {
    nextBaseline.messageIds = previous.messageIds
  }

  // First sync establishes a silent baseline without spamming existing items.
  if (!previous || previous.account !== current.account) {
    return { baseline: nextBaseline, events: [] }
  }

  const courseById = new Map(current.courses.map((c) => [c.id, c]))
  const prevActivities = new Set(previous.activityIds)
  const prevMessages = new Set(previous.messageIds)
  const events: UpdateEvent[] = []

  for (const activity of current.activities) {
    const course = courseById.get(activity.courseID)
    if (course && !course.current) continue
    const label = course ? courseTitle(course) : ""

    if (!prevActivities.has(activity.id) && !activity.submitted) {
      events.push({
        id: stableNotificationId(`new-activity:${activity.id}`),
        kind: "newActivity",
        title: "Nueva actividad",
        body: label ? `${activity.title} · ${label}` : activity.title,
        target: { tab: "activities", screen: "activity", params: { id: activity.id } },
      })
    } else if (activity.grade != null && previous.grades[activity.id] !== activity.grade) {
      const scoreText = activity.maximumGrade
        ? `${formatGrade(activity.grade)} / ${formatGrade(activity.maximumGrade)}`
        : formatGrade(activity.grade)
      events.push({
        id: stableNotificationId(`new-grade:${activity.id}:${activity.grade}`),
        kind: "newGrade",
        title: "Nueva calificación",
        body: label ? `${activity.title}: ${scoreText} · ${label}` : `${activity.title}: ${scoreText}`,
        target: { tab: "activities", screen: "activity", params: { id: activity.id } },
      })
    }
  }

  if (current.messages !== undefined) {
    for (const row of messages) {
      const info = messageInfo(row)
      if (!info || !info.unread || prevMessages.has(info.id)) continue
      events.push({
        id: stableNotificationId(`new-message:${info.id}`),
        kind: "newMessage",
        title: "Nuevo mensaje",
        body: info.author ? `${info.subject} · ${info.author}` : info.subject,
        target: { tab: "courses", screen: "courseMessage", params: { courseID: info.courseID, messageID: info.id } },
      })
    }
  }

  return { baseline: nextBaseline, events: events.slice(0, MAX_UPDATE_BURST) }
}

const LEAD_TIMES: { key: "dayBefore" | "hourBefore" | "tenMinutesBefore"; ms: number; label: string }[] = [
  { key: "dayBefore", ms: 24 * 60 * 60_000, label: "Vence en 24 horas" },
  { key: "hourBefore", ms: 60 * 60_000, label: "Vence en 1 hora" },
  { key: "tenMinutesBefore", ms: 10 * 60_000, label: "Vence en 10 minutos" },
]

export function buildReminders(
  activities: Activity[],
  courses: Course[],
  ready: string[],
  archived: string[],
  settings: NotificationSettings,
  now = Date.now(),
): ReminderNotification[] {
  if (!settings.reminders) return []
  const currentCourseIds = new Set(courses.filter((c) => c.current).map((c) => c.id))
  const courseById = new Map(courses.map((c) => [c.id, c]))
  const readySet = new Set(ready)
  const archivedSet = new Set(archived)
  const items: ReminderNotification[] = []

  for (const activity of activities) {
    if (activity.submitted || readySet.has(activity.id) || archivedSet.has(activity.id)) continue
    if (!currentCourseIds.has(activity.courseID)) continue
    if (activity.deadline == null || activity.deadline <= now) continue
    const course = courseById.get(activity.courseID)
    const label = course ? courseTitle(course) : ""

    for (const lead of LEAD_TIMES) {
      if (!settings[lead.key]) continue
      const at = activity.deadline - lead.ms
      if (at <= now + 30_000) continue
      items.push({
        id: stableNotificationId(`reminder:${activity.id}:${lead.key}:${activity.deadline}`),
        title: lead.label,
        body: label ? `${activity.title} · ${label}` : activity.title,
        at,
        target: { tab: "activities", screen: "activity", params: { id: activity.id } },
      })
    }
  }

  return items.sort((a, b) => a.at - b.at).slice(0, MAX_REMINDERS)
}

export function extractTarget(extra: unknown): NotificationTarget | undefined {
  if (!extra || typeof extra !== "object") return undefined
  const raw = (extra as { target?: unknown }).target ?? extra
  if (!raw || typeof raw !== "object") return undefined
  const o = raw as Record<string, unknown>
  const tab = o.tab
  const screen = o.screen
  if (
    (tab !== "today" && tab !== "activities" && tab !== "courses" && tab !== "grades" && tab !== "miuv") ||
    typeof screen !== "string" ||
    !screen
  ) {
    return undefined
  }
  const params: Record<string, string | undefined> = {}
  if (o.params && typeof o.params === "object") {
    for (const [k, v] of Object.entries(o.params as Record<string, unknown>)) {
      if (typeof v === "string") params[k] = v
    }
  }
  return { tab, screen, params }
}

async function pool<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const idx = next++
        try {
          results[idx] = { status: "fulfilled", value: await run(items[idx]) }
        } catch (reason) {
          results[idx] = { status: "rejected", reason }
        }
      }
    }),
  )
  return results
}

function mapPermission(display: string | undefined): NotificationPermission {
  if (display === "granted") return "granted"
  if (display === "denied") return "denied"
  return "prompt"
}

export class NotificationCenter {
  state: NotificationState = {
    permission: isNative ? "prompt" : "unsupported",
    exactAlarms: isNative ? "denied" : "unsupported",
    settings: { ...defaultNotificationSettings },
    scheduledCount: 0,
    checking: false,
  }

  private listeners = new Set<() => void>()
  private initialized = false
  private foregroundTimer?: ReturnType<typeof setInterval>
  private bgConfigured = false
  private lastAccount = ""
  private wasSignedIn = false

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  get = (): NotificationState => this.state

  private set(patch: Partial<NotificationState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((l) => l())
  }

  async init(): Promise<void> {
    if (this.initialized) return
    this.initialized = true

    const saved = await prefs.get<Partial<NotificationSettings>>(SETTINGS_KEY)
    if (saved) {
      this.set({ settings: { ...defaultNotificationSettings, ...saved } })
    }

    if (isNative) {
      await this.setupChannels()
      await this.refreshPermission()
      await LocalNotifications.addListener("localNotificationActionPerformed", (action: ActionPerformed) => {
        const target = extractTarget(action.notification.extra)
        if (target) this.dispatchTarget(target)
      })
      await CapApp.addListener("appStateChange", ({ isActive }) => {
        if (!isActive) return
        void this.refreshPermission()
        const cs = campus.get()
        if (cs.status !== "signedIn" || cs.demo || !this.state.settings.updates) return
        const intervalMs = this.state.settings.intervalMinutes * 60_000
        if (!this.state.lastCheckedAt || Date.now() - this.state.lastCheckedAt >= intervalMs) {
          void this.checkForUpdates()
        }
      })
    }

    campus.subscribe(() => void this.onCampusChange(campus.get()))
    void this.onCampusChange(campus.get())
  }

  dispatchTarget(target: NotificationTarget) {
    this.set({ pendingTarget: target })
  }

  consumeTarget(): NotificationTarget | undefined {
    const target = this.state.pendingTarget
    if (target) this.set({ pendingTarget: undefined })
    return target
  }

  private async setupChannels() {
    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_UPDATES,
        name: "Novedades de Eminus",
        description: "Avisos cuando hay actividades nuevas, calificaciones o mensajes sin leer.",
        importance: 4,
        visibility: 1,
        vibration: true,
      })
      await LocalNotifications.createChannel({
        id: CHANNEL_REMINDERS,
        name: "Recordatorios de entrega",
        description: "Avisos antes de que venza una actividad pendiente.",
        importance: 4,
        visibility: 1,
        vibration: true,
      })
    } catch {
      /* Channel creation is Android-only / best effort */
    }
  }

  async refreshPermission(): Promise<NotificationPermission> {
    if (!isNative) {
      this.set({ permission: "unsupported" })
      return "unsupported"
    }
    await this.refreshExactAlarms()
    try {
      const res = await LocalNotifications.checkPermissions()
      const permission = mapPermission(res.display)
      this.set({ permission })
      return permission
    } catch {
      return this.state.permission
    }
  }

  async refreshExactAlarms(): Promise<ExactAlarmAccess> {
    if (!isNative) return "unsupported"
    try {
      const res = await LocalNotifications.checkExactNotificationSetting()
      const exactAlarms: ExactAlarmAccess = res.exact_alarm === "granted" ? "granted" : "denied"
      this.set({ exactAlarms })
      return exactAlarms
    } catch {
      return this.state.exactAlarms
    }
  }

  /** Opens Android's "Alarms & reminders" screen. Only from a button the person presses. */
  async requestExactAlarms(): Promise<ExactAlarmAccess> {
    if (!isNative) return "unsupported"
    try {
      const res = await LocalNotifications.changeExactNotificationSetting()
      this.set({ exactAlarms: res.exact_alarm === "granted" ? "granted" : "denied" })
    } catch {
      await this.refreshExactAlarms()
    }
    await this.syncReminders()
    return this.state.exactAlarms
  }

  async requestPermission(): Promise<NotificationPermission> {
    if (!isNative) return "unsupported"
    try {
      const res = await LocalNotifications.requestPermissions()
      const permission = mapPermission(res.display)
      this.set({ permission })
      if (permission === "granted") {
        await this.setupChannels()
        await this.syncReminders()
        await this.configurePeriodicChecks()
      }
      return permission
    } catch {
      return this.state.permission
    }
  }

  async updateSettings(patch: Partial<NotificationSettings>): Promise<void> {
    const next: NotificationSettings = { ...this.state.settings, ...patch }
    this.set({ settings: next })
    await prefs.set(SETTINGS_KEY, next)
    await this.syncReminders()
    await this.configurePeriodicChecks()
  }

  private async onCampusChange(cs: CampusState) {
    if (cs.status === "starting") return
    if (cs.status === "signedOut") {
      if (this.wasSignedIn) {
        this.wasSignedIn = false
        await this.resetForSignOut()
      }
      return
    }
    if (cs.demo) {
      this.stopForegroundTimer()
      return
    }

    this.wasSignedIn = true
    this.lastAccount = cs.account || cs.username

    if (cs.loaded) {
      await this.syncReminders()
      await this.configurePeriodicChecks()
      // Ensure baseline exists silently once real data is loaded.
      const existing = await prefs.get<NotificationBaseline>(baselineKey(this.lastAccount))
      if (!existing && campus.api) {
        const messages = await campus.api.messages("0").catch(() => [] as Row[])
        const baseline = buildBaseline(this.lastAccount, cs.activities, messages)
        await prefs.set(baselineKey(this.lastAccount), baseline)
      }
    }
  }

  async syncReminders(): Promise<void> {
    const cs = campus.get()
    if (!isNative || cs.demo || cs.status !== "signedIn") {
      this.set({ scheduledCount: 0 })
      return
    }

    const previousIds = (await prefs.get<number[]>(REMINDER_IDS_KEY)) ?? []
    if (previousIds.length > 0) {
      try {
        await LocalNotifications.cancel({ notifications: previousIds.map((id) => ({ id })) })
      } catch {
        /* ignore cancel failures */
      }
    }

    if (this.state.permission !== "granted" || !this.state.settings.reminders) {
      await prefs.remove(REMINDER_IDS_KEY)
      this.set({ scheduledCount: 0 })
      return
    }

    const reminders = buildReminders(cs.activities, cs.courses, cs.ready, cs.archived, this.state.settings)
    // Exact only when Android already allows it. Asking for an exact alarm without that access makes
    // the plugin open "Alarms & reminders" on every schedule(), right when the app opens.
    const exact = (await this.refreshExactAlarms()) === "granted"
    if (reminders.length === 0) {
      await prefs.remove(REMINDER_IDS_KEY)
      this.set({ scheduledCount: 0 })
      return
    }

    const notifications: LocalNotificationSchema[] = reminders.map((item) => ({
      id: item.id,
      title: item.title,
      body: item.body,
      channelId: CHANNEL_REMINDERS,
      schedule: { at: new Date(item.at), allowWhileIdle: true },
      extra: { target: item.target },
      autoCancel: true,
      isExactNotification: exact,
    }))

    try {
      await LocalNotifications.schedule({ notifications })
      await prefs.set(REMINDER_IDS_KEY, reminders.map((r) => r.id))
      this.set({ scheduledCount: reminders.length })
    } catch {
      this.set({ scheduledCount: 0 })
    }
  }

  private stopForegroundTimer() {
    if (this.foregroundTimer) {
      clearInterval(this.foregroundTimer)
      this.foregroundTimer = undefined
    }
  }

  async configurePeriodicChecks(): Promise<void> {
    this.stopForegroundTimer()
    const cs = campus.get()
    const enabled = cs.status === "signedIn" && !cs.demo && this.state.settings.updates

    if (!enabled) {
      if (isNative && this.bgConfigured) {
        this.bgConfigured = false
        await BackgroundFetch.stop().catch(() => {})
      }
      return
    }

    const intervalMs = this.state.settings.intervalMinutes * 60_000
    this.foregroundTimer = setInterval(() => {
      void this.checkForUpdates()
    }, intervalMs)

    if (!isNative || this.state.permission !== "granted") return

    try {
      await BackgroundFetch.configure(
        {
          minimumFetchInterval: this.state.settings.intervalMinutes,
          stopOnTerminate: false,
          startOnBoot: true,
          requiredNetworkType: BackgroundFetch.NETWORK_TYPE_ANY,
        },
        async (taskId) => {
          try {
            await this.checkForUpdates()
          } finally {
            BackgroundFetch.finish(taskId)
          }
        },
        (taskId) => {
          BackgroundFetch.finish(taskId)
        },
      )
      this.bgConfigured = true
    } catch {
      /* BackgroundFetch unavailable in non-native or restricted mode */
    }
  }

  async checkForUpdates(): Promise<UpdateEvent[]> {
    const cs = campus.get()
    if (cs.demo || this.state.checking) return []

    this.set({ checking: true, error: undefined })
    try {
      let api = campus.api
      let account = cs.account || cs.username

      if (!api) {
        const restored = await session.restore()
        if (!restored || !session.token) return []
        api = new EminusAPI(session.token)
        api.onUnauthorized = () => session.renew()
        account = session.account
      }
      if (!account) return []

      const courses = await api.courses()
      const currentCourses = courses.filter((c) => c.current)
      const [activityResults, messageResult] = await Promise.all([
        pool(currentCourses, CONCURRENCY, (c) => api.activities(c.id)),
        api.messages("0").then(
          (rows) => ({ ok: true as const, rows }),
          () => ({ ok: false as const, rows: undefined }),
        ),
      ])

      const freshMap = new Map<string, Activity[]>()
      activityResults.forEach((res, i) => {
        if (res.status === "fulfilled") freshMap.set(currentCourses[i].id, res.value)
      })

      if (freshMap.size === 0 && currentCourses.length > 0 && !messageResult.ok) {
        this.set({ error: "No se pudo consultar Eminus en esta revisión." })
        return []
      }

      // Preserve activities of any course whose fetch failed so we don't drop them from baseline.
      const existingActivities = campus.get().activities
      const mergedActivities = [
        ...existingActivities.filter((a) => !freshMap.has(a.courseID) && courses.some((c) => c.id === a.courseID)),
        ...[...freshMap.values()].flat(),
      ]

      // Keep CampusStore in sync so tapping a notification opens the fresh activity immediately.
      if (campus.get().status === "signedIn" && !campus.get().demo) {
        for (const [courseID, list] of freshMap.entries()) {
          campus.replaceActivities(courseID, list)
        }
      }

      const previous = await prefs.get<NotificationBaseline>(baselineKey(account))
      const { baseline, events } = diffUpdates(previous, {
        account,
        courses,
        activities: mergedActivities,
        messages: messageResult.ok ? messageResult.rows : undefined,
      })

      await prefs.set(baselineKey(account), baseline)

      if (events.length > 0 && this.state.settings.updates && isNative && this.state.permission === "granted") {
        const batch: LocalNotificationSchema[] = events.map((ev) => ({
          id: ev.id,
          title: ev.title,
          body: ev.body,
          channelId: CHANNEL_UPDATES,
          extra: { target: ev.target },
          autoCancel: true,
          isExactNotification: false,
        }))
        await LocalNotifications.schedule({ notifications: batch })
      }

      await this.syncReminders()

      const summary =
        events.length === 0
          ? "Sin novedades"
          : events.length === 1
            ? "1 novedad encontrada"
            : `${events.length} novedades encontradas`
      this.set({ lastCheckedAt: Date.now(), lastSummary: summary, error: undefined })
      return events
    } catch (err) {
      this.set({
        error: err instanceof Error ? err.message : "No se pudo comprobar si hay novedades.",
      })
      return []
    } finally {
      this.set({ checking: false })
    }
  }

  private async resetForSignOut() {
    this.stopForegroundTimer()
    const account = this.lastAccount
    this.lastAccount = ""
    if (isNative) {
      if (this.bgConfigured) {
        this.bgConfigured = false
        await BackgroundFetch.stop().catch(() => {})
      }
      await LocalNotifications.cancelAll().catch(() => {})
      await LocalNotifications.removeAllDeliveredNotifications().catch(() => {})
    }
    await Promise.all([
      prefs.remove(REMINDER_IDS_KEY),
      account ? prefs.remove(baselineKey(account)) : Promise.resolve(),
    ])
    this.set({ scheduledCount: 0, lastCheckedAt: undefined, lastSummary: undefined, pendingTarget: undefined, error: undefined })
  }
}

export const notifications = new NotificationCenter()

export function useNotifications(): NotificationState {
  return useSyncExternalStore(notifications.subscribe, notifications.get)
}

export function isActivityPending(state: CampusState, activity: Activity): boolean {
  return !isDone(state, activity) && !state.archived.includes(activity.id)
}
