import { useEffect, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu"
import { formatDate, formatGrade, relative } from "../../core/format"
import {
  examEntries,
  formatClock,
  miuv,
  miuvMinute,
  nextClassDay,
  periodAverage,
  sessionEnd,
  sessionStart,
  useMiUV,
  type MiUVSnapshot,
} from "../../core/miuv"
import { titleCase } from "../../core/models"
import { useNav } from "../../app/nav"
import { Icon } from "../../ui/Icon"
import { Card, ErrorNote, List, Loading, ProfileButton, Row, Screen } from "../../ui/kit"
import {
  CredentialWaves,
  GraduationCapIcon,
  KeyIcon,
  PieChartIcon,
  QrCodeIcon,
  SealCheckIcon,
  UVMonogram,
} from "./MiUVIcons"
import { MiUVSignInForm } from "./MiUVSignInForm"
import "./miuv.css"

function scheduleSummary(snapshot: MiUVSnapshot, now: number): string {
  const day = nextClassDay(snapshot, now)
  if (!day) return "Sin clases registradas en este periodo"
  const minute = miuvMinute(now)
  if (day.isToday) {
    const current = day.items.find((entry) => sessionStart(entry.session) <= minute && minute <= sessionEnd(entry.session))
    if (current) return `Ahora: ${titleCase(current.item.name)} hasta las ${formatClock(sessionEnd(current.session))}`
    const count = day.items.length === 1 ? "1 clase hoy" : `${day.items.length} clases hoy`
    const next = day.items.find((entry) => sessionStart(entry.session) > minute)
    if (next) return `${count} · sigue ${titleCase(next.item.name)} a las ${formatClock(sessionStart(next.session))}`
    return count
  }
  const count = day.items.length === 1 ? "1 clase" : `${day.items.length} clases`
  const firstStart = day.items[0] ? sessionStart(day.items[0].session) : 0
  return `${day.title}: ${count} desde las ${formatClock(firstStart)}`
}

function gradesSummary(snapshot: MiUVSnapshot): string {
  const period = snapshot.periods[0]
  if (!period) return "Sin calificaciones publicadas"
  const name = titleCase(period.name)
  const avg = periodAverage(period)
  if (avg == null) return `${name} · sin calificar aún`
  return `${name} · promedio ${formatGrade(avg)}`
}

function progressSummary(snapshot: MiUVSnapshot): string {
  const progress = snapshot.progress
  if (!progress || progress.total <= 0) return "MiUV no devolvió tus créditos"
  const pct = Math.floor((progress.earned * 100) / progress.total)
  return `${pct} % de la carrera · faltan ${progress.remaining} créditos`
}

function examsSummary(snapshot: MiUVSnapshot, now: number): string {
  const entries = examEntries(snapshot.exams)
  if (entries.length === 0) return "Sin fechas publicadas"
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const next = entries.find((entry) => (entry.date ?? Number.POSITIVE_INFINITY) >= start.getTime())
  if (!next) return "Sin exámenes próximos"
  const dateText = next.date != null ? formatDate(next.date, { day: "numeric", month: "short" }).replace(/\./g, "") : next.raw
  return `Próximo: ${titleCase(next.exam.course)}, ${dateText}`
}

function FeatureOverview() {
  return (
    <Card>
      <div className="miuv-features">
        <div className="miuv-feature">
          <span className="miuv-section-badge" data-size="sm" style={{ "--badge-color": "var(--miuv-blue)" } as React.CSSProperties}>
            <QrCodeIcon size={18} />
          </span>
          <div>
            <p className="miuv-feature-title">Credencial con QR</p>
            <p className="miuv-feature-desc">Foto y código que publica MiUV</p>
          </div>
        </div>
        <div className="miuv-feature">
          <span className="miuv-section-badge" data-size="sm" style={{ "--badge-color": "var(--miuv-teal)" } as React.CSSProperties}>
            <Icon name="today" size={18} />
          </span>
          <div>
            <p className="miuv-feature-title">Horario</p>
            <p className="miuv-feature-desc">Tus clases por día, con salón y docente</p>
          </div>
        </div>
        <div className="miuv-feature">
          <span className="miuv-section-badge" data-size="sm" style={{ "--badge-color": "var(--miuv-indigo)" } as React.CSSProperties}>
            <SealCheckIcon size={18} />
          </span>
          <div>
            <p className="miuv-feature-title">Calificaciones (kárdex)</p>
            <p className="miuv-feature-desc">Calificaciones del kárdex por periodo</p>
          </div>
        </div>
        <div className="miuv-feature">
          <span className="miuv-section-badge" data-size="sm" style={{ "--badge-color": "var(--miuv-green)" } as React.CSSProperties}>
            <PieChartIcon size={18} />
          </span>
          <div>
            <p className="miuv-feature-title">Avance de créditos</p>
            <p className="miuv-feature-desc">Créditos obtenidos y los que faltan</p>
          </div>
        </div>
        <div className="miuv-feature">
          <span className="miuv-section-badge" data-size="sm" style={{ "--badge-color": "var(--miuv-purple)" } as React.CSSProperties}>
            <Icon name="exam" size={18} />
          </span>
          <div>
            <p className="miuv-feature-title">Exámenes</p>
            <p className="miuv-feature-desc">Fechas de ordinario y extraordinario</p>
          </div>
        </div>
      </div>
    </Card>
  )
}

export function MiUVScreen() {
  const state = useMiUV()
  const nav = useNav()
  const [now, setNow] = useState(() => Date.now())
  const [signInOpen, setSignInOpen] = useState(false)

  useEffect(() => {
    void miuv.refreshIfStale()
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [state.account])

  const dialogOpen = signInOpen && state.needsPassword
  const snapshot = state.snapshot

  const menu = (
    <Menu
      onAction={(value) => {
        if (value === "refresh") {
          if (state.needsPassword && snapshot) setSignInOpen(true)
          else void miuv.refresh()
        } else if (value === "switch") {
          miuv.switchAccount()
          if (snapshot) setSignInOpen(true)
        }
      }}
    >
      <MenuTrigger aria-label="Opciones de MiUV" className="miuv-icon-trigger">
        <Icon name="more" />
      </MenuTrigger>
      <MenuContent className="miuv-menu-content" align="end">
        <MenuItem value="refresh" className="miuv-menu-item" disabled={state.loading}>
          Actualizar
        </MenuItem>
        <MenuItem value="switch" className="miuv-menu-item">
          Usar otra cuenta de MiUV
        </MenuItem>
      </MenuContent>
    </Menu>
  )

  return (
    <Screen
      title="MiUV"
      large
      actions={<><ProfileButton onClick={() => nav.push({ screen: "profile" })} />{menu}</>}
    >
      {snapshot ? (
        <>
          <p className="miuv-updated">
            {state.loading ? "Consultando MiUV…" : `Actualizado ${relative(snapshot.updated, now)}`}
          </p>

          {state.needsPassword ? (
            <Card tone="warning">
              <div className="miuv-banner">
                <div className="miuv-banner-head">
                  <KeyIcon size={20} />
                  <div>
                    <p className="miuv-banner-title">Vuelve a entrar en MiUV para actualizar</p>
                    {state.error && <p className="miuv-banner-detail">{state.error}</p>}
                  </div>
                </div>
                <Button className="secondary-button" onClick={() => setSignInOpen(true)}>
                  Volver a entrar
                </Button>
              </div>
            </Card>
          ) : (
            state.error &&
            !state.loading && <ErrorNote message={state.error} onRetry={() => void miuv.refresh()} />
          )}

          {snapshot.card && (
            <Button
              className="miuv-card-summary"
              aria-label={`Credencial UV de ${snapshot.card.name}, matrícula ${snapshot.card.enrollment}. Mostrar foto y QR`}
              onClick={() => nav.push({ screen: "miuvCredential" })}
            >
              <CredentialWaves />
              <span className="miuv-photo" style={{ width: 56, height: 72 }} aria-hidden="true">
                {snapshot.card.photo ? (
                  <img src={snapshot.card.photo} alt="" />
                ) : (
                  <Icon name="person" size={28} />
                )}
              </span>
              <span className="miuv-card-info">
                <span className="miuv-card-kicker">Credencial UV</span>
                <span className="miuv-card-name">{snapshot.card.name}</span>
                <span className="miuv-card-enrollment">{snapshot.card.enrollment}</span>
                <span className="miuv-card-hint">Mostrar foto y QR</span>
              </span>
              <UVMonogram width={48} height={42} />
            </Button>
          )}

          <div className="miuv-rows">
            <List>
              <Row
                leading={
                  <span className="miuv-section-badge" style={{ "--badge-color": "var(--miuv-teal)" } as React.CSSProperties}>
                    <Icon name="today" size={20} />
                  </span>
                }
                title="Horario"
                subtitle={` ${scheduleSummary(snapshot, now)}`}
                onPress={() => nav.push({ screen: "miuvSchedule" })}
              />
              <Row
                leading={
                  <span className="miuv-section-badge" style={{ "--badge-color": "var(--miuv-indigo)" } as React.CSSProperties}>
                    <SealCheckIcon size={20} />
                  </span>
                }
                title="Calificaciones"
                subtitle={` ${gradesSummary(snapshot)}`}
                onPress={() => nav.push({ screen: "miuvGrades" })}
              />
              <Row
                leading={
                  <span className="miuv-section-badge" style={{ "--badge-color": "var(--miuv-green)" } as React.CSSProperties}>
                    <PieChartIcon size={20} />
                  </span>
                }
                title="Avance de la carrera"
                subtitle={` ${progressSummary(snapshot)}`}
                onPress={() => nav.push({ screen: "miuvProgress" })}
              />
              <Row
                leading={
                  <span className="miuv-section-badge" style={{ "--badge-color": "var(--miuv-purple)" } as React.CSSProperties}>
                    <Icon name="exam" size={20} />
                  </span>
                }
                title="Exámenes"
                subtitle={` ${examsSummary(snapshot, now)}`}
                onPress={() => nav.push({ screen: "miuvExams" })}
              />
            </List>
          </div>

          <p className="miuv-disclaimer">MiUV indica que estos datos son informativos y no oficiales.</p>
        </>
      ) : state.needsPassword ? (
        <>
          <div className="miuv-welcome-head">
            <span className="miuv-section-badge" data-size="lg" style={{ "--badge-color": "#0a3d8c" } as React.CSSProperties}>
              <GraduationCapIcon size={26} />
            </span>
            <div>
              <h2>Conecta MiUV</h2>
              <p>Consulta tu horario, credencial y trayectoria escolar del portal de la UV.</p>
            </div>
          </div>
          <Card>
            <MiUVSignInForm prefill />
          </Card>
          <FeatureOverview />
        </>
      ) : state.error && !state.loading ? (
        <>
          <ErrorNote message={state.error} onRetry={() => void miuv.refresh()} />
          <FeatureOverview />
        </>
      ) : (
        <Loading label="Consultando MiUV…" />
      )}

      <Dialog open={dialogOpen} onOpenChange={setSignInOpen}>
        <DialogBackdrop className="miuv-dialog-backdrop" />
        <DialogContent className="miuv-dialog-content">
          <div className="miuv-dialog-head">
            <DialogTitle>Entrar a MiUV</DialogTitle>
            <DialogClose aria-label="Cerrar" className="icon-button">
              <Icon name="close" />
            </DialogClose>
          </div>
          <DialogDescription className="miuv-dialog-desc">
            Escribe los datos de tu cuenta institucional para actualizar MiUV.
          </DialogDescription>
          <MiUVSignInForm prefill={false} onSuccess={() => setSignInOpen(false)} />
        </DialogContent>
      </Dialog>
    </Screen>
  )
}
