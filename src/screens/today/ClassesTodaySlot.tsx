import { useEffect, type CSSProperties } from "react"
import { Button } from "@ui-sdk/react/button"
import { useNav } from "../../app/nav"
import { miuv, miuvMinute, nextClassDay, sessionEnd, sessionStart, useMiUV } from "../../core/miuv"
import { courseColor, courseTitle, fold, titleCase, type Course } from "../../core/models"
import { decorate, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card } from "../../ui/kit"
import { useNow } from "../activities/useNow"
import { GraduationCapIcon, QrCodeIcon } from "../miuv/MiUVIcons"

function classTint(name: string, courses: Course[]): string {
  const key = fold(name.trim())
  const matches = courses.filter((c) => fold(courseTitle(c)) === key)
  const chosen = matches.find((c) => c.current) ?? matches[0]
  return chosen ? courseColor(chosen) : "#1697A6"
}

export function ClassesTodaySlot() {
  const state = useMiUV()
  const campusState = useCampus()
  const nav = useNav()
  const now = useNow()

  useEffect(() => {
    void miuv.refreshIfStale()
  }, [state.account])

  const snapshot = state.snapshot
  const day = snapshot ? nextClassDay(snapshot, now) : undefined

  if (snapshot && day) {
    const courses = decorate(campusState)
    const minute = miuvMinute(now)
    const title = day.isToday ? "Clases de hoy" : day.isTomorrow ? "Clases de mañana" : `Clases del ${day.title.toLowerCase()}`
    const remaining = day.items.filter(({ session }) => !day.isToday || sessionEnd(session) >= minute)
    const current = day.isToday ? remaining.find(({ session }) => sessionStart(session) <= minute) : undefined
    const upcoming = remaining.filter(({ session }) => !day.isToday || sessionStart(session) > minute)
    const visible = [...(current ? [current] : []), ...upcoming.slice(0, 2)]
    const extra = remaining.length - visible.length

    return (
      <Card>
        <div className="today-classes-head">
          <div className="today-classes-title">
            <span className="today-classes-badge" aria-hidden="true">
              <GraduationCapIcon size={18} />
            </span>
            <h3>{title}</h3>
          </div>
          {snapshot.card && (
            <Button
              className="today-cred-btn"
              onClick={() => nav.selectTab("miuv", { screen: "miuvCredential" })}
            >
              <QrCodeIcon size={15} />
              <span>Credencial</span>
            </Button>
          )}
        </div>

        <Button
          className="today-classes-body"
          aria-label={`Abrir horario: ${title}`}
          onClick={() => nav.selectTab("miuv", { screen: "miuvSchedule", params: { day: String(day.weekday) } })}
        >
          <div className="today-classes-list">
            {visible.map(({ item, session }) => {
              const isCurrent = day.isToday && sessionStart(session) <= minute
              const detail = [session.time.replace("-", "–"), session.building, session.room].filter(Boolean).join(" · ")
              const tint = classTint(item.name, courses)
              return (
                <div className="today-class-item" key={`${item.id}-${session.weekday}-${session.time}`}>
                  <span className="today-class-bar" style={{ "--class-tint": tint } as CSSProperties} aria-hidden="true" />
                  <div className="today-class-copy">
                    <span className="today-class-name">{titleCase(item.name)}</span>
                    {detail && <span className="today-class-detail">{detail}</span>}
                    {isCurrent && <Badge tone="accent">Ahora</Badge>}
                  </div>
                </div>
              )
            })}
            {extra > 0 && (
              <span className="today-classes-extra">{extra === 1 ? "1 clase más" : `${extra} clases más`}</span>
            )}
          </div>
          <span className="today-classes-chevron" aria-hidden="true">
            <Icon name="chevron" size={18} />
          </span>
        </Button>
      </Card>
    )
  }

  if (!snapshot && !state.loading) {
    return (
      <Button className="today-miuv-connect" onClick={() => nav.selectTab("miuv")}>
        <span className="today-classes-badge" data-size="lg" aria-hidden="true">
          <GraduationCapIcon size={20} />
        </span>
        <span className="today-miuv-connect-copy">
          <strong>Conecta MiUV</strong>
          <span>Para ver aquí tu horario y tener a mano tu credencial.</span>
        </span>
        <span className="today-classes-chevron" aria-hidden="true">
          <Icon name="chevron" size={18} />
        </span>
      </Button>
    )
  }

  return null
}
