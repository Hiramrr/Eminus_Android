import { useSyncExternalStore } from "react"
import { toast } from "@ui-sdk/react/toast"
import { EminusAPI, EminusError } from "./api"
import { session } from "./session"
import { prefs } from "./storage"
import type { Activity, Course, CourseAppearance, Profile } from "./models"
import { sampleActivities, sampleCourses, sampleProfile } from "./sample"

export interface CampusState {
  status: "starting" | "signedOut" | "signedIn"
  demo: boolean
  account: string
  username: string
  profile?: Profile
  courses: Course[]
  activities: Activity[]
  ready: string[]
  archived: string[]
  favorites: string[]
  appearances: Record<string, CourseAppearance>
  loading: boolean
  loaded: boolean
  error?: string
  failedCourses: string[]
  lastUpdated?: number
}

interface Cache {
  courses: Course[]
  activities: Activity[]
  profile?: Profile
  lastUpdated?: number
}

interface Local {
  ready: string[]
  archived: string[]
  favorites: string[]
  appearances: Record<string, CourseAppearance>
}

const initial: CampusState = {
  status: "starting",
  demo: false,
  account: "",
  username: "",
  courses: [],
  activities: [],
  ready: [],
  archived: [],
  favorites: [],
  appearances: {},
  loading: false,
  loaded: false,
  failedCourses: [],
}

const CONCURRENCY = 6

async function pool<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++
        try {
          results[index] = { status: "fulfilled", value: await run(items[index]) }
        } catch (reason) {
          results[index] = { status: "rejected", reason }
        }
      }
    }),
  )
  return results
}

class CampusStore {
  state: CampusState = initial
  api?: EminusAPI
  private listeners = new Set<() => void>()

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  get = () => this.state

  private set(patch: Partial<CampusState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((l) => l())
  }

  private cacheKey(kind: "cache" | "local") {
    return `campus.${kind}.${this.state.account || "demo"}`
  }

  async start(demo = false) {
    if (demo) return this.startDemo()
    const restored = await session.restore()
    if (!restored) return this.set({ ...initial, status: "signedOut" })
    await this.connect()
  }

  startDemo() {
    this.api = undefined
    this.set({
      ...initial,
      status: "signedIn",
      demo: true,
      account: "ejemplo",
      username: "zs21000000",
      profile: sampleProfile,
      courses: sampleCourses(),
      activities: sampleActivities(),
      ready: [],
      loaded: true,
      lastUpdated: Date.now() - 240_000,
    })
  }

  async signIn(username: string, password: string, keep: boolean) {
    await session.signIn(username, password, keep)
    await this.connect()
  }

  private async connect() {
    const api = new EminusAPI(session.token!)
    api.onUnauthorized = () => session.renew()
    this.api = api
    this.set({ ...initial, status: "signedIn", account: session.account, username: session.username })
    const [cache, local] = await Promise.all([
      prefs.get<Cache>(this.cacheKey("cache")),
      prefs.get<Local>(this.cacheKey("local")),
    ])
    this.set({
      ...(local ?? {}),
      ...(cache ? { courses: cache.courses, activities: cache.activities, profile: cache.profile, lastUpdated: cache.lastUpdated, loaded: true } : {}),
    })
    void this.refresh()
  }

  async signOut() {
    if (!this.state.demo) {
      await prefs.remove(this.cacheKey("cache"))
      await session.signOut()
    }
    this.api = undefined
    this.set({ ...initial, status: "signedOut" })
  }

  async refresh() {
    const api = this.api
    if (!api || this.state.loading) return
    this.set({ loading: true, error: undefined })
    try {
      const [courses, profile] = await Promise.all([api.courses(), api.profile().catch(() => this.state.profile)])
      const previous = new Map(this.state.courses.map((c) => [c.id, c]))
      for (const c of courses) if (!c.teacher) c.teacher = previous.get(c.id)?.teacher ?? ""
      this.set({ courses, profile })
      const current = courses.filter((c) => c.current)
      const results = await pool(current, CONCURRENCY, (c) => api.activities(c.id))
      const failed: string[] = []
      const fresh = new Map<string, Activity[]>()
      results.forEach((r, i) => {
        if (r.status === "fulfilled") fresh.set(current[i].id, r.value)
        else failed.push(current[i].id)
      })
      const activities = [
        ...this.state.activities.filter((a) => !fresh.has(a.courseID) && courses.some((c) => c.id === a.courseID)),
        ...[...fresh.values()].flat(),
      ]
      this.set({ activities, failedCourses: failed, loaded: true, lastUpdated: Date.now() })
      void this.fillTeachers(api, courses)
      await this.saveCache()
      if (failed.length === current.length && current.length > 0) {
        const reason = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined
        throw reason?.reason ?? new Error("No se pudieron consultar las actividades.")
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo actualizar."
      if (error instanceof EminusError && error.kind === "signedOut") {
        await this.signOut()
        this.notify("Tu sesión venció. Vuelve a entrar a Eminus.", "error")
        return
      }
      this.set({ error: message })
    } finally {
      this.set({ loading: false })
    }
  }

  private async fillTeachers(api: EminusAPI, courses: Course[]) {
    const missing = courses.filter((c) => !c.teacher)
    const results = await pool(missing, CONCURRENCY, (c) => api.teachers(c.id))
    const names = new Map<string, string>()
    results.forEach((r, i) => r.status === "fulfilled" && r.value && names.set(missing[i].id, r.value))
    if (!names.size) return
    this.set({ courses: this.state.courses.map((c) => (names.has(c.id) ? { ...c, teacher: names.get(c.id)! } : c)) })
    await this.saveCache()
  }

  private saveCache() {
    if (this.state.demo) return Promise.resolve()
    const { courses, activities, profile, lastUpdated } = this.state
    return prefs.set(this.cacheKey("cache"), { courses, activities, profile, lastUpdated } satisfies Cache)
  }

  private saveLocal() {
    const { ready, archived, favorites, appearances } = this.state
    return prefs.set(this.cacheKey("local"), { ready, archived, favorites, appearances } satisfies Local)
  }

  private toggle(list: "ready" | "archived" | "favorites", id: string, on?: boolean) {
    const has = this.state[list].includes(id)
    const want = on ?? !has
    if (want === has) return
    this.set({ [list]: want ? [...this.state[list], id] : this.state[list].filter((x) => x !== id) })
    void this.saveLocal()
  }

  setReady(id: string, on?: boolean) {
    this.toggle("ready", id, on)
  }
  setArchived(id: string, on?: boolean) {
    this.toggle("archived", id, on)
  }
  setFavorite(id: string, on?: boolean) {
    this.toggle("favorites", id, on)
  }
  setAppearance(courseID: string, appearance: CourseAppearance | undefined) {
    const appearances = { ...this.state.appearances }
    if (appearance) appearances[courseID] = appearance
    else delete appearances[courseID]
    this.set({ appearances })
    void this.saveLocal()
  }

  replaceActivities(courseID: string, list: Activity[]) {
    this.set({ activities: [...this.state.activities.filter((a) => a.courseID !== courseID), ...list] })
    void this.saveCache()
  }

  notify(text: string, kind: "info" | "success" | "error" = "info") {
    toast[kind](text)
  }
}

export const campus = new CampusStore()

// Returns the whole state object; derive lists with useMemo so renders stay stable.
export function useCampus(): CampusState {
  return useSyncExternalStore(campus.subscribe, campus.get)
}

// Courses with the person's local favorites and appearance applied.
export function decorate(state: CampusState): Course[] {
  return state.courses.map((c) => ({
    ...c,
    favorite: c.favorite || state.favorites.includes(c.id),
    appearance: state.appearances[c.id] ?? c.appearance,
  }))
}

export function isDone(state: CampusState, activity: Activity) {
  return activity.submitted || state.ready.includes(activity.id)
}
