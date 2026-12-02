import { useMemo, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { useNav } from "../../app/nav"
import { formatWeekday } from "../../core/format"
import { courseColor, courseIcon, courseTitle, type DueGroup } from "../../core/models"
import { campus, decorate, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Empty, ErrorNote, Loading, ProfileButton, Screen } from "../../ui/kit"
import { GroupedActivities } from "../activities/ActivityRow"
import { agenda, chip, filters, grouped, nextDue, relativeAgo, remaining, slug, summary, type Filter } from "../activities/logic"
import { useNow } from "../activities/useNow"
import { ClassesTodaySlot } from "./ClassesTodaySlot"
import { greeting } from "./greeting"
import "./today.css"

export function TodayScreen() {
  const state = useCampus()
  const nav = useNav()
  const now = useNow()
  const [filter, setFilter] = useState<Filter>("pending")

  const courses = useMemo(() => new Map(decorate(state).map((c) => [c.id, c])), [state])
  const pending = useMemo(() => grouped(agenda(state, "pending", now), now), [state, now])
  const groups = useMemo(() => (filter === "pending" ? pending : grouped(agenda(state, filter, now), now)), [state, filter, pending, now])
  const counts = summary(pending)
  const next = filter === "pending" ? nextDue(pending) : undefined
  const nextCourse = next && courses.get(next.courseID)

  const show = (group?: DueGroup) => {
    if (!group) return
    setFilter("pending")
    requestAnimationFrame(() => document.getElementById(`grupo-${slug(group)}`)?.scrollIntoView({ behavior: "smooth", block: "start" }))
  }

  return (
    <Screen
      title="Hoy"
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
      <header className="today-header">
        <h2 className="today-greeting">{greeting(state, now)}</h2>
        <p className="muted">{formatWeekday(now)}</p>
        {state.loading ? (
          <p className="today-updated">Actualizando…</p>
        ) : (
          !state.demo && state.lastUpdated && <p className="today-updated">Actualizado {relativeAgo(state.lastUpdated, now)}</p>
        )}
      </header>

      {state.loading && !state.loaded ? (
        <Loading label="Consultando actividades" />
      ) : (
        <>
          {state.error && <ErrorNote message={state.error} onRetry={() => void campus.refresh()} />}

          <div className="today-summary" role="group" aria-label="Resumen">
            <SummaryCell value={counts.pending} title="Pendientes" onPress={counts.first ? () => show(counts.first) : undefined} />
            <SummaryCell value={counts.week} title="Próximos 7 días" onPress={counts.firstThisWeek ? () => show(counts.firstThisWeek) : undefined} />
            <SummaryCell value={counts.overdue} title="Vencidas" urgent={counts.overdue > 0} onPress={counts.overdue ? () => show("Vencidas") : undefined} />
          </div>

          {next && next.deadline != null && (
            <Button
              className="next-due"
              style={{ "--mark": nextCourse ? courseColor(nextCourse) : "var(--accent)" } as React.CSSProperties}
              onClick={() => nav.push({ screen: "activity", params: { id: next.id } })}
            >
              {nextCourse && (
                <span className="next-due-watermark" aria-hidden="true">
                  <Icon name={courseIcon(nextCourse)} size={120} strokeWidth={1.5} />
                </span>
              )}
              <span className="next-due-eyebrow">Siguiente entrega</span>
              <span className="next-due-title">{next.title}</span>
              {nextCourse && <span className="next-due-course">{courseTitle(nextCourse)}</span>}
              <span className="next-due-footer">
                <strong>{remaining(next.deadline, now)}</strong>
                <span>{chip(next, now)}</span>
              </span>
            </Button>
          )}

          <ClassesTodaySlot />

          <SegmentedControl aria-label="Mostrar" className="filter-control" value={filter} onValueChange={(v) => v && setFilter(v as Filter)}>
            <SegmentedControlIndicator />
            {filters.map((f) => (
              <SegmentedControlItem key={f.value} value={f.value}>
                {f.label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>

          {groups.length ? (
            <GroupedActivities
              groups={groups}
              courses={courses}
              ready={state.ready}
              archived={state.archived}
              now={now}
              pastLabel={filter === "pending" ? undefined : "Plazo terminado"}
            />
          ) : (
            <AgendaEmpty filter={filter} failed={state.failedCourses.length > 0 || !!state.error} />
          )}
        </>
      )}
    </Screen>
  )
}

function SummaryCell({ value, title, urgent, onPress }: { value: number; title: string; urgent?: boolean; onPress?: () => void }) {
  const body = (
    <>
      <span className="summary-value" data-urgent={urgent || undefined} data-zero={value === 0 || undefined}>
        {value}
      </span>
      <span className="summary-title">{title}</span>
    </>
  )
  return onPress ? (
    <Button className="summary-cell" onClick={onPress}>
      {body}
    </Button>
  ) : (
    <div className="summary-cell" aria-label={`${value} ${title}`} role="group">
      {body}
    </div>
  )
}

function AgendaEmpty({ filter, failed }: { filter: Filter; failed: boolean }) {
  if (filter === "pending" && failed) {
    return (
      <Empty
        icon="alert"
        title="No se pudieron consultar algunos cursos"
        text="No pudimos comprobar si tienes entregas pendientes."
        action={
          <Button className="secondary-button" onClick={() => campus.refresh()}>
            Reintentar
          </Button>
        }
      />
    )
  }
  if (filter === "pending") return <Empty icon="check" title="Todo al día" text="No tienes entregas pendientes en tus cursos actuales." />
  if (filter === "ready") return <Empty icon="checklist" title="Nada marcado" text="Toca el círculo de una actividad cuando ya la tengas lista para enviar." />
  return <Empty icon="archive" title="Sin archivadas" text="Archiva lo que no quieras ver en la agenda." />
}
