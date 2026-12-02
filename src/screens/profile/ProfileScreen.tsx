import { useEffect, useMemo, useState } from "react"
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog"
import { defaultAppearance, loadAppearance, type AppearanceSettings } from "../../app/appearance"
import { useNav } from "../../app/nav"
import { formatDateTime, relative } from "../../core/format"
import { titleCase } from "../../core/models"
import { useNotifications } from "../../core/notifications"
import { campus, decorate, isDone, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card, ErrorNote, List, Person, Row, Screen, Section } from "../../ui/kit"
import { schemeLabel, themeName } from "./themes"
import "./profile.css"

function currentAppearanceFromDOM(): AppearanceSettings {
  const { theme, scheme } = document.documentElement.dataset
  return {
    theme: theme || defaultAppearance.theme,
    scheme: scheme === "light" || scheme === "dark" ? scheme : "system",
  }
}

export function ProfileScreen() {
  const nav = useNav()
  const state = useCampus()
  const notif = useNotifications()
  const [appearance, setAppearance] = useState<AppearanceSettings>(currentAppearanceFromDOM)

  useEffect(() => {
    let active = true
    void loadAppearance().then((saved) => {
      if (active) setAppearance(saved)
    })
    return () => {
      active = false
    }
  }, [])

  const courses = useMemo(() => decorate(state), [state])
  const currentCount = useMemo(() => courses.filter((c) => c.current).length, [courses])
  const pendingCount = useMemo(() => {
    const currentIDs = new Set(courses.filter((c) => c.current).map((c) => c.id))
    const archived = new Set(state.archived)
    return state.activities.filter((a) => currentIDs.has(a.courseID) && !isDone(state, a) && !archived.has(a.id)).length
  }, [courses, state])

  const fullName = useMemo(() => {
    const raw = [state.profile?.firstName, state.profile?.lastNames].filter(Boolean).join(" ").trim()
    return raw ? titleCase(raw) : state.username || "Mi cuenta"
  }, [state.profile, state.username])

  const updatedSubtitle = state.loading
    ? "Actualizando…"
    : state.lastUpdated
      ? `Actualizado ${relative(state.lastUpdated)} · ${formatDateTime(state.lastUpdated)}`
      : "Sin actualizar todavía"

  return (
    <Screen title="Perfil">
      <Card tone="accent">
        <div className="profile-hero">
          <div className="profile-avatar-ring">
            <Person name={fullName} photo={state.profile?.photoURL} size={76} />
          </div>
          <p className="profile-name">{fullName}</p>
          <div className="profile-meta">
            {state.profile?.email && <span>{state.profile.email}</span>}
            {state.username && <span>{state.username}</span>}
          </div>
          <div className="profile-badges">
            {state.demo && <Badge tone="warning">Modo de ejemplo</Badge>}
            {state.loaded && (
              <>
                <Badge tone="accent">
                  {currentCount} {currentCount === 1 ? "curso" : "cursos"}
                </Badge>
                <Badge tone={pendingCount === 0 ? "success" : "neutral"}>
                  {pendingCount === 0 ? "Al día" : `${pendingCount} ${pendingCount === 1 ? "pendiente" : "pendientes"}`}
                </Badge>
              </>
            )}
          </div>
        </div>
      </Card>

      <Section title="Preferencias">
        <List>
          <Row
            leading={<Icon name="bell" />}
            title="Notificaciones"
            subtitle={
              notif.settings.updates
                ? `Novedades cada ${notif.settings.intervalMinutes >= 60 ? `${notif.settings.intervalMinutes / 60} h` : `${notif.settings.intervalMinutes} min`}`
                : notif.settings.reminders
                  ? "Solo recordatorios de entrega"
                  : "Desactivadas"
            }
            onPress={() => nav.push({ screen: "notifications" })}
          />
          <Row
            leading={<Icon name="paint" />}
            title="Personalización"
            subtitle={`${themeName(appearance.theme)} · ${schemeLabel(appearance.scheme)}`}
            onPress={() => nav.push({ screen: "personalization" })}
          />
          <Row
            leading={<Icon name="info" />}
            title="Acerca de"
            subtitle="Proyecto no oficial de Eminus"
            onPress={() => nav.push({ screen: "about" })}
          />
        </List>
      </Section>

      <Section title="Datos">
        <List>
          <Row
            leading={<Icon name="refresh" />}
            title={state.loading ? "Actualizando…" : "Actualizar ahora"}
            subtitle={updatedSubtitle}
            chevron={false}
            onPress={state.loading ? undefined : () => void campus.refresh()}
          />
        </List>
        {state.error && !state.loading && <ErrorNote message={state.error} onRetry={() => campus.refresh()} />}
        <p className="profile-footnote">Las marcas de lista, archivada y apariencia se guardan solo en este dispositivo.</p>
      </Section>

      <Section title="Sesión">
        <AlertDialog pendingAnnouncement="Cerrando sesión">
          <AlertDialogTrigger className="danger-trigger">
            <Icon name="logout" size={18} />
            <span>Cerrar sesión</span>
          </AlertDialogTrigger>
          <AlertDialogBackdrop />
          <AlertDialogContent className="confirm-dialog">
            <AlertDialogTitle className="confirm-title">¿Cerrar sesión?</AlertDialogTitle>
            <AlertDialogDescription className="confirm-desc">
              Se cerrará tu sesión de Eminus en esta app y se borrarán los datos guardados. Tendrás que escribir tu usuario y contraseña de nuevo.
            </AlertDialogDescription>
            <div className="confirm-actions">
              <AlertDialogClose className="confirm-cancel">Cancelar</AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                className="confirm-danger"
                data-agent-confirm="Cierra la sesión de Eminus y borra los datos guardados en este dispositivo"
                action={() => campus.signOut()}
              >
                Salir de la cuenta
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
        <p className="profile-footnote">
          Cierra la sesión de Eminus en esta app y borra los datos y credenciales guardados.
        </p>
      </Section>
    </Screen>
  )
}
