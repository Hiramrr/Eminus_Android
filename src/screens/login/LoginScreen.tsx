import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { campus } from "../../core/store"
import { Icon } from "../../ui/Icon"

export function LoginScreen() {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [keep, setKeep] = useState(true)
  const [error, setError] = useState<string>()

  const submit = async () => {
    setError(undefined)
    if (!username.trim() || !password) {
      setError("Escribe tu usuario y tu contraseña.")
      return
    }
    try {
      await campus.signIn(username, password, keep)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo entrar.")
    }
  }

  return (
    <div className="login">
      <div className="login-brand">
        <span className="login-logo">
          <Icon name="book" size={34} />
        </span>
        <h1>Eminus</h1>
        <p className="muted">Entra con tu cuenta de la Universidad Veracruzana.</p>
      </div>
      <form
        className="login-form"
        onSubmit={(e) => e.preventDefault()}
      >
        <Field name="username">
          <FieldLabel>Usuario</FieldLabel>
          <Input
            value={username}
            onValueChange={(v) => setUsername(String(v))}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="zs12345678"
          />
        </Field>
        <Field name="password">
          <FieldLabel>Contraseña</FieldLabel>
          <PasswordInput value={password} onValueChange={(v) => setPassword(String(v))}>
            <PasswordInputControl />
            <PasswordInputToggle aria-label="Mostrar contraseña" />
          </PasswordInput>
        </Field>
        <Field name="keep" className="switch-field">
          <FieldLabel>Mantener sesión iniciada</FieldLabel>
          <Switch checked={keep} onCheckedChange={(v) => setKeep(Boolean(v))}>
            <SwitchThumb />
          </Switch>
          <FieldDescription>Guarda tus datos cifrados en el almacén seguro de Android para renovar la sesión.</FieldDescription>
        </Field>
        {error && (
          <p className="error-note" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" className="primary-button" onClick={submit} pendingAnnouncement="Entrando">
          Entrar
        </Button>
        <Button className="link-button" onClick={() => campus.startDemo()}>
          Ver con datos de ejemplo
        </Button>
      </form>
      <p className="fine-print">Proyecto no oficial. Se conecta directamente a la API de Eminus.</p>
    </div>
  )
}
