import type { ScreenMap } from "../../app/nav"
import { AboutScreen } from "./AboutScreen"
import { NotificationsScreen } from "./NotificationsScreen"
import { PersonalizationScreen } from "./PersonalizationScreen"
import { ProfileScreen } from "./ProfileScreen"

export const screens: ScreenMap = {
  profile: ProfileScreen,
  notifications: NotificationsScreen,
  personalization: PersonalizationScreen,
  about: AboutScreen,
}
