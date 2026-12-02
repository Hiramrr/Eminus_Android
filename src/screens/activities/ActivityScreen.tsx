import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { useNav, type ScreenProps } from "../../app/nav"
import type { Delivery } from "../../core/api"
import { courseColor, courseIcon, courseTitle, type Activity, type ActivityContent } from "../../core/models"
import { plainText } from "../../core/richtext"
import { campus, decorate, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card, Empty, ErrorNote, FileList, List, Loading, RichText, Row, Screen } from "../../ui/kit"
import { demoAttachmentNames, demoContent, demoDelivery } from "./demo"
import { chip, compact, deliveryWindow, fullDate, gradeText, remaining, status, statusTitle, statusTone, type Status } from "./logic"
import { toggleArchived, toggleReady } from "./marks"
import { useNow } from "./useNow"
import "./activities.css"

export function ActivityScreen({ params }: ScreenProps) {
  const state = useCampus()
  const nav = useNav()
  const now = useNow()
  const activity = state.activities.find((a) => a.id === params.id)
  const course = useMemo(() => decorate(state).find((c) => c.id === activity?.courseID), [state, activity?.courseID])
  const [content, setContent] = useState<ActivityContent>()
  const [delivery, setDelivery] = useState<Delivery>()
  const [failure, setFailure] = useState<string>()

  const courseID = activity?.courseID
  const remoteID = activity?.remoteID
  const load = useCallback(async () => {
    if (!courseID || !remoteID) return
    const current = campus.state.activities.find((a) => a.courseID === courseID && a.remoteID === remoteID)
    if (campus.state.demo || !campus.api) {
      setContent(demoContent)
      if (current) setDelivery(demoDelivery(current))
      return
    }
    const api = campus.api
    const ref = { courseID, remoteID }
    setFailure(undefined)
    const [c, d] = await Promise.allSettled([api.activityContent(ref), api.delivery(ref)])
    if (c.status === "fulfilled") setContent(c.value)
    else setFailure(c.reason instanceof Error ? c.reason.message : "No se pudo consultar Eminus.")
    if (d.status === "fulfilled") setDelivery(d.value)
  }, [courseID, remoteID])

  useEffect(() => {
    void load()
  }, [load])

  if (!activity) {
    return (
      <Screen title="Actividad">
        {state.loading && !state.loaded ? (
          <Loading label="Buscando actividad" />
        ) : (
          <Empty icon="checklist" title="Actividad no disponible" text="Ya no aparece en Eminus." />
        )}
      </Screen>
    )
  }

  const s = status(activity, delivery, now)
  const submitted = activity.submitted || delivery?.submitted === true
  const grade = activity.grade ?? delivery?.grade
  const ready = state.ready.includes(activity.id)
  const archived = state.archived.includes(activity.id)
  const feedback = plainText(delivery?.feedback ?? "").trim()
  const myText = plainText(delivery?.text ?? "").trim()
  const savedFiles = delivery?.files ?? []
  const reviewFiles = delivery?.reviewFiles ?? []
  const hasDelivery = grade != null || !!feedback || s === "draft" || s === "submitted" || savedFiles.length > 0 || !!myText
  const win = deliveryWindow(activity, s, now)

  const deliveryCard = hasDelivery && (
    <DeliveryCard
      activity={activity}
      status={s}
      grade={grade}
      delivery={delivery}
      hasText={!!myText}
      hasFeedback={!!feedback}
      now={now}
    />
  )

  return (
    <Screen
      title="Actividad"
      onRefresh={async () => {
        await campus.refresh()
        await load()
      }}
    >
      <div
        className="activity-hero"
        style={{ "--mark": course ? courseColor(course) : "var(--accent)" } as React.CSSProperties}
      >
        {course && (
          <span className="activity-hero-watermark" aria-hidden="true">
            <Icon name={courseIcon(course)} size={120} strokeWidth={1.5} />
          </span>
        )}
        {course && (
          <button
            type="button"
            className="activity-hero-course"
            onClick={() => nav.push({ screen: "course", params: { courseID: course.id } })}
          >
            <Icon name={courseIcon(course)} size={15} />
            <span>{courseTitle(course)}</span>
            <Icon name="chevron" size={14} />
          </button>
        )}
        <h2 className="detail-title">{activity.title}</h2>
        <div className="badges">
          <span className="hero-pill" data-tone={statusTone[s]}>
            {statusTitle[s]}
          </span>
          {ready && !submitted && <span className="hero-pill">Lista para enviar</span>}
          {archived && <span className="hero-pill">Archivada</span>}
        </div>
        <div className="detail-strip">
          <span className="detail-strip-main">
            <Icon name={grade != null ? "star" : submitted ? "checkCircle" : "clock"} size={17} />
            {headline(activity, submitted, grade, now)}
          </span>
          {grade != null && activity.deadline != null ? (
            <span className="detail-strip-sub">{compact(activity.deadline)}</span>
          ) : activity.deadline != null && grade == null ? (
            <span className="detail-strip-sub">{chip(activity, now)}</span>
          ) : null}
        </div>
      </div>

      {(grade != null || !!feedback) && deliveryCard}

      <Card>
        <CardTitle icon="alignLeft">Instrucciones</CardTitle>
        {content ? (
          <RichText html={content.description} empty="La actividad no tiene instrucciones escritas." />
        ) : failure ? (
          <ErrorNote message={`No pudimos cargar las instrucciones. ${failure}`} onRetry={() => void load()} />
        ) : (
          <Loading label="Cargando instrucciones" />
        )}
      </Card>

      {content && (content.attachments.length > 0 || state.demo) && (
        <Card>
          <CardTitle icon="paperclip" count={state.demo ? demoAttachmentNames.length : content.attachments.length}>
            Archivos de apoyo
          </CardTitle>
          {state.demo ? (
            <>
              <List>
                {demoAttachmentNames.map((name) => (
                  <Row key={name} leading={<Icon name="file" />} title={name} />
                ))}
              </List>
              <p className="muted fine">Las descargas no están disponibles en el modo de ejemplo.</p>
            </>
          ) : (
            <FileList files={content.attachments} />
          )}
        </Card>
      )}

      {grade == null && !feedback && deliveryCard}

      {reviewFiles.length > 0 && (
        <Card>
          <CardTitle icon="file" count={reviewFiles.length}>
            Archivos de revisión
          </CardTitle>
          <FileList files={reviewFiles} />
        </Card>
      )}

      <Card>
        <CardTitle icon="today">Fechas y valor</CardTitle>
        <dl className="info-lines">
          <InfoLine
            title="Fecha límite"
            value={activity.deadline != null ? fullDate(activity.deadline) : "Sin fecha límite"}
            tone={activity.deadline != null && !submitted && activity.deadline < now ? "danger" : undefined}
          />
          {activity.startsAt != null && <InfoLine title="Disponible desde" value={fullDate(activity.startsAt)} />}
          {activity.submittedAt != null && <InfoLine title="Entregada el" value={fullDate(activity.submittedAt)} tone="success" />}
          {activity.reviewedAt != null && <InfoLine title="Revisada el" value={fullDate(activity.reviewedAt)} />}
          {activity.maximumGrade != null && activity.maximumGrade > 0 && (
            <InfoLine title="Valor" value={`${gradeText(activity.maximumGrade)} ${activity.maximumGrade === 1 ? "punto" : "puntos"}`} />
          )}
        </dl>
      </Card>

      <div className="detail-actions">
        {!submitted && (
          <Button className="secondary-button" onClick={() => toggleReady(activity)}>
            {ready ? "Quitar de listas" : "Marcar lista para enviar"}
          </Button>
        )}
        <Button className="secondary-button" onClick={() => toggleArchived(activity)}>
          {archived ? "Desarchivar" : "Archivar"}
        </Button>
      </div>

      {(win.visible || win.note) && (
        <div className="delivery-bar">
          {win.note && <p className="delivery-note">{win.note}</p>}
          {win.visible && (
            <Button
              className={win.prominent ? "primary-button" : "secondary-button"}
              onClick={() => nav.push({ screen: "delivery", params: { id: activity.id } })}
            >
              <Icon name="upload" size={20} />
              {win.title}
            </Button>
          )}
        </div>
      )}
    </Screen>
  )
}

function headline(activity: Activity, submitted: boolean, grade: number | undefined, now: number) {
  if (submitted || grade != null) return activity.submittedAt != null ? `Entregada el ${compact(activity.submittedAt)}` : "Entrega registrada"
  if (activity.deadline == null) return "Sin fecha límite"
  if (activity.deadline > now) return remaining(activity.deadline, now)
  return "El plazo terminó"
}

function DeliveryCard({
  activity,
  status: s,
  grade,
  delivery,
  hasText,
  hasFeedback,
  now,
}: {
  activity: Activity
  status: Status
  grade?: number
  delivery?: Delivery
  hasText: boolean
  hasFeedback: boolean
  now: number
}) {
  const files = delivery?.files ?? []
  return (
    <Card tone={s === "overdue" ? "danger" : s === "draft" ? "warning" : undefined}>
      <div className="delivery-head">
        {grade != null ? (
          <span className="grade-mark" aria-hidden>
            {gradeText(grade)}
          </span>
        ) : (
          <span className="status-mark" data-tone={statusTone[s]} aria-hidden>
            <Icon name={s === "submitted" ? "check" : s === "overdue" ? "alert" : "file"} />
          </span>
        )}
        <div className="delivery-head-text">
          {grade != null && <span className="eyebrow">Calificación</span>}
          <strong>{deliveryHeadline(s, grade, activity.maximumGrade)}</strong>
          <span className="muted">{deliverySummary(activity, s, files.length, now)}</span>
        </div>
      </div>
      {hasFeedback && (
        <div className="delivery-block">
          <h3 className="block-title">Retroalimentación del docente</h3>
          <RichText html={delivery!.feedback} />
        </div>
      )}
      {hasText && (
        <div className="delivery-block">
          <h3 className="block-title">Tu entrega</h3>
          <RichText html={delivery!.text} />
        </div>
      )}
      {files.length > 0 && (
        <div className="delivery-block">
          <h3 className="block-title">{files.length === 1 ? "1 archivo en tu entrega" : `${files.length} archivos en tu entrega`}</h3>
          <FileList files={files} />
        </div>
      )}
    </Card>
  )
}

function deliveryHeadline(s: Status, grade: number | undefined, maximum?: number) {
  if (grade != null) {
    if (!maximum || maximum === 10) return `${gradeText(grade, maximum)} de 10`
    return `${gradeText(grade, maximum)} ${maximum === 1 ? "punto" : "puntos"}`
  }
  switch (s) {
    case "draft":
      return "Tienes un borrador guardado"
    case "submitted":
      return "Entrega enviada"
    case "graded":
      return "Actividad calificada"
    case "overdue":
      return "Entrega vencida"
    default:
      return "Entrega pendiente"
  }
}

function deliverySummary(activity: Activity, s: Status, files: number, now: number) {
  switch (s) {
    case "graded":
      if (activity.reviewedAt != null) return `Revisada el ${compact(activity.reviewedAt)}.`
      if (activity.submittedAt != null) return `Entregada el ${compact(activity.submittedAt)}.`
      return "Tu docente registró esta calificación en Eminus."
    case "submitted":
      return activity.submittedAt != null
        ? `Registrada el ${compact(activity.submittedAt)}. En espera de calificación.`
        : "Registrada en Eminus. Aún sin calificación."
    case "draft":
      return files > 0
        ? `Falta enviar tu borrador con ${files} ${files === 1 ? "archivo" : "archivos"}.`
        : "Solo está guardada como borrador. Envía antes de la fecha límite."
    case "overdue":
      return "El plazo de entrega terminó. Puedes consultar tu borrador."
    default:
      return activity.startsAt != null && activity.startsAt > now ? `Abre el ${fullDate(activity.startsAt)}.` : "Aún no has enviado esta actividad en Eminus."
  }
}

export function CardTitle({ icon, count, children }: { icon: string; count?: number; children: ReactNode }) {
  return (
    <div className="card-title">
      <span className="card-title-icon">
        <Icon name={icon} size={18} />
      </span>
      <h2>{children}</h2>
      {count != null && <Badge>{count}</Badge>}
    </div>
  )
}

function InfoLine({ title, value, tone }: { title: string; value: string; tone?: "danger" | "success" }) {
  return (
    <div className="info-line" data-tone={tone}>
      <dt>{title}</dt>
      <dd>{value}</dd>
    </div>
  )
}
