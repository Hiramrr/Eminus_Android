import { useMemo, useState, type CSSProperties } from "react"
import { Button } from "@ui-sdk/react/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { Toggle } from "@ui-sdk/react/toggle"
import { useNav, type ScreenProps } from "../../app/nav"
import { openExternal } from "../../core/files"
import { formatDate, formatGrade } from "../../core/format"
import { courseColor, courseTitle, displayName, score, type Activity } from "../../core/models"
import { campus, isDone, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, CourseMark, Empty, List, ProgressBar, Row, Screen, Section } from "../../ui/kit"
import { useNow } from "../activities/useNow"
import { activitiesIn, dueChip, pendingIn, plural } from "./resources"
import { CoursePage, useCourse } from "./shared"

const modules: { screen: string; title: string; icon: string }[] = [
  { screen: "courseContent", title: "Contenido", icon: "grid" },
  { screen: "activities", title: "Actividades", icon: "checklist" },
  { screen: "courseExams", title: "Exámenes", icon: "exam" },
  { screen: "courseMembers", title: "Integrantes", icon: "people" },
  { screen: "courseForums", title: "Foros", icon: "chat" },
  { screen: "courseMessages", title: "Mensajes", icon: "mail" },
  { screen: "courseTracking", title: "Seguimiento", icon: "chart" },
  { screen: "courseLounge", title: "Sala", icon: "video" },
  { screen: "library", title: "Biblioteca", icon: "library" },
  { screen: "courseAppearance", title: "Personalizar", icon: "paint" },
]

function ActivityRow({ activity, done, now }: { activity: Activity; done: boolean; now: number }) {
  const nav = useNav()
  const overdue = !done && activity.deadline != null && activity.deadline < now
  let trailing
  if (activity.grade != null) trailing = <Badge tone="accent">{`${formatGrade(activity.grade)}${activity.maximumGrade ? ` / ${formatGrade(activity.maximumGrade)}` : ""}`}</Badge>
  else if (done) trailing = <Badge tone="success">Entregada</Badge>
  else if (overdue) trailing = <Badge tone="danger">Vencida</Badge>
  return (
    <Row
      title={activity.title}
      subtitle={dueChip(activity, now)}
      trailing={trailing}
      onPress={() => nav.push({ screen: "activity", params: { id: activity.id } })}
    />
  )
}

export function CourseScreen({ params }: ScreenProps) {
  const state = useCampus()
  const nav = useNav()
  const course = useCourse(params.courseID)
  const [showSubmitted, setShowSubmitted] = useState(false)
  const now = useNow()

  const data = useMemo(() => {
    if (!course) return undefined
    const all = activitiesIn(state, course)
    const pending = pendingIn(state, course, now)
    const submitted = all.filter((a) => isDone(state, a)).sort((a, b) => (b.deadline ?? 0) - (a.deadline ?? 0))
    const scores = all.map(score).filter((s): s is number => s != null)
    return {
      all,
      pending,
      upcoming: pending.filter((a) => a.deadline == null || a.deadline >= now),
      overdue: pending.filter((a) => a.deadline != null && a.deadline < now),
      submitted,
      average: scores.length ? (scores.reduce((x, y) => x + y, 0) / scores.length) * 10 : undefined,
      completion: all.length ? submitted.length / all.length : 0,
    }
  }, [state, course, now])

  if (!course || !data) return <CoursePage title="Curso">{null}</CoursePage>
  const { all, pending, upcoming, overdue, submitted, average, completion } = data
  const color = courseColor(course)
  const failed = state.failedCourses.includes(course.id)
  const activitiesBadge = all.length ? (pending.length ? plural(pending.length, "pendiente", "pendientes") : String(all.length)) : undefined

  const open = (screen: string) => {
    if (screen === "library") return openExternal("https://www.uv.mx/bvirtual/")
    if (screen === "activities") {
      document.getElementById("course-activities")?.scrollIntoView({ behavior: "smooth", block: "start" })
      return
    }
    nav.push({ screen, params: { courseID: course.id } })
  }

  return (
    <div className="course-scope" style={{ "--course": color } as CSSProperties}>
      <Screen title={courseTitle(course)} onRefresh={() => void campus.refresh()}>
        <div className="course-hero">
          <div className="course-hero-top">
            <CourseMark course={course} size={56} />
            <Toggle
              aria-label="Favorito"
              className="course-favorite"
              pressed={course.favorite}
              onPressedChange={(on) => campus.setFavorite(course.id, on)}
            >
              <Icon name="star" size={20} />
            </Toggle>
          </div>
          <h2 className="course-hero-title">{courseTitle(course)}</h2>
          {course.teacher && (
            <p className="course-hero-line">
              <Icon name="person" size={16} />
              {course.teacher.split(",").map((t) => displayName(t.trim())).join(", ")}
            </p>
          )}
          {course.endsAt ? (
            <p className="course-hero-line muted">
              {(course.current ? "Termina el " : "Terminó el ") + formatDate(course.endsAt, { day: "numeric", month: "long", year: "numeric" })}
            </p>
          ) : (
            !course.current && <p className="course-hero-line muted">Curso concluido</p>
          )}
          {all.length > 0 && (
            <div className="course-hero-progress">
              <div className="course-hero-progress-label">
                <span>Avance de entregas</span>
                <strong>{`${submitted.length} de ${all.length} · ${Math.round(completion * 100)}%`}</strong>
              </div>
              <ProgressBar value={completion} label="Avance de entregas" />
            </div>
          )}
        </div>

        <div className="course-stats">
          <div className="course-stat">
            <strong>{pending.length}</strong>
            <span>Pendientes</span>
          </div>
          <div className="course-stat">
            <strong>{submitted.length}</strong>
            <span>Entregadas</span>
          </div>
          <div className="course-stat">
            <strong>{average != null ? average.toFixed(1) : "—"}</strong>
            <span>Promedio</span>
          </div>
        </div>

        <Section title="Secciones del curso">
          <List>
            {modules.map((m) => (
              <Row
                key={m.screen}
                leading={
                  <span className="course-icon-badge" aria-hidden>
                    <Icon name={m.icon} size={20} />
                  </span>
                }
                title={m.title}
                subtitle={m.screen === "library" ? "Se abre fuera de Eminus" : undefined}
                trailing={
                  m.screen === "library" ? (
                    <Icon name="external" size={18} />
                  ) : m.screen === "activities" && activitiesBadge ? (
                    <Badge tone={pending.length ? "accent" : "neutral"}>{activitiesBadge}</Badge>
                  ) : m.screen === "courseTracking" && all.length ? (
                    <Badge>{`${Math.round(completion * 100)}%`}</Badge>
                  ) : undefined
                }
                chevron={m.screen !== "library"}
                onPress={() => open(m.screen)}
              />
            ))}
          </List>
        </Section>

        <div id="course-activities" className="course-activities">
          {upcoming.length > 0 && (
            <Section title={`Próximas actividades · ${upcoming.length}`}>
              <List>
                {upcoming.map((a) => (
                  <ActivityRow key={a.id} activity={a} done={false} now={now} />
                ))}
              </List>
            </Section>
          )}
          {overdue.length > 0 && (
            <Section title={`Vencidas sin entregar · ${overdue.length}`}>
              <List>
                {overdue.map((a) => (
                  <ActivityRow key={a.id} activity={a} done={false} now={now} />
                ))}
              </List>
            </Section>
          )}
          {submitted.length > 0 &&
            (upcoming.length || overdue.length ? (
              <Collapsible open={showSubmitted} onOpenChange={setShowSubmitted} className="course-collapsible">
                <CollapsibleTrigger className="course-collapsible-trigger">
                  {`Entregadas · ${submitted.length}`}
                </CollapsibleTrigger>
                <CollapsiblePanel>
                  <List>
                    {submitted.map((a) => (
                      <ActivityRow key={a.id} activity={a} done now={now} />
                    ))}
                  </List>
                </CollapsiblePanel>
              </Collapsible>
            ) : (
              <Section title={`Entregadas · ${submitted.length}`}>
                <List>
                  {submitted.map((a) => (
                    <ActivityRow key={a.id} activity={a} done now={now} />
                  ))}
                </List>
              </Section>
            ))}
          {!all.length && (
            <Empty
              icon={failed ? "alert" : "checklist"}
              title={failed ? "No se pudieron consultar" : "Sin actividades"}
              text={failed ? "Falló la consulta de actividades de este curso." : "Este curso aún no tiene actividades."}
              action={
                failed ? (
                  <Button className="secondary-button" onClick={() => campus.refresh()}>
                    Reintentar
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      </Screen>
    </div>
  )
}
