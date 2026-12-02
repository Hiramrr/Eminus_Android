import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from "@ui-sdk/react/meter"
import { miuv, useMiUV } from "../../core/miuv"
import { Card, Empty, ErrorNote, Loading, Screen, Section } from "../../ui/kit"
import { CheckCircleIcon } from "./MiUVIcons"
import "./miuv.css"

function shortAreaName(name: string): string {
  const clean = name.replace(/^[áa]rea de formaci[óo]n\s+/i, "").trim()
  if (!clean) return name
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

export function MiUVProgressScreen() {
  const state = useMiUV()
  const progress = state.snapshot?.progress
  const radius = 62
  const circumference = 2 * Math.PI * radius

  const percent = progress && progress.total > 0 ? Math.floor((progress.earned * 100) / progress.total) : 0
  const fraction = progress && progress.total > 0 ? Math.min(Math.max(progress.earned / progress.total, 0), 1) : 0

  return (
    <Screen title="Avance de créditos" onRefresh={() => miuv.refresh()}>
      {state.error && !state.loading && <ErrorNote message={state.error} onRetry={() => void miuv.refresh()} />}

      {!state.snapshot ? (
        state.loading ? (
          <Loading label="Consultando MiUV…" />
        ) : (
          <Empty icon="chart" title="Sin avance" text="Entra a MiUV para consultar tu avance de créditos." />
        )
      ) : !progress ? (
        <Empty icon="chart" title="Sin información" text="MiUV no devolvió tu avance de créditos." />
      ) : (
        <>
          <Card>
            <div className="miuv-ring-card">
              <div className="miuv-ring-wrap" role="img" aria-label={`${percent} por ciento de la carrera`}>
                <svg className="miuv-ring-svg" width="152" height="152" viewBox="0 0 152 152" aria-hidden="true">
                  <circle className="miuv-ring-track" cx="76" cy="76" r={radius} />
                  <circle
                    className="miuv-ring-fill"
                    cx="76"
                    cy="76"
                    r={radius}
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - fraction)}
                  />
                </svg>
                <div className="miuv-ring-center">
                  <span className="miuv-ring-pct">{percent}%</span>
                  <span className="miuv-ring-sub">de la carrera</span>
                </div>
              </div>
            </div>
          </Card>

          <div className="miuv-stats" data-cols="2">
            <div className="miuv-stat">
              <span className="miuv-stat-value" style={{ "--stat-color": "var(--accent-strong)" } as React.CSSProperties}>
                {progress.earned}
              </span>
              <span className="miuv-stat-label">Créditos obtenidos</span>
            </div>
            <div className="miuv-stat">
              <span className="miuv-stat-value" style={{ "--stat-color": "var(--warning)" } as React.CSSProperties}>
                {progress.remaining}
              </span>
              <span className="miuv-stat-label">Por cursar</span>
            </div>
          </div>

          {progress.areas.length > 0 && (
            <Section title="Por área">
              <Card>
                <div className="miuv-areas">
                  {progress.areas.map((area) => {
                    const done = area.required > 0 && area.earned >= area.required
                    const label = shortAreaName(area.name)
                    return (
                      <Meter
                        key={area.name}
                        className="miuv-meter"
                        data-done={done || undefined}
                        value={area.earned}
                        min={0}
                        max={Math.max(area.required, 1)}
                        getValueLabel={(v, details) => `${v} de ${details.max} créditos (${details.formatted})`}
                      >
                        <MeterLabel className="miuv-meter-label">
                          <span>{label}</span>
                          {done && (
                            <span className="miuv-meter-done-icon" aria-hidden="true">
                              <CheckCircleIcon size={15} />
                            </span>
                          )}
                        </MeterLabel>
                        <MeterValue className="miuv-meter-value">
                          {area.earned} de {area.required}
                        </MeterValue>
                        <MeterTrack className="miuv-meter-track">
                          <MeterIndicator className="miuv-meter-fill" />
                        </MeterTrack>
                      </Meter>
                    )
                  })}
                </div>
              </Card>
            </Section>
          )}
        </>
      )}
    </Screen>
  )
}
