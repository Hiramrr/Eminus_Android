import { useMemo, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { useNav } from "../../app/nav"
import { relative } from "../../core/format"
import { courseColor, courseTitle, displayName, type Course } from "../../core/models"
import { campus, decorate, isDone, useCampus, type CampusState } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { CourseMark, Empty, ErrorNote, Loading, ProfileButton, Screen, Section } from "../../ui/kit"
import { useNow } from "../activities/useNow"
import { activitiesIn, dueChip, pendingIn, plural } from "./resources"

export function sortCourses(courses: Course[]): Course[] {
  return [...courses].sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1
    return courseTitle(a).localeCompare(courseTitle(b), "es", { numeric: true })
  })
}

export function ProgressRing({ value, color, size = 40 }: { value: number; color: string; size?: number }) {
  const r = size / 2 - 3
  const c = 2 * Math.PI * r
  const clamped = Math.min(Math.max(value, 0), 1)
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="progress-ring">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={0.2} strokeWidth={4} />
      {clamped > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={`${c * clamped} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
    </svg>
  )
}

function CourseCard({ course, state, now }: { course: Course; state: CampusState; now: number }) {
  const nav = useNav()
  const all = activitiesIn(state, course)
  const pending = pendingIn(state, course, now)
  const submitted = all.filter((a) => isDone(state, a)).length
  const next = pending.find((a) => a.deadline != null && a.deadline >= now)
  const progress = all.length ? submitted / all.length : 0
  const failed = state.failedCourses.includes(course.id)
  let status: { text: string; tone: string }
  if (failed) status = { text: "Sin actualizar", tone: "warning" }
  else if (!course.current) status = { text: "Concluido", tone: "neutral" }
  else if (!pending.length) status = { text: "Al día", tone: "success" }
  else status = { text: plural(pending.length, "pendiente", "pendientes"), tone: "course" }

  return (
    <Button
      className="course-card"
      style={{ "--course": courseColor(course) } as React.CSSProperties}
      onClick={() => nav.push({ screen: "course", params: { courseID: course.id } })}
    >
      <CourseMark course={course} size={52} />
      <span className="course-card-text">
        <span className="course-card-title">
          {courseTitle(course)}
          {course.favorite && (
            <span className="course-star" aria-label="Favorito">
              <Icon name="star" size={13} />
            </span>
          )}
        </span>
        {course.teacher && <span className="course-card-teacher">{displayName(course.teacher.split(",")[0])}</span>}
        <span className="course-card-status">
          <span className="course-card-status-main" data-tone={status.tone}>
            {pending.length > 0 && course.current && !failed && <Icon name="inbox" size={14} />}
            {status.text}
          </span>
          {next && <span className="muted">· {dueChip(next, now)}</span>}
        </span>
      </span>
      {all.length > 0 && (
        <span className="course-card-ring" role="img" aria-label={`${submitted} de ${all.length} entregadas`}>
          <ProgressRing value={progress} color={courseColor(course)} />
          <span>{Math.round(progress * 100)}%</span>
        </span>
      )}
    </Button>
  )
}

export function CoursesScreen() {
  const state = useCampus()
  const nav = useNav()
  const courses = useMemo(() => sortCourses(decorate(state)), [state])
  const current = courses.filter((c) => c.current)
  const past = courses.filter((c) => !c.current)
  const [selectedView, setView] = useState<"current" | "past">("current")
  const now = useNow()

  const view = !current.length && past.length ? "past" : selectedView
  const shown = view === "current" ? current : past
  const favorites = view === "current" ? shown.filter((c) => c.favorite) : []
  const others = view === "current" ? shown.filter((c) => !c.favorite) : shown
  const synced = state.loading ? "Actualizando…" : !state.demo && state.lastUpdated ? `Actualizado ${relative(state.lastUpdated, now)}` : ""

  return (
    <Screen
      title="Cursos"
      large
      onRefresh={() => campus.refresh()}
      actions={
        <>
          <Button aria-label="Buscar" className="icon-button" onClick={() => nav.push({ screen: "search" })}>
            <Icon name="search" size={19} />
          </Button>
          <ProfileButton onClick={() => nav.push({ screen: "profile" })} />
        </>
      }
    >
      {synced && <p className="course-sync muted">{synced}</p>}
      {state.error && <ErrorNote message={state.error} onRetry={() => void campus.refresh()} />}
      {!state.loaded && !state.error ? (
        <Loading label="Consultando cursos" />
      ) : !courses.length ? (
        <Empty icon="book" title="Sin cursos" text="Eminus no devolvió cursos para tu cuenta." />
      ) : (
        <>
          <SegmentedControl
            aria-label="Periodo"
            className="course-segments"
            value={view}
            onValueChange={(v) => v && setView(v as "current" | "past")}
          >
            <SegmentedControlIndicator />
            <SegmentedControlItem value="current">Actuales ({current.length})</SegmentedControlItem>
            <SegmentedControlItem value="past">Anteriores ({past.length})</SegmentedControlItem>
          </SegmentedControl>
          {!shown.length && (
            <Empty
              icon="book"
              title={view === "current" ? "Sin cursos actuales" : "Sin cursos anteriores"}
              text={view === "current" ? "Tus cursos vigentes aparecerán aquí." : "Los cursos concluidos aparecerán aquí."}
            />
          )}
          {favorites.length > 0 && (
            <Section title={`Favoritos · ${favorites.length}`}>
              <div className="course-grid">
                {favorites.map((c) => (
                  <CourseCard key={c.id} course={c} state={state} now={now} />
                ))}
              </div>
            </Section>
          )}
          {others.length > 0 && (
            <Section
              title={`${view === "past" ? "Anteriores" : favorites.length ? "Otros cursos actuales" : "Cursos actuales"} · ${others.length}`}
            >
              <div className="course-grid">
                {others.map((c) => (
                  <CourseCard key={c.id} course={c} state={state} now={now} />
                ))}
              </div>
            </Section>
          )}
        </>
      )}
    </Screen>
  )
}
