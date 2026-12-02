import { useEffect, useMemo, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { formatFileSize } from "@ui-sdk/react/file-input"
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input"
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from "@ui-sdk/react/select"
import { useNav, type ScreenProps } from "../../app/nav"
import { courseTitle, fold, type Activity, type Course } from "../../core/models"
import { share, useShare } from "../../core/share"
import { campus, decorate, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card, CourseLabel, Empty, ErrorNote, List, Loading, Row, Screen, Section } from "../../ui/kit"
import { CardTitle } from "./ActivityScreen"
import { byDeadline, chip, compact, isOpen } from "./logic"
import { useNow } from "./useNow"
import "../search/search.css"
import "./activities.css"

const ALL = "all"

export function ShareScreen({ params }: ScreenProps) {
  const nav = useNav()
  const state = useCampus()
  const now = useNow()
  const batch = share.batch(params.batch)
  useShare()
  const [query, setQuery] = useState("")
  const [courseID, setCourseID] = useState<string>(ALL)

  useEffect(() => {
    if (batch) share.markOpened(batch.id)
  }, [batch])

  const courses = useMemo(() => decorate(state), [state])
  const byID = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses])
  const current = useMemo(() => courses.filter((c) => c.current), [courses])

  const sections = useMemo(() => {
    const words = fold(query.trim()).split(/\s+/).filter(Boolean)
    const currentIDs = new Set(current.map((c) => c.id))
    const candidates = state.activities
      .filter((a) => {
        if (courseID !== ALL) {
          if (a.courseID !== courseID) return false
        } else if (!words.length && !currentIDs.has(a.courseID) && !isOpen(a, now)) {
          // Without a search, current courses (and anything still open) come first, like iOS.
          return false
        }
        if (!words.length) return true
        const course = byID.get(a.courseID)
        const haystack = fold(`${a.title} ${course ? courseTitle(course) : ""}`)
        return words.every((w) => haystack.includes(w))
      })
      .sort(byDeadline)
    return {
      pending: candidates.filter((a) => isOpen(a, now) && !a.submitted),
      submitted: candidates.filter((a) => isOpen(a, now) && a.submitted),
      unavailable: candidates.filter((a) => !isOpen(a, now)),
      searching: words.length > 0,
    }
  }, [state.activities, query, courseID, current, byID, now])

  const leave = () => {
    share.discard(batch?.id)
    nav.pop()
  }

  if (!batch) {
    return (
      <Screen title="Compartir en Eminus">
        <Empty
          icon="file"
          title="No hay archivos por compartir"
          text="Comparte un archivo desde otra app y elige Eminus para entregarlo."
          action={
            <Button className="secondary-button" onClick={() => nav.pop()}>
              Volver
            </Button>
          }
        />
      </Screen>
    )
  }

  const valid = batch.files.filter((f) => !f.oversized)
  const oversized = batch.files.length - valid.length
  const canChoose = valid.length > 0
  const filtered = courseID !== ALL || sections.searching
  const noneOpen = !sections.pending.length && !sections.submitted.length
  const choose = (activity: Activity) => nav.push({ screen: "delivery", params: { id: activity.id, share: batch.id } })

  return (
    <Screen
      title="Compartir en Eminus"
      onRefresh={!state.demo ? () => campus.refresh() : undefined}
      actions={
        <Button className="link-button" onClick={leave}>
          Cancelar
        </Button>
      }
    >
      <Card>
        <CardTitle icon="upload" count={batch.files.length > 1 ? batch.files.length : undefined}>
          {batch.files.length === 1 ? "Archivo por compartir" : "Archivos por compartir"}
        </CardTitle>
        <p className="muted fine">Elige la actividad para entregarlo o guardarlo como borrador.</p>
        <List>
          {batch.files.map((f) => (
            <Row
              key={f.id}
              leading={<Icon name="file" />}
              title={f.name}
              subtitle={
                f.oversized
                  ? `${formatFileSize(f.size ?? 0)} · Supera 25 MB`
                  : f.size != null
                    ? formatFileSize(f.size)
                    : undefined
              }
              trailing={
                batch.files.length > 1 || f.oversized ? (
                  <Button className="icon-button" aria-label={`Quitar ${f.name}`} onClick={() => share.removeFile(f.id)}>
                    <Icon name="close" size={18} />
                  </Button>
                ) : undefined
              }
            />
          ))}
        </List>
        {oversized > 0 && (
          <div className="banner" data-tone="warning" role="status">
            <Icon name="alert" size={20} />
            <div>
              <strong>{oversized === 1 ? "1 archivo supera el límite de 25 MB" : `${oversized} archivos superan el límite de 25 MB`}</strong>
              <p>{canChoose ? "Los archivos que superan 25 MB no se adjuntarán." : "Eminus solo acepta archivos de hasta 25 MB por adjunto."}</p>
            </div>
          </div>
        )}
      </Card>

      <InputGroup className="search-bar">
        <Icon name="search" size={18} />
        <Input type="search" aria-label="Buscar curso o actividad" placeholder="Buscar curso o actividad" value={query} onValueChange={setQuery} />
        <InputClear aria-label="Limpiar búsqueda">
          <Icon name="close" size={16} />
        </InputClear>
      </InputGroup>

      {current.length > 1 && (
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
              {current.map((c) => (
                <SelectItem key={c.id} value={c.id} label={courseTitle(c)}>
                  {courseTitle(c)}
                  <SelectItemIndicator />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      {state.loading && !state.loaded ? (
        <Loading label="Cargando tus actividades" />
      ) : !state.courses.length ? (
        <Empty
          icon="alert"
          title="No pudimos cargar tus actividades"
          text={state.error ?? "Actualiza para elegir dónde entregar el archivo."}
          action={
            <Button className="secondary-button" onClick={() => campus.refresh()}>
              Actualizar
            </Button>
          }
        />
      ) : (
        <>
          {state.error && <ErrorNote message={state.error} onRetry={() => void campus.refresh()} />}
          {sections.pending.length > 0 && (
            <Choices title="Pendientes por entregar" activities={sections.pending} byID={byID} now={now} onChoose={canChoose ? choose : undefined} />
          )}
          {sections.submitted.length > 0 && (
            <Choices title="Entregadas (aún abiertas)" activities={sections.submitted} byID={byID} now={now} onChoose={canChoose ? choose : undefined} />
          )}
          {noneOpen && (
            <Empty
              icon={filtered ? "search" : "check"}
              title={filtered ? "Sin actividades disponibles" : "No hay entregas abiertas ahora"}
              text={filtered ? "Prueba con otro curso o término de búsqueda." : "Todas tus actividades actuales están cerradas o aún no abren."}
              action={
                courseID !== ALL ? (
                  <Button className="secondary-button" onClick={() => setCourseID(ALL)}>
                    Ver todos los cursos
                  </Button>
                ) : undefined
              }
            />
          )}
          {sections.unavailable.length > 0 && (sections.searching || noneOpen) && (
            <Choices title="Cerradas o por abrir" activities={sections.unavailable.slice(0, 20)} byID={byID} now={now} />
          )}
        </>
      )}
    </Screen>
  )
}

function Choices({
  title,
  activities,
  byID,
  now,
  onChoose,
}: {
  title: string
  activities: Activity[]
  byID: Map<string, Course>
  now: number
  onChoose?: (activity: Activity) => void
}) {
  return (
    <Section title={title} action={<span className="section-count">{activities.length}</span>}>
      <List>
        {activities.map((a) => {
          const open = isOpen(a, now)
          const notOpened = a.startsAt != null && a.startsAt > now
          return (
            <Row
              key={a.id}
              title={a.title}
              subtitle={<CourseLabel course={byID.get(a.courseID)} />}
              trailing={
                open ? (
                  <Badge tone={a.submitted ? "success" : "neutral"}>{a.submitted ? "Entregada" : chip(a, now)}</Badge>
                ) : (
                  <Badge>{notOpened && a.startsAt != null ? `Abre el ${compact(a.startsAt)}` : "Entrega cerrada"}</Badge>
                )
              }
              onPress={open && onChoose ? () => onChoose(a) : undefined}
            />
          )
        })}
      </List>
    </Section>
  )
}
