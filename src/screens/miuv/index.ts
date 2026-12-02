import type { ScreenMap } from "../../app/nav"
import { MiUVScreen } from "./MiUVScreen"
import { MiUVCredentialScreen } from "./MiUVCredentialScreen"
import { MiUVScheduleScreen } from "./MiUVScheduleScreen"
import { MiUVGradesScreen } from "./MiUVGradesScreen"
import { MiUVProgressScreen } from "./MiUVProgressScreen"
import { MiUVExamsScreen } from "./MiUVExamsScreen"

export const screens: ScreenMap = {
  miuv: MiUVScreen,
  miuvCredential: MiUVCredentialScreen,
  miuvSchedule: MiUVScheduleScreen,
  miuvGrades: MiUVGradesScreen,
  miuvProgress: MiUVProgressScreen,
  miuvExams: MiUVExamsScreen,
}
