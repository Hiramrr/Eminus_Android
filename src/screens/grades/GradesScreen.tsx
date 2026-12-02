import { useMemo } from "react"
import { Button } from "@ui-sdk/react/button"
import { useNav } from "../../app/nav"
import { formatGrade, relative } from "../../core/format"
import { courseTitle } from "../../core/models"
import { campus, decorate, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, CourseMark, Empty, ErrorNote, List, Loading, ProfileButton, ProgressBar, Row, Screen, Section } from "../../ui/kit"
import { SealCheckIcon } from "../miuv/MiUVIcons"
import { courseGradeRows, gradeTone, overallAverage, type CourseGradeRow } from "./calc"
import "./grades.css"

function AverageRing({ average }: { average: number }) {
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const ratio = Math.min(Math.max(average / 10, 0), 1)
  const offset = circumference * (1 - ratio)
  const tone = gradeTone(average)

  return (
    <div className="grades-ring" data-tone={tone} role="img" aria-label={`Promedio ${formatGrade(average)} de 10`}>
      <svg width="88" height="88" viewBox="0 0 88 88" aria-hidden="true">
        <circle className="grades-ring-track" cx="44" cy="44" r={radius} fill="none" strokeWidth="8" />
        <circle
          className="grades-ring-fill"
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="grades-ring-value" aria-hidden="true">
        <span className="grades-ring-number">{formatGrade(average)}</span>
        <span className="grades-ring-scale">de 10</span>
      </div>
    </div>
  )
}

function CourseGradeList({ rows }: { rows: CourseGradeRow[] }) {
  const nav = useNav()
  return (
    <List>
      {rows.map(({ course, average, graded }) => {
        const countText = graded.length === 0 ? "Sin notas" : graded.length === 1 ? "1 nota" : `${graded.length} notas`
        return (
          <Row
            key={course.id}
            leading={<CourseMark course={course} />}
            title={courseTitle(course)}
            subtitle={countText}
            detail={
              average != null ? (
                <div className="grades-row-progress">
                  <ProgressBar value={average / 10} label={`Promedio de ${courseTitle(course)}`} />
                </div>
              ) : undefined
            }
            trailing={
              <span className="grades-score-value" data-tone={gradeTone(average)}>
                {formatGrade(average)}
              </span>
            }
            onPress={() => nav.push({ screen: "gradesCourse", params: { courseID: course.id } })}
          />
        )
      })}
    </List>
  )
}

export function GradesScreen() {
  const nav = useNav()
  const state = useCampus()

  const courses = useMemo(() => decorate(state), [state])
  const rows = useMemo(() => courseGradeRows(courses, state.activities), [courses, state.activities])
  const currentRows = useMemo(() => rows.filter((r) => r.course.current), [rows])
  const pastRows = useMemo(() => rows.filter((r) => !r.course.current), [rows])
  const avg = useMemo(() => overallAverage(courses, state.activities), [courses, state.activities])

  const stats = useMemo(() => {
    const graded = currentRows.reduce((sum, r) => sum + r.graded.length, 0)
    const submitted = currentRows.reduce((sum, r) => sum + r.submittedCount, 0)
    return { graded, submitted, courses: currentRows.length }
  }, [currentRows])

  const hasAnyGrades = rows.some((r) => r.graded.length > 0)
  const failed = state.failedCourses.length > 0 || Boolean(state.error)

  return (
    <Screen
      title="Calificaciones"
      large
      onRefresh={!state.demo ? () => campus.refresh() : undefined}
      actions={<ProfileButton onClick={() => nav.push({ screen: "profile" })} />}
    >
      {state.loading && !state.loaded ? (
        <Loading label="Consultando calificaciones…" />
      ) : (
        <>
          {state.error && <ErrorNote message={state.error} onRetry={() => campus.refresh()} />}

          <div className="grades-hero" data-tone={avg != null ? gradeTone(avg) : undefined}>
            <div className="grades-summary">
              {avg != null ? (
                <AverageRing average={avg} />
              ) : (
                <div className="grades-ring" role="img" aria-label="Sin promedio">
                  <span className="muted">—</span>
                </div>
              )}
              <div className="grades-summary-text">
                <p className="grades-summary-title">Promedio de actividades en Eminus</p>
                <p className="grades-summary-desc">
                  Promedio simple de {stats.graded} {stats.graded === 1 ? "actividad calificada" : "actividades calificadas"} en {stats.courses}{" "}
                  {stats.courses === 1 ? "curso actual" : "cursos actuales"}.
                </p>
                <p className="grades-summary-note">
                  Calculado en la app con lo que registra Eminus.
                  {!state.demo && state.lastUpdated ? ` Actualizado ${relative(state.lastUpdated)}.` : ""}
                </p>
              </div>
            </div>
            {stats.graded > 0 && (
              <div className="grades-pills">
                <Badge tone={gradeTone(avg)}>
                  <Icon name="star" size={13} />
                  {stats.graded} calificadas
                </Badge>
                <Badge>
                  <Icon name="checkCircle" size={13} />
                  {stats.submitted} entregas
                </Badge>
              </div>
            )}
          </div>

          <List>
            <Row
              leading={
                <span className="grades-miuv-badge" aria-hidden="true">
                  <SealCheckIcon size={20} />
                </span>
              }
              title="Calificaciones de MiUV"
              subtitle="Consulta tu kárdex por periodo en MiUV"
              onPress={() => nav.selectTab("miuv", { screen: "miuvGrades" })}
            />
          </List>

          {!hasAnyGrades ? (
            <Empty
              icon={failed ? "alert" : "chart"}
              title={failed ? "No se pudieron consultar las calificaciones" : "Sin calificaciones"}
              text={
                failed
                  ? "Falló la consulta de algunos cursos en Eminus."
                  : "Aparecerán cuando tus docentes califiquen en Eminus."
              }
              action={
                failed && !state.demo ? (
                  <Button className="secondary-button" onClick={() => campus.refresh()}>
                    Reintentar
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              {currentRows.length > 0 && (
                <Section title={`Cursos actuales (${currentRows.length})`}>
                  <CourseGradeList rows={currentRows} />
                </Section>
              )}
              {pastRows.length > 0 && (
                <Section title={`Cursos anteriores (${pastRows.length})`}>
                  <CourseGradeList rows={pastRows} />
                </Section>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  )
}
