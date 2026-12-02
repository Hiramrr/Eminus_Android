import { useState } from "react"
import { useNav, type ScreenProps } from "../../app/nav"
import { fullName } from "../../core/api"
import { displayName, identifier, str, titleCase } from "../../core/models"
import { plainText } from "../../core/richtext"
import { campus, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Card, List, Row, Section } from "../../ui/kit"
import { messageDetail, plural, recent, resource, type Resource } from "./resources"
import { sampleMessages, samplePost } from "./samples"
import { api, Composer, CoursePage, LoadState, memo, Post, useCourse, useLoad } from "./shared"

const messageKey = (id: string) => `message:${id}`

export function CourseMessagesScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const course = useCourse(courseID)
  const demo = useCampus().demo
  const nav = useNav()
  const teacher = course?.teacher ? displayName(course.teacher.split(",")[0]) : "Mariana Hernández"
  const load = useLoad<Resource[]>(
    async () => (demo ? sampleMessages(teacher) : (await api().messages(courseID)).map((row, i) => resource(row, `Mensaje ${i + 1}`))),
    [demo, courseID],
  )
  return (
    <CoursePage course={course} title="Mensajes" onRefresh={load.reload}>
      <LoadState load={load} isEmpty={(v) => !v.length} empty={{ icon: "mail", title: "Sin mensajes" }} label="Cargando mensajes…">
        {(items) => {
          const unread = items.filter((m) => m.unread).length
          return (
            <Section title={unread ? `Bandeja · ${unread} sin leer` : "Bandeja"}>
              <List>
                {items.map((item) => {
                  const preview = plainText(item.text)
                  const meta = [item.author || "Remitente sin identificar", item.date != null ? recent(item.date) : ""].filter(Boolean).join(" · ")
                  return (
                    <Row
                      key={item.id}
                      leading={
                        <span className="course-unread" data-unread={item.unread || undefined} aria-label={item.unread ? "Sin leer" : undefined}>
                          <Icon name="mail" />
                        </span>
                      }
                      title={<span data-unread={item.unread || undefined} className="course-message-title">{plainText(item.title) || item.title}</span>}
                      subtitle={meta}
                      detail={
                        preview || item.files.length ? (
                          <span className="course-clamp">
                            {[preview, item.files.length ? plural(item.files.length, "adjunto", "adjuntos") : ""].filter(Boolean).join(" · ")}
                          </span>
                        ) : undefined
                      }
                      onPress={() => {
                        memo.set(messageKey(item.id), item)
                        nav.push({ screen: "courseMessage", params: { courseID, messageID: item.id } })
                      }}
                    />
                  )
                })}
              </List>
            </Section>
          )
        }}
      </LoadState>
    </CoursePage>
  )
}

export function recipientName(recipient: Record<string, unknown> | undefined): string {
  if (!recipient) return ""
  return titleCase(fullName(recipient) || str(recipient.nombreCompleto))
}

export function CourseMessageScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const messageID = params.messageID ?? ""
  const course = useCourse(courseID)
  const state = useCampus()
  const demo = state.demo
  const known = memo.get(messageKey(messageID))
  const [local, setLocal] = useState<Resource[]>([])
  const load = useLoad<Resource>(async () => {
    if (demo) {
      if (!known) throw new Error("Este mensaje ya no está disponible.")
      return known
    }
    if (!identifier(messageID)) throw new Error("Este mensaje ya no está disponible.")
    const item = messageDetail(await api().message(messageID), state.account)
    if (item.title === "Mensaje" && known) item.title = known.title
    item.author ??= known?.author
    item.date ??= known?.date
    return item
  }, [demo, messageID])

  const item = load.value ?? known
  const responses = [...(item?.responses ?? []), ...local]
  const canReply = !!load.value?.replyTo
  const to = demo ? (item?.author ?? "") : recipientName(load.value?.replyTo) || "Destinatario"

  const send = async (text: string) => {
    if (demo) {
      setLocal((l) => [...l, { ...samplePost(text), title: "Respuesta" }])
      campus.notify("Respuesta enviada.", "success")
      return
    }
    const original = load.value
    if (!original?.replyTo) throw new Error("No se encontró a quién responder.")
    await api().reply({ asunto: original.title, idMensaje: original.id }, original.replyTo, text)
    campus.notify("Respuesta enviada.", "success")
    load.reload()
  }

  return (
    <CoursePage course={course} title="Mensaje" onRefresh={load.reload}>
      {item && (
        <Card>
          <h2 className="course-detail-title">{plainText(item.title) || item.title}</h2>
          <Post item={item} fallback="Remitente sin identificar" plain />
        </Card>
      )}
      <LoadState load={load} label="Cargando conversación…">
        {() =>
          responses.length > 0 && (
            <Section title={`Respuestas · ${responses.length}`}>
              <div className="course-replies">
                {responses.map((r, i) => (
                  <Post key={`${r.id}-${i}`} item={r} fallback="Respuesta" />
                ))}
              </div>
            </Section>
          )
        }
      </LoadState>
      {canReply && (
        <Composer label={`Responder a ${to}`} placeholder="Escribe tu respuesta…" action="Enviar respuesta" onSend={send} />
      )}
    </CoursePage>
  )
}
