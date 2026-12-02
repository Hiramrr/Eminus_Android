import { afterEach, describe, expect, it, vi } from "vitest"

// On Android every LocalNotifications.schedule() with an exact alarm (the plugin default) opens
// "Alarms & reminders" when that access is missing, and the app can't hold it on Android 14+.
let exactAccess = "denied"
const schedule = vi.fn(async (_: unknown) => ({ notifications: [] }))
vi.mock("../src/core/http", async (original) => ({ ...(await original<typeof import("../src/core/http")>()), isNative: true }))
vi.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    schedule,
    cancel: vi.fn(async () => {}),
    checkPermissions: vi.fn(async () => ({ display: "granted" })),
    checkExactNotificationSetting: vi.fn(async () => ({ exact_alarm: exactAccess })),
    createChannel: vi.fn(async () => {}),
    addListener: vi.fn(async () => ({ remove: async () => {} })),
  },
}))

const { notifications } = await import("../src/core/notifications")
const { campus } = await import("../src/core/store")

afterEach(() => {
  schedule.mockClear()
})

describe("native reminders", () => {
  it("schedules inexact reminders when Android has not allowed exact alarms", async () => {
    exactAccess = "denied"
    campus.startDemo()
    campus.state = { ...campus.state, demo: false }
    await notifications.refreshPermission()
    await notifications.syncReminders()
    expect(schedule).toHaveBeenCalled()
    const { notifications: scheduled } = schedule.mock.calls[0][0] as { notifications: { isExactNotification?: boolean }[] }
    expect(scheduled.length).toBeGreaterThan(0)
    expect(scheduled.every((n) => n.isExactNotification === false)).toBe(true)
  })

  it("uses exact alarms once the person allowed them", async () => {
    exactAccess = "granted"
    campus.startDemo()
    campus.state = { ...campus.state, demo: false }
    await notifications.syncReminders()
    const { notifications: scheduled } = schedule.mock.calls[0][0] as { notifications: { isExactNotification?: boolean }[] }
    expect(scheduled.every((n) => n.isExactNotification === true)).toBe(true)
  })
})
