import type { ScreenProps } from "../../app/nav"
import { formatDateTime } from "../../core/format"
import { links, plainText } from "../../core/richtext"
import { useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card, ProgressBar, RichText, Section } from "../../ui/kit"
import { exam, examStatus, fraction, isMeeting, joinTitle, resource, tracking, type ExamInfo, type Resource, type Tracking } from "./resources"
import { sampleExams, sampleLounges, sampleTracking } from "./samples"
import { api, CoursePage, Files, Heading, LinkRow, LoadState, ResourceText, useCourse, useLoad } from "./shared"

function Meta({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <span className="course-meta">
      <Icon name={icon} size={16} />
      {children}
    </span>
  )
}

function ExamCard({ info }: { info: ExamInfo }) {
  const status = examStatus(info)
  return (
    <Card>
      <Heading icon="exam" title={plainText(info.title) || info.title} />
      <div>
        <Badge tone={status.tone}>{status.title}</Badge>
      </div>
      <div className="course-meta-list">
        {info.startLabel && <Meta icon="today">{`Inicio: ${info.startLabel}`}</Meta>}
        {info.endLabel && <Meta icon="clock">{`Cierre: ${info.endLabel}`}</Meta>}
        {info.duration && <Meta icon="clock">{`Duración: ${info.duration}`}</Meta>}
        {info.grade && <Meta icon="check">{info.grade}</Meta>}
      </div>
      {(plainText(info.description) || info.link) && <ResourceText html={info.description} link={info.link} />}
      <Files files={info.files} />
    </Card>
  )
}

export function CourseExamsScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const course = useCourse(courseID)
  const demo = useCampus().demo
  const load = useLoad<ExamInfo[]>(async () => (demo ? sampleExams() : (await api().exams(courseID)).map(exam)), [demo, courseID])
  return (
    <CoursePage course={course} title="Exámenes" onRefresh={load.reload}>
      <LoadState load={load} isEmpty={(v) => !v.length} empty={{ icon: "exam", title: "Sin exámenes" }} label="Cargando exámenes…">
        {(items) => (
          <>
            {items.map((info) => (
              <ExamCard key={info.id} info={info} />
            ))}
            <p className="course-note">Por ahora los exámenes se responden en eminus.uv.mx.</p>
          </>
        )}
      </LoadState>
    </CoursePage>
  )
}

function Progress({ title, value }: { title: string; value: string }) {
  const ratio = fraction(value)
  return (
    <div className="course-progress">
      <div className="course-progress-label">
        <strong>{title}</strong>
        <span>{value || "Sin datos"}</span>
      </div>
      {ratio != null && <ProgressBar value={ratio} label={title} />}
    </div>
  )
}

export function CourseTrackingScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const course = useCourse(courseID)
  const state = useCampus()
  const load = useLoad<Tracking>(
    async () => (state.demo ? sampleTracking() : tracking(await api().tracking(courseID, state.account))),
    [state.demo, courseID, state.account],
  )
  return (
    <CoursePage course={course} title="Seguimiento" onRefresh={load.reload}>
      <LoadState
        load={load}
        isEmpty={(v) => v.resources === "Sin datos" && v.points === "Sin datos" && v.groups.every((g) => !g.items.length)}
        empty={{ icon: "chart", title: "Sin seguimiento" }}
        label="Cargando seguimiento…"
      >
        {(data) => (
          <>
            <Card>
              <Heading icon="chart" title="Mi avance" />
              <Progress title="Recursos consultados" value={data.resources} />
              <Progress title="Puntos registrados" value={data.points} />
            </Card>
            {data.groups
              .filter((g) => g.items.length)
              .map((group) => (
                <Section key={group.key} title={`${group.title} · ${group.items.length}`}>
                  <Card>
                    {group.items.map((item) => (
                      <div key={item.id} className="course-track-item">
                        <span className="course-track-mark" data-done={item.done || undefined} role="img" aria-label={item.done ? "Realizado" : "Sin realizar"}>
                          <Icon name={item.done ? "check" : "clock"} size={16} />
                        </span>
                        <div className="course-track-text">
                          <strong>{plainText(item.title) || item.title}</strong>
                          {item.detail && <span className="muted">{item.detail}</span>}
                          <ResourceText html={item.text} link={item.link} />
                          <Files files={item.files} title={null} />
                        </div>
                      </div>
                    ))}
                  </Card>
                </Section>
              ))}
          </>
        )}
      </LoadState>
    </CoursePage>
  )
}

function MeetingCard({ meeting }: { meeting: Resource }) {
  const all = links(meeting.text)
  const url = meeting.link ?? all.find((l) => isMeeting(l.href))?.href
  const extra = all.filter((l) => l.href !== url)
  return (
    <Card>
      <Heading icon="video" title={plainText(meeting.title) || meeting.title} />
      {meeting.date != null ? (
        <Meta icon="today">{formatDateTime(meeting.date)}</Meta>
      ) : (
        meeting.subtitle && <Meta icon="today">{meeting.subtitle}</Meta>
      )}
      {url ? <LinkRow href={url} title={joinTitle(url)} /> : <p className="muted">Enlace de reunión no disponible</p>}
      {meeting.text && <RichText html={meeting.text} />}
      {extra.map((l) => (
        <LinkRow key={l.href} href={l.href} title={l.text} />
      ))}
      <Files files={meeting.files} />
    </Card>
  )
}

export function CourseLoungeScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const course = useCourse(courseID)
  const demo = useCampus().demo
  const load = useLoad<Resource[]>(
    async () => (demo ? sampleLounges() : (await api().lounges(courseID)).map((row, i) => resource(row, `Sala ${i + 1}`))),
    [demo, courseID],
  )
  return (
    <CoursePage course={course} title="Sala" onRefresh={load.reload}>
      <LoadState load={load} isEmpty={(v) => !v.length} empty={{ icon: "video", title: "Sin reuniones" }} label="Cargando reuniones…">
        {(items) => items.map((m, i) => <MeetingCard key={`${m.id}-${i}`} meeting={m} />)}
      </LoadState>
    </CoursePage>
  )
}
