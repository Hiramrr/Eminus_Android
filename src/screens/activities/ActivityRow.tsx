import { Button } from "@ui-sdk/react/button"
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu"
import { useNav } from "../../app/nav"
import { dueGroup, type Activity, type Course } from "../../core/models"
import { Badge, CourseLabel, List } from "../../ui/kit"
import { Icon } from "../../ui/Icon"
import { chip, gradeText, slug, type Group } from "./logic"
import { toggleArchived, toggleReady } from "./marks"
import "./activities.css"

function Circle({ checked }: { checked: boolean }) {
  return <Icon name={checked ? "checkCircle" : "circle"} size={23} strokeWidth={1.9} />
}

export function StatusBadges({ activity, ready, now }: { activity: Activity; ready: boolean; now: number }) {
  return (
    <>
      {activity.grade != null ? (
        <Badge tone="success">Revisada · {gradeText(activity.grade, activity.maximumGrade)}</Badge>
      ) : activity.submitted ? (
        <Badge tone="success">Entregada</Badge>
      ) : dueGroup(activity, now) === "Vencidas" ? (
        <Badge tone="danger">Vencida</Badge>
      ) : null}
      {ready && !activity.submitted && <Badge tone="accent">Lista para enviar</Badge>}
    </>
  )
}

export function ActivityRow({
  activity,
  course,
  ready,
  archived,
  now,
  showCourse = true,
}: {
  activity: Activity
  course?: Course
  ready: boolean
  archived: boolean
  now: number
  showCourse?: boolean
}) {
  const nav = useNav()
  const group = dueGroup(activity, now)
  const tone = activity.submitted ? "success" : group === "Vencidas" ? "danger" : group === "Hoy" ? "warning" : undefined
  const open = () => nav.push({ screen: "activity", params: { id: activity.id } })
  return (
    <div className="activity-row" data-done={activity.submitted || ready || undefined}>
      {activity.submitted ? (
        <span className="activity-check" data-tone="success" aria-hidden>
          <Circle checked />
        </span>
      ) : (
        <Button
          className="activity-check"
          aria-label={ready ? "Quitar de listas" : "Marcar lista para enviar"}
          aria-pressed={ready}
          onClick={() => toggleReady(activity)}
        >
          <Circle checked={ready} />
        </Button>
      )}
      <Button className="activity-main" onClick={open}>
        <span className="activity-title">{activity.title}</span>
        {showCourse && <CourseLabel course={course} />}
        <span className="activity-meta">
          <span className="activity-due" data-tone={tone}>
            {activity.submitted ? "Entregada" : chip(activity, now)}
          </span>
          <StatusBadges activity={activity} ready={ready} now={now} />
        </span>
      </Button>
      <Menu
        onAction={(value) => {
          if (value === "ready") toggleReady(activity)
          else if (value === "archive") toggleArchived(activity)
          else if (value === "delivery") nav.push({ screen: "delivery", params: { id: activity.id } })
          else if (value === "open") open()
        }}
      >
        <MenuTrigger className="activity-more" aria-label={`Acciones de ${activity.title}`}>
          <Icon name="more" />
        </MenuTrigger>
        <MenuContent className="activity-menu" align="end">
          {!activity.submitted && (
            <MenuItem value="ready">
              <MenuItemIcon>
                <Icon name={ready ? "close" : "check"} size={18} />
              </MenuItemIcon>
              {ready ? "Quitar de listas" : "Marcar lista para enviar"}
            </MenuItem>
          )}
          <MenuItem value="archive">
            <MenuItemIcon>
              <Icon name="archive" size={18} />
            </MenuItemIcon>
            {archived ? "Desarchivar" : "Archivar"}
          </MenuItem>
          <MenuSeparator />
          <MenuItem value="delivery">
            <MenuItemIcon>
              <Icon name="upload" size={18} />
            </MenuItemIcon>
            {activity.submitted ? "Ver mi entrega" : "Preparar entrega"}
          </MenuItem>
          <MenuItem value="open">
            <MenuItemIcon>
              <Icon name="info" size={18} />
            </MenuItemIcon>
            Ver detalle
          </MenuItem>
        </MenuContent>
      </Menu>
    </div>
  )
}

export function GroupedActivities({
  groups,
  courses,
  ready,
  archived,
  now,
  showCourse = true,
  pastLabel,
}: {
  groups: Group[]
  courses: Map<string, Course>
  ready: string[]
  archived: string[]
  now: number
  showCourse?: boolean
  pastLabel?: string
}) {
  return (
    <>
      {groups.map((g) => (
        <section key={g.group} className="section" id={`grupo-${slug(g.group)}`}>
          <div className="section-header">
            <h2 className="section-title">{g.group === "Vencidas" && pastLabel ? pastLabel : g.group}</h2>
            <span className="section-count">{g.items.length}</span>
          </div>
          <List>
            {g.items.map((a) => (
              <ActivityRow
                key={a.id}
                activity={a}
                course={courses.get(a.courseID)}
                ready={ready.includes(a.id)}
                archived={archived.includes(a.id)}
                now={now}
                showCourse={showCourse}
              />
            ))}
          </List>
        </section>
      ))}
    </>
  )
}
