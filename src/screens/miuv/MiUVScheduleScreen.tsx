import { useEffect, useMemo, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import type { ScreenProps } from "../../app/nav"
import { openExternal } from "../../core/files"
import {
  classesOn,
  DAY_NAMES,
  DAY_SHORT,
  formatClock,
  miuv,
  miuvMinute,
  miuvWeekday,
  nextClassDay,
  sessionEnd,
  sessionStart,
  useMiUV,
} from "../../core/miuv"
import { courseColor, courseTitle, fold, titleCase, type Course } from "../../core/models"
import { campus, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card, Empty, ErrorNote, Loading, Screen } from "../../ui/kit"
import { CopyIcon } from "./MiUVIcons"
import "./miuv.css"

function courseTint(name: string, courses: Course[]): string {
  const key = fold(name.trim())
  const matches = courses.filter((c) => fold(courseTitle(c)) === key)
  const chosen = matches.find((c) => c.current) ?? matches[0]
  return chosen ? courseColor(chosen) : "#1697A6"
}

function untilText(minutes: number): string {
  if (minutes < 60) return `En ${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `En ${h} h` : `En ${h} h ${m} min`
}

export function MiUVScheduleScreen({ params }: ScreenProps) {
  const state = useMiUV()
  const courses = useCampus().courses
  const [now, setNow] = useState(() => Date.now())
  const initialParam = params.day ? Number(params.day) : undefined
  const [selectedDay, setSelectedDay] = useState<number | undefined>(
    initialParam && initialParam >= 1 && initialParam <= 7 ? initialParam : undefined,
  )

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const snapshot = state.snapshot
  const today = miuvWeekday(now)
  const minute = miuvMinute(now)

  const shownDays = useMemo(() => {
    const used = new Set(snapshot?.classes.flatMap((c) => c.sessions.map((s) => s.weekday)) ?? [])
    return [1, 2, 3, 4, 5, 6, 7].filter((d) => d <= 5 || used.has(d))
  }, [snapshot])

  const activeDay = selectedDay ?? nextClassDay(snapshot, now)?.weekday ?? today
  const items = snapshot ? classesOn(snapshot, activeDay) : []
  const isToday = activeDay === today
  const nextEntry = isToday ? items.find((entry) => sessionStart(entry.session) > minute) : undefined

  const copyClass = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      campus.notify("Clase copiada al portapapeles.", "success")
    } catch {
      campus.notify("No se pudo copiar la clase.", "error")
    }
  }

  return (
    <Screen title="Horario" onRefresh={() => miuv.refresh()}>
      {state.error && !state.loading && <ErrorNote message={state.error} onRetry={() => void miuv.refresh()} />}

      {!snapshot ? (
        state.loading ? (
          <Loading label="Consultando MiUV…" />
        ) : (
          <Empty icon="today" title="Sin horario" text="Entra a MiUV para consultar tu horario." />
        )
      ) : snapshot.classes.length === 0 ? (
        <Empty icon="today" title="Sin información" text="MiUV no tiene clases registradas en este periodo." />
      ) : (
        <>
          <div className="miuv-day-bar-wrap">
            <SegmentedControl
              aria-label="Día de la semana"
              className="miuv-day-bar"
              value={String(activeDay)}
              onValueChange={(value) => value && setSelectedDay(Number(value))}
            >
              <SegmentedControlIndicator className="miuv-day-indicator" />
              {shownDays.map((day) => {
                const empty = classesOn(snapshot, day).length === 0
                return (
                  <SegmentedControlItem
                    key={day}
                    value={String(day)}
                    className="miuv-day-item"
                    data-empty={empty || undefined}
                  >
                    <span>{DAY_SHORT[day - 1]}</span>
                    {day === today && <span className="miuv-today-dot" aria-hidden="true" />}
                  </SegmentedControlItem>
                )
              })}
            </SegmentedControl>
          </div>

          <div className="miuv-day-heading">
            <h2>{isToday ? "Hoy" : DAY_NAMES[activeDay - 1]}</h2>
            {items.length > 0 && (
              <span className="miuv-day-span">
                {items.length} {items.length === 1 ? "clase" : "clases"} ·{" "}
                {formatClock(sessionStart(items[0].session))}–{formatClock(sessionEnd(items[items.length - 1].session))}
              </span>
            )}
          </div>

          {items.length === 0 ? (
            <Empty icon="clock" title="Sin clases este día" text="No tienes experiencias programadas para este día." />
          ) : (
            <div className="miuv-class-list">
              {items.map(({ item, session }) => {
                const start = sessionStart(session)
                const end = sessionEnd(session)
                const current = isToday && start <= minute && minute <= end
                const finished = isToday && end < minute
                const badgeText = current
                  ? "Ahora"
                  : nextEntry && nextEntry.item.id === item.id && nextEntry.session === session
                    ? untilText(start - minute)
                    : undefined
                const timeParts = session.time.split("-").map((s) => s.trim())
                const place = [session.building, session.room].filter(Boolean).join(" · ")
                const displayCourse = titleCase(item.name)
                const displayTeacher = titleCase(session.teacher)
                const copyText = [displayCourse, session.time, place, displayTeacher].filter(Boolean).join(" · ")
                const tint = courseTint(item.name, courses)

                return (
                  <Card key={`${item.id}-${session.weekday}-${session.time}`} tone={current ? "accent" : undefined}>
                    <div className="miuv-class-card">
                      <div className="miuv-class-time">
                        <span className="miuv-class-start">{timeParts[0] ?? session.time}</span>
                        {timeParts[1] && <span className="miuv-class-end">{timeParts[1]}</span>}
                      </div>
                      <span
                        className="miuv-class-bar"
                        data-finished={finished || undefined}
                        style={{ "--class-tint": tint } as React.CSSProperties}
                        aria-hidden="true"
                      />
                      <div className="miuv-class-body">
                        <div className="miuv-class-top">
                          <span className="miuv-class-name">{displayCourse}</span>
                          {badgeText ? (
                            <Badge tone={current ? "accent" : "neutral"}>{badgeText}</Badge>
                          ) : finished ? (
                            <Badge tone="neutral">Terminada</Badge>
                          ) : null}
                        </div>

                        {place && (
                          <span className="miuv-class-meta">
                            <Icon name="map" size={15} />
                            {place}
                          </span>
                        )}

                        <div className="miuv-class-footer">
                          {session.teacher ? (
                            session.email ? (
                              <a
                                className="miuv-class-mail"
                                href={`mailto:${session.email}`}
                                onClick={(e) => {
                                  e.preventDefault()
                                  openExternal(`mailto:${session.email}`)
                                }}
                              >
                                <Icon name="mail" size={15} />
                                {displayTeacher}
                              </a>
                            ) : (
                              <span className="miuv-class-meta">
                                <Icon name="person" size={15} />
                                {displayTeacher}
                              </span>
                            )
                          ) : (
                            <span />
                          )}

                          <Button
                            className="miuv-copy-btn"
                            aria-label={`Copiar clase ${displayCourse}`}
                            onClick={() => copyClass(copyText)}
                          >
                            <CopyIcon size={16} />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </>
      )}
    </Screen>
  )
}
