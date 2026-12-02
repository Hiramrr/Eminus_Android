import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Textarea } from "@ui-sdk/react/textarea"
import { EminusError, type EminusAPI } from "../../core/api"
import { openExternal } from "../../core/files"
import { courseColor, courseTitle, type CampusFile, type Course } from "../../core/models"
import { links } from "../../core/richtext"
import { campus, decorate, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Card, Empty, ErrorNote, FileList, List, Loading, Person, RichText, Row, Screen } from "../../ui/kit"
import { errorText, recent, type Resource } from "./resources"

// Detail screens remount on push, so list screens leave the row they opened here.
export const memo = new Map<string, Resource>()

export function api(): EminusAPI {
  if (!campus.api) throw new EminusError("signedOut")
  return campus.api
}

export interface Load<T> {
  value?: T
  error?: string
  loading: boolean
  reload: () => void
}

export function useLoad<T>(fetch: () => Promise<T>, deps: unknown[]): Load<T> {
  const [state, setState] = useState<{ value?: T; error?: string; loading: boolean }>({ loading: true })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let alive = true
    setState((s) => ({ value: s.value, loading: true }))
    fetch().then(
      (value) => alive && setState({ value, loading: false }),
      (error: unknown) => alive && setState((s) => ({ value: s.value, error: errorText(error), loading: false })),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, revision])
  return { ...state, reload: () => setRevision((r) => r + 1) }
}

export function useCourse(courseID?: string): Course | undefined {
  const state = useCampus()
  return useMemo(() => decorate(state).find((c) => c.id === courseID), [state, courseID])
}

export function CoursePage({
  course,
  title,
  actions,
  onRefresh,
  children,
}: {
  course?: Course
  title: string
  actions?: ReactNode
  onRefresh?: () => void
  children: ReactNode
}) {
  const style = course ? ({ "--course": courseColor(course) } as CSSProperties) : undefined
  return (
    <div className="course-scope" style={style}>
      <Screen title={title} actions={actions} onRefresh={onRefresh}>
        {course ? (
          <>
            <p className="course-context">{courseTitle(course)}</p>
            {children}
          </>
        ) : (
          <Empty icon="book" title="Curso no disponible" text="Ya no aparece en tu lista de Eminus." />
        )}
      </Screen>
    </div>
  )
}

export function LoadState<T>({
  load,
  isEmpty,
  empty,
  label,
  children,
}: {
  load: Load<T>
  isEmpty?: (value: T) => boolean
  empty?: { icon?: string; title: string; text?: string }
  label?: string
  children: (value: T) => ReactNode
}) {
  return (
    <>
      {load.error && <ErrorNote message={load.error} onRetry={load.reload} />}
      {load.value === undefined ? (
        load.loading ? (
          <Loading label={label} />
        ) : null
      ) : isEmpty?.(load.value) && empty ? (
        !load.error && <Empty icon={empty.icon} title={empty.title} text={empty.text} />
      ) : (
        children(load.value)
      )}
    </>
  )
}

const demoFiles = "Las descargas no están disponibles en el modo de ejemplo."

export function Files({ files, title = "Archivos" }: { files: CampusFile[]; title?: string | null }) {
  const demo = useCampus().demo
  if (!files.length) return null
  return (
    <div className="course-files">
      {title && <h3 className="course-subheading">{title}</h3>}
      {demo ? (
        <>
          <List>
            {files.map((file) => (
              <Row
                key={file.url}
                leading={<Icon name="file" />}
                title={file.name}
                trailing={<Icon name="download" size={18} />}
                chevron={false}
                onPress={() => campus.notify(demoFiles, "info")}
              />
            ))}
          </List>
          <p className="course-note">{demoFiles}</p>
        </>
      ) : (
        <FileList files={files} />
      )}
    </div>
  )
}

export function LinkRow({ href, title, subtitle }: { href: string; title?: string; subtitle?: string }) {
  let host = href
  try {
    host = new URL(href).hostname.replace(/^www\./, "")
  } catch {
    /* keep the raw text */
  }
  return (
    <List>
      <Row
        leading={<Icon name="link" />}
        title={title ?? host}
        subtitle={subtitle ?? (title ? host : undefined)}
        trailing={<Icon name="external" size={18} />}
        chevron={false}
        onPress={() => openExternal(href)}
      />
    </List>
  )
}

export function ResourceText({ html, link }: { html: string; link?: string }) {
  const inText = useMemo(() => links(html).some((l) => l.href === link), [html, link])
  return (
    <>
      {html && <RichText html={html} />}
      {link && !inText && <LinkRow href={link} />}
    </>
  )
}

export function Heading({ icon, title, subtitle, eyebrow }: { icon: string; title: string; subtitle?: string; eyebrow?: string }) {
  return (
    <div className="course-heading">
      <span className="course-icon-badge" aria-hidden>
        <Icon name={icon} size={20} />
      </span>
      <div className="course-heading-text">
        {eyebrow && <span className="course-eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {subtitle && <span className="muted">{subtitle}</span>}
      </div>
    </div>
  )
}

export function Post({ item, fallback, plain }: { item: Resource; fallback: string; plain?: boolean }) {
  const name = item.author || fallback
  const body = (
    <>
      <div className="course-post-header">
        <Person name={name} size={36} />
        <div className="course-post-meta">
          <strong>{name}</strong>
          {item.date != null && <span className="muted">{recent(item.date)}</span>}
        </div>
      </div>
      <ResourceText html={item.text} link={item.link} />
      <Files files={item.files} title={null} />
    </>
  )
  return plain ? body : <Card>{body}</Card>
}

export function Composer({
  label,
  placeholder,
  action,
  onSend,
}: {
  label: string
  placeholder: string
  action: string
  onSend: (text: string) => Promise<void>
}) {
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const ready = text.trim().length > 0 && !sending
  return (
    <Card>
      <Field className="course-composer">
        <FieldLabel>{label}</FieldLabel>
        <Textarea value={text} onValueChange={setText} placeholder={placeholder} autoResize disabled={sending} />
      </Field>
      <Button
        className="primary-button"
        disabled={!ready}
        pendingAnnouncement="Enviando"
        onClick={async () => {
          setSending(true)
          try {
            await onSend(text.trim())
            setText("")
          } catch (error) {
            campus.notify(error instanceof Error && error.message ? error.message : "No se pudo enviar.", "error")
          } finally {
            setSending(false)
          }
        }}
      >
        <Icon name="send" size={18} />
        {sending ? "Enviando…" : action}
      </Button>
    </Card>
  )
}
