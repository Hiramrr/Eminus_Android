import { useMemo } from "react"
import { Button } from "@ui-sdk/react/button"
import { useNav, type ScreenProps } from "../../app/nav"
import { formatDate, formatGrade } from "../../core/format"
import { courseTitle, displayName, score } from "../../core/models"
import { decorate, useCampus } from "../../core/store"
import { Badge, Card, CourseMark, Empty, List, ProgressBar, Row, Screen, Section } from "../../ui/kit"
import { averageOf, formatActivityGrade, gradedInCourse, gradeTone } from "./calc"
import "./grades.css"

export function GradesCourseScreen({ params }: ScreenProps) {
  const nav = useNav()
  const state = useCampus()
  const courseID = params.courseID

  const courses = useMemo(() => decorate(state), [state])
  const course = useMemo(() => courses.find((c) => c.id === courseID), [courses, courseID])
  const graded = useMemo(() => (courseID ? gradedInCourse(state.activities, courseID) : []), [state.activities, courseID])
  const submittedCount = useMemo(
    () => (courseID ? state.activities.filter((a) => a.courseID === courseID && a.submitted).length : 0),
    [state.activities, courseID],
  )
  const avg = useMemo(() => averageOf(graded), [graded])

  if (!course) {
    return (
      <Screen title="Calificaciones">
        <Empty icon="chart" title="Curso no encontrado" text="No encontramos este curso en tu cuenta." />
      </Screen>
    )
  }

  const title = courseTitle(course)
  const teacher = course.teacher ? displayName(course.teacher) : ""

  return (
    <Screen
      title={title}
      actions={
        <Button className="link-button" onClick={() => nav.push({ screen: "course", params: { courseID: course.id } })}>
          Ver curso
        </Button>
      }
    >
      <Card tone={avg != null ? "accent" : undefined}>
        <div className="grades-course-header">
          <CourseMark course={course} size={44} />
          <div className="grades-course-meta">
            <p className="grades-course-name">{title}</p>
            {teacher && <p className="grades-course-teacher">{teacher}</p>}
          </div>
          <Badge tone={gradeTone(avg)}>
            <span className="grades-score-badge">{avg != null ? `${formatGrade(avg)} / 10` : "Sin promedio"}</span>
          </Badge>
        </div>
        {avg != null && <ProgressBar value={avg / 10} label={`Promedio de ${title}`} />}
        <div className="grades-pills">
          <Badge tone={gradeTone(avg)}>
            {graded.length} {graded.length === 1 ? "calificada" : "calificadas"}
          </Badge>
          <Badge>
            {submittedCount} {submittedCount === 1 ? "entrega" : "entregas"}
          </Badge>
          {!course.current && <Badge>Anterior</Badge>}
        </div>
      </Card>

      {graded.length === 0 ? (
        <Empty
          icon="chart"
          title="Sin calificaciones"
          text="Este curso todavía no tiene actividades calificadas en Eminus."
        />
      ) : (
        <Section title={`Actividades calificadas (${graded.length})`}>
          <List>
            {graded.map((activity) => {
              const s = score(activity)
              const tone = gradeTone(s != null ? s * 10 : undefined)
              const dateLabel = activity.reviewedAt
                ? `Revisada ${formatDate(activity.reviewedAt)}`
                : activity.deadline
                  ? `Vence ${formatDate(activity.deadline)}`
                  : undefined
              return (
                <Row
                  key={activity.id}
                  title={activity.title}
                  subtitle={dateLabel}
                  trailing={
                    <Badge tone={tone}>
                      <span className="grades-score-badge">{formatActivityGrade(activity)}</span>
                    </Badge>
                  }
                  onPress={() => nav.push({ screen: "activity", params: { id: activity.id } })}
                />
              )
            })}
          </List>
        </Section>
      )}
    </Screen>
  )
}
