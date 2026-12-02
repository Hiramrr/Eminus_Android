import { useMemo, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { useNav } from "../../app/nav"
import { formatDateTime } from "../../core/format"
import { courseColor, courseIcon, courseTitle, displayName, dueGroup, type Activity, type Course } from "../../core/models"
import { campus, decorate, isDone, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, CourseLabel, CourseMark, Empty, List, Row, Screen, Section } from "../../ui/kit"
import { searchCampus, upcomingActivities } from "./search"
import "./search.css"

type SearchScope = "all" | "courses" | "activities"

function ActivityResultRow({
  activity,
  course,
  done,
  onPress,
}: {
  activity: Activity
  course?: Course
  done: boolean
  onPress: () => void
}) {
  const group = dueGroup(activity)
  const tone = done ? "success" : group === "Vencidas" ? "danger" : group === "Hoy" ? "warning" : "neutral"
  const badge = done ? (activity.submitted ? "Entregada" : "Lista") : group

  return (
    <Row
      title={activity.title}
      subtitle={<CourseLabel course={course} />}
      detail={activity.deadline != null ? `Vence ${formatDateTime(activity.deadline)}` : "Sin fecha límite"}
      trailing={<Badge tone={tone}>{badge}</Badge>}
      onPress={onPress}
    />
  )
}

export function SearchScreen() {
  const nav = useNav()
  const state = useCampus()
  const [query, setQuery] = useState("")
  const [scope, setScope] = useState<SearchScope>("all")

  const courses = useMemo(() => decorate(state), [state])
  const coursesByID = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses])
  const currentCourses = useMemo(() => courses.filter((c) => c.current), [courses])
  const trimmed = query.trim()

  const results = useMemo(() => searchCampus(courses, state.activities, trimmed), [courses, state.activities, trimmed])
  const upcoming = useMemo(() => upcomingActivities(state, courses), [state, courses])

  const shownCourses = scope === "activities" ? [] : results.courses
  const shownActivities = scope === "courses" ? [] : results.activities
  const totalCount = results.courses.length + results.activities.length

  return (
    <Screen title="Buscar" onRefresh={!state.demo ? () => campus.refresh() : undefined}>
      <InputGroup className="search-bar">
        <Icon name="search" size={18} />
        <Input
          type="search"
          aria-label="Buscar en Eminus"
          placeholder="Cursos, actividades o docentes"
          value={query}
          onValueChange={setQuery}
        />
        <InputClear aria-label="Limpiar búsqueda">
          <Icon name="close" size={16} />
        </InputClear>
      </InputGroup>

      {!trimmed ? (
        currentCourses.length === 0 && upcoming.length === 0 ? (
          <Empty
            icon="search"
            title="Busca en Eminus"
            text="Escribe el nombre de un curso, una actividad o un docente."
          />
        ) : (
          <>
            {currentCourses.length > 0 && (
              <Section title={`Tus cursos (${currentCourses.length})`}>
                <div className="search-chips">
                  {currentCourses.map((course) => (
                    <Button
                      key={course.id}
                      className="search-chip"
                      onClick={() => nav.push({ screen: "course", params: { courseID: course.id } })}
                    >
                      <span
                        className="search-chip-icon"
                        style={{ "--mark": courseColor(course) } as React.CSSProperties}
                      >
                        <Icon name={courseIcon(course)} size={16} />
                      </span>
                      <span>{courseTitle(course)}</span>
                    </Button>
                  ))}
                </div>
              </Section>
            )}

            {upcoming.length > 0 && (
              <Section title={`Próximas entregas (${upcoming.length})`}>
                <List>
                  {upcoming.map((activity) => (
                    <ActivityResultRow
                      key={activity.id}
                      activity={activity}
                      course={coursesByID.get(activity.courseID)}
                      done={isDone(state, activity)}
                      onPress={() => nav.push({ screen: "activity", params: { id: activity.id } })}
                    />
                  ))}
                </List>
              </Section>
            )}
          </>
        )
      ) : (
        <>
          <SegmentedControl
            aria-label="Filtrar resultados"
            className="search-scope"
            value={scope}
            onValueChange={(next) => next && setScope(next as SearchScope)}
          >
            <SegmentedControlIndicator />
            <SegmentedControlItem value="all">Todo ({totalCount})</SegmentedControlItem>
            <SegmentedControlItem value="courses">Cursos ({results.courses.length})</SegmentedControlItem>
            <SegmentedControlItem value="activities">Actividades ({results.activities.length})</SegmentedControlItem>
          </SegmentedControl>

          {totalCount === 0 ? (
            <Empty
              icon="search"
              title="Sin resultados"
              text={`No encontramos cursos ni actividades que coincidan con «${trimmed}».`}
            />
          ) : scope === "courses" && shownCourses.length === 0 ? (
            <Empty
              icon="book"
              title="Sin cursos para esta búsqueda"
              text={`Encontramos ${results.activities.length} ${results.activities.length === 1 ? "actividad" : "actividades"} que coinciden.`}
              action={
                <Button className="secondary-button" onClick={() => setScope("activities")}>
                  Ver actividades ({results.activities.length})
                </Button>
              }
            />
          ) : scope === "activities" && shownActivities.length === 0 ? (
            <Empty
              icon="checklist"
              title="Sin actividades para esta búsqueda"
              text={`Encontramos ${results.courses.length} ${results.courses.length === 1 ? "curso" : "cursos"} que coinciden.`}
              action={
                <Button className="secondary-button" onClick={() => setScope("courses")}>
                  Ver cursos ({results.courses.length})
                </Button>
              }
            />
          ) : (
            <>
              {shownCourses.length > 0 && (
                <Section title={`Cursos (${shownCourses.length})`}>
                  <List>
                    {shownCourses.map((course) => (
                      <Row
                        key={course.id}
                        leading={<CourseMark course={course} />}
                        title={courseTitle(course)}
                        subtitle={course.teacher ? displayName(course.teacher) : undefined}
                        trailing={!course.current ? <Badge>Anterior</Badge> : undefined}
                        onPress={() => nav.push({ screen: "course", params: { courseID: course.id } })}
                      />
                    ))}
                  </List>
                </Section>
              )}

              {shownActivities.length > 0 && (
                <Section title={`Actividades (${shownActivities.length})`}>
                  <List>
                    {shownActivities.map((activity) => (
                      <ActivityResultRow
                        key={activity.id}
                        activity={activity}
                        course={coursesByID.get(activity.courseID)}
                        done={isDone(state, activity)}
                        onPress={() => nav.push({ screen: "activity", params: { id: activity.id } })}
                      />
                    ))}
                  </List>
                </Section>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  )
}
