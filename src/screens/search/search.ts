import { courseTitle, displayName, fold, type Activity, type Course } from "../../core/models"
import { isDone, type CampusState } from "../../core/store"

export interface SearchResults {
  courses: Course[]
  activities: Activity[]
}

const MAX_ACTIVITIES = 60

function byDeadline(a: Activity, b: Activity): number {
  const aHas = a.deadline != null
  const bHas = b.deadline != null
  if (aHas !== bHas) return aHas ? -1 : 1
  if (a.deadline != null && b.deadline != null && a.deadline !== b.deadline) {
    return a.deadline - b.deadline
  }
  return a.title.localeCompare(b.title, "es-MX")
}

export function searchCampus(courses: Course[], activities: Activity[], query: string): SearchResults {
  const words = fold(query)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!words.length) return { courses: [], activities: [] }

  const matches = (haystack: string) => words.every((w) => haystack.includes(w))
  const byCourseID = new Map(courses.map((c) => [c.id, c]))

  const foundCourses = courses.filter((course) => {
    const text = fold(`${course.title} ${courseTitle(course)} ${course.teacher} ${displayName(course.teacher)}`)
    return matches(text)
  })

  const foundActivities = [...activities]
    .sort(byDeadline)
    .filter((activity) => {
      const course = byCourseID.get(activity.courseID)
      const text = fold(`${activity.title} ${course?.title ?? ""} ${course ? courseTitle(course) : ""}`)
      return matches(text)
    })
    .slice(0, MAX_ACTIVITIES)

  return { courses: foundCourses, activities: foundActivities }
}

export function upcomingActivities(state: CampusState, courses: Course[], now = Date.now(), limit = 3): Activity[] {
  const currentIDs = new Set(courses.filter((c) => c.current).map((c) => c.id))
  const archived = new Set(state.archived)
  return [...state.activities]
    .filter(
      (a) =>
        currentIDs.has(a.courseID) &&
        !isDone(state, a) &&
        !archived.has(a.id) &&
        (a.deadline == null || a.deadline >= now),
    )
    .sort(byDeadline)
    .slice(0, limit)
}
