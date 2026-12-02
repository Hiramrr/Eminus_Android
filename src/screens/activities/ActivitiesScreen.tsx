import { useMemo, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from "@ui-sdk/react/select"
import { courseTitle } from "../../core/models"
import { campus, decorate, useCampus } from "../../core/store"
import { Card, CourseMark, Empty, ErrorNote, Loading, ProgressBar, Screen } from "../../ui/kit"
import { GroupedActivities } from "./ActivityRow"
import { filters, grouped, listed, relativeAgo, type Filter } from "./logic"
import { useNow } from "./useNow"
import "./activities.css"

const ALL = "all"

export function ActivitiesScreen() {
  const state = useCampus()
  const now = useNow()
  const [filter, setFilter] = useState<Filter>("pending")
  const [courseID, setCourseID] = useState<string>(ALL)

  const courses = useMemo(() => decorate(state), [state])
  const byID = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses])
  const current = useMemo(() => courses.filter((c) => c.current), [courses])
  const selected = courseID === ALL ? undefined : byID.get(courseID)

  const data = useMemo(() => {
    const id = selected?.id
    const counts = Object.fromEntries(filters.map((f) => [f.value, listed(state, f.value, id).length])) as Record<Filter, number>
    const scope = state.activities.filter((a) => (id ? a.courseID === id : byID.get(a.courseID)?.current) && !state.archived.includes(a.id))
    const submitted = scope.filter((a) => a.submitted).length
    const overdue = scope.filter((a) => !a.submitted && a.deadline != null && a.deadline < now).length
    return { groups: grouped(listed(state, filter, id), now), counts, total: scope.length, submitted, overdue }
  }, [state, filter, selected, byID, now])

  const failed = selected ? state.failedCourses.includes(selected.id) : state.failedCourses.length > 0 || !!state.error
  const subtitle = state.loading ? "Actualizando…" : !state.demo && state.lastUpdated ? `Actualizado ${relativeAgo(state.lastUpdated, now)}` : ""

  return (
    <Screen title="Actividades" large onRefresh={() => campus.refresh()}>
      {state.loading && !state.loaded ? (
        <Loading label="Consultando actividades" />
      ) : (
        <>
          {subtitle && <p className="screen-subtitle">{subtitle}</p>}
          {state.error && <ErrorNote message={state.error} onRetry={() => void campus.refresh()} />}

          <Card>
            <div className="activities-summary">
              {selected ? (
                <CourseMark course={selected} size={46} />
              ) : (
                <span className="activities-percent" aria-hidden>
                  {data.total ? Math.round((data.submitted / data.total) * 100) : 0}%
                </span>
              )}
              <div className="activities-summary-text">
                <strong>{selected ? courseTitle(selected) : "Cursos actuales"}</strong>
                <span className="muted">
                  {data.submitted} de {data.total} entregadas
                </span>
              </div>
            </div>
            <ProgressBar value={data.total ? data.submitted / data.total : 0} label="Avance de entregas" />
            {data.overdue > 0 && (
              <span className="activities-overdue">
                {data.overdue} {data.overdue === 1 ? "vencida" : "vencidas"} sin entregar
              </span>
            )}
          </Card>

          <SegmentedControl
            aria-label="Mostrar actividades"
            className="filter-control"
            value={filter}
            onValueChange={(v) => v && setFilter(v as Filter)}
          >
            <SegmentedControlIndicator />
            {filters.map((f) => (
              <SegmentedControlItem key={f.value} value={f.value}>
                {f.label} ({data.counts[f.value]})
              </SegmentedControlItem>
            ))}
          </SegmentedControl>

          {(current.length > 1 || selected) && (
            <Field className="course-filter">
              <FieldLabel>Curso</FieldLabel>
              <Select value={courseID} onValueChange={(v) => setCourseID((v as string | null) ?? ALL)} presentation="auto">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL} label="Todos los cursos">
                    Todos los cursos
                    <SelectItemIndicator />
                  </SelectItem>
                  {(selected && !selected.current ? [selected, ...current] : current).map((c) => (
                    <SelectItem key={c.id} value={c.id} label={courseTitle(c)}>
                      {courseTitle(c)}
                      <SelectItemIndicator />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}

          {data.groups.length ? (
            <GroupedActivities
              groups={data.groups}
              courses={byID}
              ready={state.ready}
              archived={state.archived}
              now={now}
              showCourse={!selected}
              pastLabel={filter === "pending" ? undefined : "Plazo terminado"}
            />
          ) : (
            <EmptyFor filter={filter} failed={failed} inCourse={!!selected} />
          )}
        </>
      )}
    </Screen>
  )
}

function EmptyFor({ filter, failed, inCourse }: { filter: Filter; failed: boolean; inCourse: boolean }) {
  if (filter === "pending" && failed) {
    return (
      <Empty
        icon="alert"
        title="Sin pendientes en lo consultado"
        text="Falló la consulta de algún curso. Puede haber pendientes que aún no se ven."
        action={<RetryButton />}
      />
    )
  }
  if (filter === "pending") {
    return (
      <Empty
        icon="check"
        title="Todo entregado"
        text={inCourse ? "No tienes actividades pendientes en este curso." : "No tienes actividades pendientes en tus cursos actuales."}
      />
    )
  }
  if (filter === "ready") return <Empty icon="checklist" title="Nada marcado" text="Toca el círculo de una actividad cuando ya la tengas lista para enviar. Las entregadas también aparecen aquí." />
  return <Empty icon="archive" title="Sin archivadas" text="Archiva lo que no quieras ver en la agenda." />
}

function RetryButton() {
  return (
    <Button className="secondary-button" onClick={() => campus.refresh()}>
      Reintentar
    </Button>
  )
}
