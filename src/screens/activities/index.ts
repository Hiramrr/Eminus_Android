import type { ScreenMap } from "../../app/nav"
import { ActivitiesScreen } from "./ActivitiesScreen"
import { ActivityScreen } from "./ActivityScreen"
import { DeliveryScreen } from "./DeliveryScreen"
import { ShareScreen } from "./ShareScreen"

export const screens: ScreenMap = {
  activities: ActivitiesScreen,
  activity: ActivityScreen,
  delivery: DeliveryScreen,
  share: ShareScreen,
}
