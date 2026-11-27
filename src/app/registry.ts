import type { ScreenMap } from "./nav"
import { screens as today } from "../screens/today"
import { screens as activities } from "../screens/activities"
import { screens as courses } from "../screens/courses"
import { screens as grades } from "../screens/grades"
import { screens as miuv } from "../screens/miuv"
import { screens as search } from "../screens/search"
import { screens as profile } from "../screens/profile"

// Each area exports its own map from screens/<area>/index.ts. Screen names must be unique.
export const screens: ScreenMap = { ...today, ...activities, ...courses, ...grades, ...miuv, ...search, ...profile }
