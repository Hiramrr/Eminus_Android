const locale = "es-MX"

export function formatDate(t?: number, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  return t == null ? "" : new Intl.DateTimeFormat(locale, options).format(t)
}

export function formatTime(t?: number): string {
  return t == null ? "" : new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(t)
}

export function formatDateTime(t?: number): string {
  return t == null ? "" : new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(t)
}

export function formatWeekday(t: number): string {
  const s = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(t)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function relative(t: number, now = Date.now()): string {
  const diff = t - now
  const abs = Math.abs(diff)
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), "minute")
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), "hour")
  return rtf.format(Math.round(diff / 86_400_000), "day")
}

export function formatGrade(value?: number): string {
  if (value == null) return "—"
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

export function formatSize(bytes?: number): string {
  if (!bytes) return ""
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("")
}
