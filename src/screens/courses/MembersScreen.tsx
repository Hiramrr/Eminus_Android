import { useMemo, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Input } from "@ui-sdk/react/input"
import type { ScreenProps } from "../../app/nav"
import { openExternal } from "../../core/files"
import { displayName } from "../../core/models"
import { useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Card, Empty, Person, Section } from "../../ui/kit"
import { groupMembers, mailLink, member, recent, type Resource } from "./resources"
import { sampleMembers } from "./samples"
import { api, CoursePage, LoadState, useCourse, useLoad } from "./shared"

function MemberCard({ item }: { item: Resource }) {
  const mail = mailLink(item.email)
  return (
    <Card>
      <div className="course-member">
        <Person name={item.title} photo={item.photoURL} size={44} />
        <div className="course-member-text">
          <strong>{item.title}</strong>
          {item.subtitle && <span className="muted">{item.subtitle}</span>}
          {item.lastAccess != null && (
            <span className="course-member-access muted">
              <Icon name="clock" size={14} />
              {`Último acceso: ${recent(item.lastAccess)}`}
            </span>
          )}
        </div>
      </div>
      {mail ? (
        <Button className="course-mail" onClick={() => openExternal(mail)}>
          <Icon name="mail" size={18} />
          <span className="course-mail-address">{item.email}</span>
          <span className="course-mail-action">Escribir</span>
        </Button>
      ) : (
        item.email && <span className="muted">{item.email}</span>
      )}
    </Card>
  )
}

export function CourseMembersScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const course = useCourse(courseID)
  const demo = useCampus().demo
  const [query, setQuery] = useState("")
  const teacher = course?.teacher ? displayName(course.teacher.split(",")[0]) : "Mariana Hernández"
  const load = useLoad<Resource[]>(
    async () => (demo ? sampleMembers(teacher) : (await api().members(courseID)).map(member)),
    [demo, courseID],
  )
  const groups = useMemo(() => (load.value ? groupMembers(load.value, query) : []), [load.value, query])
  return (
    <CoursePage course={course} title="Integrantes" onRefresh={load.reload}>
      <LoadState
        load={load}
        isEmpty={(v) => !v.length}
        empty={{ icon: "people", title: "Sin integrantes", text: "No hay integrantes en este curso." }}
        label="Cargando integrantes…"
      >
        {() => (
          <>
            <Input
              type="search"
              aria-label="Buscar integrantes"
              placeholder="Nombre, rol o correo"
              value={query}
              onValueChange={setQuery}
              className="course-search"
            />
            {!groups.length && (
              <Empty icon="search" title="Sin coincidencias" text={`No encontramos integrantes que coincidan con «${query.trim()}».`} />
            )}
            {groups.map((group) => (
              <Section key={group.role} title={`${group.role} · ${group.members.length}`}>
                <div className="course-grid">
                  {group.members.map((m) => (
                    <MemberCard key={m.id} item={m} />
                  ))}
                </div>
              </Section>
            ))}
          </>
        )}
      </LoadState>
    </CoursePage>
  )
}
