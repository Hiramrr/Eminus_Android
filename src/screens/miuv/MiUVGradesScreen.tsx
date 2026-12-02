import { useMemo, useState } from "react"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import { formatGrade } from "../../core/format"
import { miuv, periodAverage, useMiUV } from "../../core/miuv"
import { titleCase } from "../../core/models"
import { Badge, Empty, ErrorNote, List, Loading, Row, Screen } from "../../ui/kit"
import { SealCheckIcon } from "./MiUVIcons"
import "./miuv.css"

function gradeTone(value: number | undefined): "success" | "warning" | "danger" | undefined {
  if (value == null) return undefined
  if (value >= 8) return "success"
  if (value >= 6) return "warning"
  return "danger"
}

export function MiUVGradesScreen() {
  const state = useMiUV()
  const periods = useMemo(() => state.snapshot?.periods ?? [], [state.snapshot?.periods])
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const selected = periods.find((p) => p.id === selectedId) ?? periods[0]

  const periodItems = useMemo(
    () => periods.map((p) => ({ value: p.id, label: titleCase(p.name) })),
    [periods],
  )

  const stats = useMemo(() => {
    if (!selected) return { avg: undefined, graded: 0, total: 0, credits: 0 }
    const graded = selected.grades.filter((g) => g.grade != null && Number.isFinite(Number(g.grade.replace(",", "."))))
    const credits = selected.grades.reduce((sum, g) => {
      const value = g.grade != null ? Number(g.grade.replace(",", ".")) : NaN
      const cr = Number(g.credits)
      return Number.isFinite(value) && value >= 6 && Number.isFinite(cr) ? sum + cr : sum
    }, 0)
    return {
      avg: periodAverage(selected),
      graded: graded.length,
      total: selected.grades.length,
      credits,
    }
  }, [selected])

  return (
    <Screen title="Calificaciones" onRefresh={() => miuv.refresh()}>
      {state.error && !state.loading && <ErrorNote message={state.error} onRetry={() => void miuv.refresh()} />}

      {!state.snapshot ? (
        state.loading ? (
          <Loading label="Consultando MiUV…" />
        ) : (
          <Empty icon="grades" title="Sin calificaciones" text="Entra a MiUV para consultar tu kárdex." />
        )
      ) : periods.length === 0 || !selected ? (
        <Empty icon="grades" title="Sin información" text="MiUV no devolvió calificaciones." />
      ) : (
        <>
          <Field>
            <FieldLabel>Periodo</FieldLabel>
            <Select
              items={periodItems}
              value={selected.id}
              onValueChange={(next) => next !== null && setSelectedId(next)}
              disabled={periods.length < 2}
            >
              <SelectTrigger className="miuv-period-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="miuv-select-content">
                {periodItems.map((item) => (
                  <SelectItem key={item.value} value={item.value} className="miuv-select-item">
                    {item.label}
                    <SelectItemIndicator />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="miuv-stats">
            <div className="miuv-stat">
              <span
                className="miuv-stat-value"
                style={
                  stats.avg != null
                    ? ({
                        "--stat-color":
                          stats.avg >= 8 ? "var(--success)" : stats.avg >= 6 ? "var(--warning)" : "var(--danger)",
                      } as React.CSSProperties)
                    : undefined
                }
              >
                {formatGrade(stats.avg)}
              </span>
              <span className="miuv-stat-label">Promedio</span>
            </div>
            <div className="miuv-stat">
              <span className="miuv-stat-value">
                {stats.graded}/{stats.total}
              </span>
              <span className="miuv-stat-label">Calificadas</span>
            </div>
            <div className="miuv-stat">
              <span className="miuv-stat-value">{stats.credits}</span>
              <span className="miuv-stat-label">Créditos</span>
            </div>
          </div>

          {selected.grades.length === 0 ? (
            <Empty icon="grades" title="Sin experiencias" text="Sin experiencias en este periodo." />
          ) : (
            <List>
              {selected.grades.map((grade) => {
                const numeric = grade.grade != null ? Number(grade.grade.replace(",", ".")) : undefined
                const validNum = numeric != null && Number.isFinite(numeric) ? numeric : undefined
                const courseName = titleCase(grade.course.replace(/^\d+-/, ""))
                const meta = [
                  grade.exam ? titleCase(grade.exam) : "",
                  grade.credits ? `${grade.credits} créditos` : "",
                  grade.date,
                ]
                  .filter(Boolean)
                  .join(" · ")

                return (
                  <Row
                    key={grade.id}
                    leading={
                      <span
                        className="miuv-grade-pill"
                        data-tone={gradeTone(validNum)}
                        aria-label={grade.grade ? `Calificación ${grade.grade}` : "Sin calificación"}
                      >
                        {grade.grade ?? "—"}
                      </span>
                    }
                    title={courseName}
                    subtitle={meta || undefined}
                    detail={
                      !grade.grade && grade.status ? (
                        <Badge tone="warning">{titleCase(grade.status)}</Badge>
                      ) : undefined
                    }
                    trailing={
                      grade.inKardex ? (
                        <span className="miuv-kardex-mark" title="En kárdex" aria-label="En kárdex">
                          <SealCheckIcon size={18} />
                        </span>
                      ) : undefined
                    }
                  />
                )
              })}
            </List>
          )}
        </>
      )}
    </Screen>
  )
}
