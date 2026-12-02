import { useMemo, useState } from "react"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { formatDate } from "../../core/format"
import { examEntries, miuv, useMiUV, type MiUVExamEntry } from "../../core/miuv"
import { titleCase } from "../../core/models"
import { Badge, Card, Empty, ErrorNote, Loading, Screen, Section } from "../../ui/kit"
import "./miuv.css"

const DAY_MS = 86_400_000

function ExamCard({ entry, todayStart }: { entry: MiUVExamEntry; todayStart: number }) {
  const days = entry.date != null ? Math.round((entry.date - todayStart) / DAY_MS) : undefined
  const urgent = days != null && days >= 0 && days <= 7
  const tint = urgent ? "var(--danger)" : "var(--miuv-purple)"
  const course = titleCase(entry.exam.course)
  const detail = [entry.kind, entry.detail].filter(Boolean).join(" · ")
  const monthLabel =
    entry.date != null
      ? new Intl.DateTimeFormat("es-MX", { month: "short" }).format(entry.date).replace(/\./g, "")
      : ""
  const dayNum = entry.date != null ? new Date(entry.date).getDate() : undefined

  return (
    <Card>
      <div className="miuv-exam-card">
        {dayNum != null && (
          <div className="miuv-exam-date" style={{ "--exam-tint": tint } as React.CSSProperties} aria-hidden="true">
            <span className="miuv-exam-month">{monthLabel}</span>
            <span className="miuv-exam-day">{dayNum}</span>
          </div>
        )}
        <div className="miuv-exam-body">
          <span className="miuv-exam-course">{course}</span>
          <span className="miuv-exam-detail">{detail}</span>
          <div className="miuv-exam-badges">
            {entry.date != null ? (
              <span className="miuv-exam-detail">
                {formatDate(entry.date, { day: "numeric", month: "long", year: "numeric" })}
              </span>
            ) : (
              <span className="miuv-exam-detail">{entry.raw}</span>
            )}
            {days != null && days >= 0 && (
              <Badge tone={urgent ? "danger" : "accent"}>
                {days === 0 ? "Hoy" : days === 1 ? "Mañana" : `En ${days} días`}
              </Badge>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}

export function MiUVExamsScreen() {
  const state = useMiUV()
  const [todayStart] = useState(() => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    return start.getTime()
  })

  const { upcoming, past } = useMemo(() => {
    const all = examEntries(state.snapshot?.exams ?? [])
    return {
      upcoming: all.filter((e) => (e.date ?? Number.POSITIVE_INFINITY) >= todayStart),
      past: all.filter((e) => (e.date ?? Number.POSITIVE_INFINITY) < todayStart).reverse(),
    }
  }, [state.snapshot?.exams, todayStart])

  const hasAny = upcoming.length > 0 || past.length > 0

  return (
    <Screen title="Exámenes" onRefresh={() => miuv.refresh()}>
      {state.error && !state.loading && <ErrorNote message={state.error} onRetry={() => void miuv.refresh()} />}

      {!state.snapshot ? (
        state.loading ? (
          <Loading label="Consultando MiUV…" />
        ) : (
          <Empty icon="exam" title="Sin exámenes" text="Entra a MiUV para consultar tu calendario de exámenes." />
        )
      ) : !hasAny ? (
        <Empty icon="exam" title="Sin información" text="MiUV aún no publica fechas de examen para este periodo." />
      ) : (
        <>
          <Section title="Próximos">
            {upcoming.length === 0 ? (
              <Empty icon="today" title="Sin exámenes próximos" text="No hay exámenes próximos." />
            ) : (
              <div className="miuv-exam-list">
                {upcoming.map((entry) => (
                  <ExamCard key={entry.id} entry={entry} todayStart={todayStart} />
                ))}
              </div>
            )}
          </Section>

          {past.length > 0 && (
            <Collapsible>
              <CollapsibleTrigger className="miuv-collapsible-trigger">
                <span>Anteriores ({past.length})</span>
              </CollapsibleTrigger>
              <CollapsiblePanel className="miuv-collapsible-panel">
                <div className="miuv-exam-list">
                  {past.map((entry) => (
                    <ExamCard key={entry.id} entry={entry} todayStart={todayStart} />
                  ))}
                </div>
              </CollapsiblePanel>
            </Collapsible>
          )}
        </>
      )}
    </Screen>
  )
}
