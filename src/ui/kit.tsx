import { Fragment, useState, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { Avatar, AvatarFallback, AvatarImage } from "@ui-sdk/react/avatar"
import { Icon } from "./Icon"
import { useNav } from "../app/nav"
import { parseHTML, type Block } from "../core/richtext"
import { openExternal, openFile } from "../core/files"
import { formatSize, initials } from "../core/format"
import { courseColor, courseIcon, courseTitle, titleCase, type CampusFile, type Course } from "../core/models"
import { campus, useCampus } from "../core/store"

export function Screen({
  title,
  large,
  actions,
  children,
  onRefresh,
}: {
  title: string
  large?: boolean
  actions?: ReactNode
  children: ReactNode
  onRefresh?: () => Promise<unknown> | void
}) {
  const nav = useNav()
  const canGoBack = nav.stack.length > 1
  return (
    <div className="screen">
      <header className="screen-header" data-large={large || undefined}>
        {canGoBack && (
          <Button aria-label="Atrás" className="icon-button" onClick={() => nav.pop()}>
            <Icon name="back" />
          </Button>
        )}
        <h1 className="screen-title">{title}</h1>
        <div className="screen-actions">
          {onRefresh && (
            <Button aria-label="Actualizar" className="icon-button" onClick={() => onRefresh()}>
              <Icon name="refresh" />
            </Button>
          )}
          {actions}
        </div>
      </header>
      <main className="screen-body">{children}</main>
    </div>
  )
}

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      {(title || action) && (
        <div className="section-header">
          {title && <h2 className="section-title">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Card({ children, tone }: { children: ReactNode; tone?: "accent" | "warning" | "danger" }) {
  return (
    <div className="card" data-tone={tone}>
      {children}
    </div>
  )
}

export function List({ children }: { children: ReactNode }) {
  return <div className="list">{children}</div>
}

export function Row({
  title,
  subtitle,
  detail,
  leading,
  trailing,
  onPress,
  chevron = !!onPress,
}: {
  title: ReactNode
  subtitle?: ReactNode
  detail?: ReactNode
  leading?: ReactNode
  trailing?: ReactNode
  onPress?: () => void
  chevron?: boolean
}) {
  const body = (
    <>
      {leading && <span className="row-leading">{leading}</span>}
      <span className="row-text">
        <span className="row-title">{title}</span>
        {subtitle && <span className="row-subtitle">{subtitle}</span>}
        {detail && <span className="row-detail">{detail}</span>}
      </span>
      {trailing && <span className="row-trailing">{trailing}</span>}
      {chevron && (
        <span className="row-chevron">
          <Icon name="chevron" size={18} />
        </span>
      )}
    </>
  )
  return onPress ? (
    <Button className="row" onClick={onPress}>
      {body}
    </Button>
  ) : (
    <div className="row">{body}</div>
  )
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "success" | "warning" | "danger" }) {
  return (
    <span className="badge" data-tone={tone}>
      {children}
    </span>
  )
}

export function Empty({ icon = "info", title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={36} />
      <p className="empty-title">{title}</p>
      {text && <p className="empty-text">{text}</p>}
      {action}
    </div>
  )
}

export function Loading({ label = "Cargando…" }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden />
      <span>{label}</span>
    </div>
  )
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-note" role="alert">
      <Icon name="alert" size={20} />
      <span>{message}</span>
      {onRetry && <Button onClick={onRetry}>Reintentar</Button>}
    </div>
  )
}

export function CourseMark({ course, size = 40 }: { course: Course; size?: number }) {
  return (
    <span className="course-mark" style={{ "--mark": courseColor(course), width: size, height: size } as React.CSSProperties}>
      <Icon name={courseIcon(course)} size={Math.round(size * 0.55)} />
    </span>
  )
}

export function CourseLabel({ course }: { course?: Course }) {
  if (!course) return null
  return (
    <span className="course-label" style={{ "--mark": courseColor(course) } as React.CSSProperties}>
      {courseTitle(course)}
    </span>
  )
}

export function Person({ name, photo, size = 40 }: { name: string; photo?: string; size?: number }) {
  return (
    <Avatar className="avatar" aria-label={name} style={{ width: size, height: size }}>
      {photo && <AvatarImage src={photo} alt={name} />}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  )
}

export function ProfileButton({ onClick }: { onClick: () => void }) {
  const state = useCampus()
  const raw = [state.profile?.firstName, state.profile?.lastNames].filter(Boolean).join(" ").trim()
  const name = raw ? titleCase(raw) : state.username || "Perfil"
  return (
    <Button aria-label="Perfil" className="profile-avatar-btn" onClick={onClick}>
      <span className="profile-avatar-circle" aria-hidden="true">
        {state.profile?.photoURL ? <img src={state.profile.photoURL} alt="" /> : initials(name)}
      </span>
    </Button>
  )
}

function Inlines({ block }: { block: Block }) {
  return (
    <>
      {block.inlines.map((inline, i) => {
        let node: ReactNode = inline.text.split("\n").map((line, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {line}
          </Fragment>
        ))
        if (inline.bold) node = <strong>{node}</strong>
        if (inline.italic) node = <em>{node}</em>
        if (inline.href) {
          const href = inline.href
          node = (
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault()
                openExternal(href)
              }}
            >
              {node}
            </a>
          )
        }
        return <Fragment key={i}>{node}</Fragment>
      })}
    </>
  )
}

// Renders Eminus HTML as native text and links. Never uses dangerouslySetInnerHTML.
export function RichText({ html, empty }: { html: string; empty?: string }) {
  const blocks = parseHTML(html)
  if (!blocks.length) return empty ? <p className="muted">{empty}</p> : null
  return (
    <div className="rich-text">
      {blocks.map((block, i) => {
        const inner = <Inlines block={block} />
        switch (block.kind) {
          case "heading":
            return <h3 key={i}>{inner}</h3>
          case "item":
            return (
              <p key={i} className="rich-item">
                <span aria-hidden>{block.ordered ? `${block.ordered}.` : "•"}</span> {inner}
              </p>
            )
          case "quote":
            return <blockquote key={i}>{inner}</blockquote>
          case "code":
            return <pre key={i}>{inner}</pre>
          default:
            return <p key={i}>{inner}</p>
        }
      })}
    </div>
  )
}

export function FileList({ files }: { files: CampusFile[] }) {
  const [busy, setBusy] = useState<string>()
  if (!files.length) return null
  return (
    <List>
      {files.map((file) => (
        <Row
          key={file.url}
          leading={<Icon name="file" />}
          title={file.name}
          subtitle={busy === file.url ? "Descargando…" : formatSize(file.size)}
          trailing={<Icon name="download" size={18} />}
          chevron={false}
          onPress={async () => {
            setBusy(file.url)
            try {
              await openFile(file)
            } catch (error) {
              campus.notify(error instanceof Error ? error.message : "No se pudo abrir el archivo.", "error")
            } finally {
              setBusy(undefined)
            }
          }}
        />
      ))}
    </List>
  )
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="progress-bar" role="img" aria-label={`${label}: ${Math.round(value * 100)} %`}>
      <span style={{ width: `${Math.round(Math.min(Math.max(value, 0), 1) * 100)}%` }} />
    </div>
  )
}
