import { useEffect } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { formatDateTime, relative } from "../../core/format"
import { isNative } from "../../core/http"
import {
  notifications,
  useNotifications,
  type CheckIntervalMinutes,
  type NotificationPermission,
} from "../../core/notifications"
import { useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card, ErrorNote, List, Row, Screen, Section } from "../../ui/kit"
import "./profile.css"

const intervals: { value: CheckIntervalMinutes; label: string }[] = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "1 h" },
  { value: 120, label: "2 h" },
]

function permissionLabel(permission: NotificationPermission): string {
  switch (permission) {
    case "granted":
      return "Permitidas"
    case "denied":
      return "Bloqueadas"
    case "prompt":
      return "Sin permiso"
    default:
      return "Solo en Android"
  }
}

function permissionTone(permission: NotificationPermission): "success" | "danger" | "warning" | "neutral" {
  switch (permission) {
    case "granted":
      return "success"
    case "denied":
      return "danger"
    case "prompt":
      return "warning"
    default:
      return "neutral"
  }
}

export function NotificationsScreen() {
  const campusState = useCampus()
  const state = useNotifications()
  const { settings, permission } = state

  useEffect(() => {
    void notifications.refreshPermission()
  }, [])

  const blocked = campusState.demo || (isNative && permission !== "granted")
  const checkSubtitle = state.checking
    ? "Buscando novedades en Eminus…"
    : state.lastCheckedAt
      ? `${state.lastSummary ?? "Revisado"} · ${relative(state.lastCheckedAt)} (${formatDateTime(state.lastCheckedAt)})`
      : "Aún no se ha revisado"

  return (
    <Screen title="Notificaciones">
      {campusState.demo && (
        <Card tone="warning">
          <p className="row-subtitle">
            En modo de ejemplo no se piden permisos ni se programan avisos del sistema. Inicia sesión para activarlas.
          </p>
        </Card>
      )}

      <Section title="Permiso del sistema">
        <Card>
          <div className="notif-perm-row">
            <div className="notif-perm-copy">
              <p className="row-title">Estado de notificaciones</p>
              <p className="row-subtitle">
                {permission === "granted"
                  ? "Al tocar un aviso entrarás directo a la actividad, calificación o mensaje."
                  : permission === "denied"
                    ? "Habilítalas en Ajustes de Android → Aplicaciones → Eminus → Notificaciones."
                    : permission === "prompt"
                      ? "Activa el permiso para recibir avisos cuando haya algo nuevo o venza una entrega."
                      : "Las notificaciones del sistema funcionan en la app instalada en Android."}
              </p>
            </div>
            <Badge tone={permissionTone(permission)}>{permissionLabel(permission)}</Badge>
          </div>
          {isNative && permission === "prompt" && !campusState.demo && (
            <Button className="primary-button" onClick={() => void notifications.requestPermission()}>
              Permitir notificaciones
            </Button>
          )}
        </Card>
      </Section>

      <Section title="Novedades de Eminus">
        <Card>
          <Field name="notif-updates" className="switch-field" disabled={blocked}>
            <FieldLabel>Avisar cuando haya novedades</FieldLabel>
            <Switch
              checked={settings.updates}
              onCheckedChange={(v) => void notifications.updateSettings({ updates: Boolean(v) })}
            >
              <SwitchThumb />
            </Switch>
            <FieldDescription>
              Revisa periódicamente actividades nuevas, calificaciones y mensajes sin leer. Si no hay nada nuevo, no notifica.
            </FieldDescription>
          </Field>

          <Field disabled={blocked || !settings.updates}>
            <FieldLabel>Revisar cada</FieldLabel>
            <SegmentedControl
              className="scheme-control"
              aria-label="Frecuencia de revisión"
              value={String(settings.intervalMinutes)}
              onValueChange={(next) => {
                const n = Number(next)
                if (n === 15 || n === 30 || n === 60 || n === 120) {
                  void notifications.updateSettings({ intervalMinutes: n })
                }
              }}
            >
              <SegmentedControlIndicator />
              {intervals.map((item) => (
                <SegmentedControlItem key={item.value} value={String(item.value)}>
                  {item.label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </Field>
        </Card>

        <List>
          <Row
            leading={<Icon name="refresh" />}
            title={state.checking ? "Revisando novedades…" : "Buscar novedades ahora"}
            subtitle={checkSubtitle}
            chevron={false}
            onPress={campusState.demo || state.checking ? undefined : () => void notifications.checkForUpdates()}
          />
        </List>
        {state.error && <ErrorNote message={state.error} onRetry={() => void notifications.checkForUpdates()} />}
        <p className="profile-footnote">
          Android ajusta el momento exacto de las revisiones en segundo plano según la batería y la conexión.
        </p>
      </Section>

      <Section title="Recordatorios de entrega">
        <Card>
          <Field name="notif-reminders" className="switch-field" disabled={blocked}>
            <FieldLabel>Recordar entregas pendientes</FieldLabel>
            <Switch
              checked={settings.reminders}
              onCheckedChange={(v) => void notifications.updateSettings({ reminders: Boolean(v) })}
            >
              <SwitchThumb />
            </Switch>
            <FieldDescription>
              Se cancelan automáticamente cuando entregas o marcas la actividad como lista.
            </FieldDescription>
          </Field>

          <Field name="notif-24h" className="switch-field" disabled={blocked || !settings.reminders}>
            <FieldLabel>24 horas antes</FieldLabel>
            <Switch
              checked={settings.dayBefore}
              onCheckedChange={(v) => void notifications.updateSettings({ dayBefore: Boolean(v) })}
            >
              <SwitchThumb />
            </Switch>
          </Field>

          <Field name="notif-1h" className="switch-field" disabled={blocked || !settings.reminders}>
            <FieldLabel>1 hora antes</FieldLabel>
            <Switch
              checked={settings.hourBefore}
              onCheckedChange={(v) => void notifications.updateSettings({ hourBefore: Boolean(v) })}
            >
              <SwitchThumb />
            </Switch>
          </Field>

          <Field name="notif-10m" className="switch-field" disabled={blocked || !settings.reminders}>
            <FieldLabel>10 minutos antes</FieldLabel>
            <Switch
              checked={settings.tenMinutesBefore}
              onCheckedChange={(v) => void notifications.updateSettings({ tenMinutesBefore: Boolean(v) })}
            >
              <SwitchThumb />
            </Switch>
          </Field>
        </Card>

        {isNative && !campusState.demo && permission === "granted" && settings.reminders && state.exactAlarms !== "unsupported" && (
          <Card>
            <div className="notif-perm-row">
              <div className="notif-perm-copy">
                <p className="row-title">Avisos a la hora exacta</p>
                <p className="row-subtitle">
                  {state.exactAlarms === "granted"
                    ? "Los recordatorios llegan a la hora indicada."
                    : "Sin «Alarmas y recordatorios», Android puede retrasar los avisos, sobre todo los de entregas lejanas."}
                </p>
              </div>
              <Badge tone={state.exactAlarms === "granted" ? "success" : "warning"}>
                {state.exactAlarms === "granted" ? "Activados" : "Aproximados"}
              </Badge>
            </div>
            {state.exactAlarms !== "granted" && (
              <Button className="secondary-button" onClick={() => void notifications.requestExactAlarms()}>
                Permitir alarmas y recordatorios
              </Button>
            )}
          </Card>
        )}

        <p className="profile-footnote">
          Recordatorios programados actualmente: {state.scheduledCount}.
        </p>
      </Section>
    </Screen>
  )
}
