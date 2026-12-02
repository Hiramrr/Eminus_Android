import type { ScreenMap } from "../../app/nav"
import { CourseAppearanceScreen } from "./AppearanceScreen"
import { CourseContentScreen, CourseElementScreen } from "./ContentScreens"
import { CourseScreen } from "./CourseScreen"
import { CoursesScreen } from "./CoursesScreen"
import { CourseForumScreen, CourseForumsScreen } from "./ForumScreens"
import { CourseMembersScreen } from "./MembersScreen"
import { CourseMessageScreen, CourseMessagesScreen } from "./MessageScreens"
import { CourseExamsScreen, CourseLoungeScreen, CourseTrackingScreen } from "./ModuleScreens"
import "./courses.css"

export const screens: ScreenMap = {
  courses: CoursesScreen,
  course: CourseScreen,
  courseContent: CourseContentScreen,
  courseElement: CourseElementScreen,
  courseMembers: CourseMembersScreen,
  courseForums: CourseForumsScreen,
  courseForum: CourseForumScreen,
  courseMessages: CourseMessagesScreen,
  courseMessage: CourseMessageScreen,
  courseExams: CourseExamsScreen,
  courseTracking: CourseTrackingScreen,
  courseLounge: CourseLoungeScreen,
  courseAppearance: CourseAppearanceScreen,
}
