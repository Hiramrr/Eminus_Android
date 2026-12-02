import { titleCase } from "../../core/models"
import type { CampusState } from "../../core/store"

export function greeting(state: Pick<CampusState, "profile">, now: number) {
  const hour = new Date(now).getHours()
  const salute = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches"
  const first = titleCase(state.profile?.firstName.split(/\s+/).find(Boolean) ?? "")
  return first ? `${salute}, ${first}` : salute
}
