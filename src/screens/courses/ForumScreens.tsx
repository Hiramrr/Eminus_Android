import { useState } from "react"
import { useNav, type ScreenProps } from "../../app/nav"
import { displayName, identifier } from "../../core/models"
import { plainText } from "../../core/richtext"
import { campus, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card, Empty, List, Row, Section } from "../../ui/kit"
import { comments, plural, resource, type Resource } from "./resources"
import { sampleForums, samplePost } from "./samples"
import { api, Composer, CoursePage, Files, Heading, LoadState, memo, Post, ResourceText, useCourse, useLoad } from "./shared"

const forumKey = (courseID: string, id: string) => `forum:${courseID}:${id}`

function commentTotal(forum: Resource): number {
  return forum.commentCount ?? forum.responses.reduce((n, r) => n + 1 + r.responses.length, 0)
}

export function CourseForumsScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const course = useCourse(courseID)
  const demo = useCampus().demo
  const nav = useNav()
  const teacher = course?.teacher ? displayName(course.teacher.split(",")[0]) : "Mariana Hernández"
  const load = useLoad<Resource[]>(
    async () => (demo ? sampleForums(teacher) : (await api().forums(courseID)).map((row, i) => resource(row, `Foro ${i + 1}`))),
    [demo, courseID],
  )
  return (
    <CoursePage course={course} title="Foros" onRefresh={load.reload}>
      <LoadState load={load} isEmpty={(v) => !v.length} empty={{ icon: "chat", title: "Sin foros" }} label="Cargando foros…">
        {(forums) => (
          <List>
            {forums.map((forum) => {
              const count = commentTotal(forum)
              const fresh = forum.newCommentCount ?? 0
              const preview = plainText(forum.text)
              return (
                <Row
                  key={forum.id}
                  leading={<Icon name="chat" />}
                  title={plainText(forum.title) || forum.title}
                  subtitle={count === 0 ? "Sin comentarios" : plural(count, "comentario", "comentarios")}
                  detail={preview ? <span className="course-clamp">{preview}</span> : undefined}
                  trailing={fresh > 0 ? <Badge tone="accent">{fresh === 1 ? "1 nuevo" : `${fresh} nuevos`}</Badge> : undefined}
                  onPress={() => {
                    memo.set(forumKey(courseID, forum.id), forum)
                    nav.push({ screen: "courseForum", params: { courseID, forumID: forum.id, title: forum.title } })
                  }}
                />
              )
            })}
          </List>
        )}
      </LoadState>
    </CoursePage>
  )
}

function Thread({ item }: { item: Resource }) {
  return (
    <div className="course-thread-item">
      <Post item={item} fallback="Comentario" />
      {item.responses.length > 0 && (
        <div className="course-replies" aria-label="Respuestas">
          {item.responses.map((reply, i) => (
            <Post key={`${reply.id}-${i}`} item={reply} fallback="Respuesta" />
          ))}
        </div>
      )}
    </div>
  )
}

export function CourseForumScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const forumID = params.forumID ?? ""
  const course = useCourse(courseID)
  const demo = useCampus().demo
  const forum = memo.get(forumKey(courseID, forumID))
  const title = plainText(forum?.title ?? params.title ?? "") || "Foro"
  const [local, setLocal] = useState<Resource[]>([])
  const load = useLoad<Resource[]>(async () => {
    if (demo) return forum?.responses ?? []
    if (!identifier(courseID) || !identifier(forumID)) throw new Error("Este foro ya no está disponible.")
    return comments(await api().comments(courseID, forumID))
  }, [demo, courseID, forumID])

  const send = async (text: string) => {
    if (demo) {
      setLocal((l) => [...l, samplePost(text)])
      campus.notify("Comentario publicado.", "success")
      return
    }
    await api().comment(courseID, forumID, text)
    campus.notify("Comentario publicado.", "success")
    load.reload()
  }

  return (
    <CoursePage course={course} title="Foro" onRefresh={load.reload}>
      <Card>
        <Heading icon="chat" title={title} />
        {forum && <ResourceText html={forum.text} link={forum.link} />}
        {forum && <Files files={forum.files} />}
      </Card>
      <LoadState load={load} label="Cargando comentarios…">
        {(list) => {
          const posts = [...list, ...local]
          const count = posts.reduce((n, p) => n + 1 + p.responses.length, 0)
          return (
            <Section title={`Comentarios · ${count}`}>
              {posts.length ? (
                posts.map((post, i) => <Thread key={`${post.id}-${i}`} item={post} />)
              ) : (
                <Empty icon="chat" title="Sin comentarios" text="Sé la primera persona en participar en este foro." />
              )}
            </Section>
          )
        }}
      </LoadState>
      <Composer label="Escribir comentario" placeholder="Escribe tu comentario…" action="Publicar comentario" onSend={send} />
    </CoursePage>
  )
}
