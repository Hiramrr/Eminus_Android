import { formatGrade } from "../../core/format"
import { score, type Activity, type Course } from "../../core/models"

export interface CourseGradeRow {
  course: Course
  average?: number
  graded: Activity[]
  submittedCount: number
}

export function gradedInCourse(activities: Activity[], courseID: string): Activity[] {
  return activities
    .filter((a) => a.courseID === courseID && a.grade != null)
    .sort((a, b) => {
      const diff = (b.deadline ?? 0) - (a.deadline ?? 0)
      if (diff !== 0) return diff
      return a.title.localeCompare(b.title, "es-MX")
    })
}

export function averageOf(activities: Activity[]): number | undefined {
  const scores = activities.map(score).filter((s): s is number => s != null)
  if (!scores.length) return undefined
  const total = scores.reduce((sum, s) => sum + s, 0)
  return (total / scores.length) * 10
}

export function overallAverage(courses: Course[], activities: Activity[]): number | undefined {
  const currentIDs = new Set(courses.filter((c) => c.current).map((c) => c.id))
  const list = activities.filter((a) => a.grade != null && currentIDs.has(a.courseID))
  return averageOf(list)
}

export function courseGradeRows(courses: Course[], activities: Activity[]): CourseGradeRow[] {
  const result: CourseGradeRow[] = []
  for (const course of courses) {
    const courseActivities = activities.filter((a) => a.courseID === course.id)
    const graded = gradedInCourse(courseActivities, course.id)
    if (!course.current && !graded.length) continue
    result.push({
      course,
      average: averageOf(graded),
      graded,
      submittedCount: courseActivities.filter((a) => a.submitted).length,
    })
  }
  return result
}

export function gradeTone(average10?: number): "neutral" | "success" | "accent" | "warning" | "danger" {
  if (average10 == null) return "neutral"
  if (average10 >= 8.5) return "success"
  if (average10 >= 7) return "accent"
  if (average10 >= 6) return "warning"
  return "danger"
}

export function formatActivityGrade(activity: Activity): string {
  if (activity.grade == null) return "—"
  const gradeText = formatGrade(activity.grade)
  if (activity.maximumGrade != null && activity.maximumGrade > 0) {
    return `${gradeText} / ${formatGrade(activity.maximumGrade)}`
  }
  return gradeText
}
