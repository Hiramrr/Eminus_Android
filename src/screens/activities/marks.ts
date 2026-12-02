import { campus } from "../../core/store"
import type { Activity } from "../../core/models"

export function toggleReady(activity: Activity) {
  const ready = !campus.state.ready.includes(activity.id)
  campus.setReady(activity.id, ready)
  if (ready) {
    campus.setArchived(activity.id, false)
    campus.notify("Movida a Listas.", "success")
  }
}

export function toggleArchived(activity: Activity) {
  const archive = !campus.state.archived.includes(activity.id)
  campus.setArchived(activity.id, archive)
  campus.notify(archive ? "Actividad archivada." : "Actividad devuelta a tu agenda.")
}
