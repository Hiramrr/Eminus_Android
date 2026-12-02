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
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()

  const submit = async () => {
    if (loading) return
    setError(undefined)
    if (!username.trim() || !password) {
      setError("Escribe tu usuario y tu contraseña.")
      return
    }
    setLoading(true)
    try {
      await campus.signIn(username, password, keep)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo entrar.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login">
        <div className="login-brand">
          <img className="login-logo" src="/uv-logo.png" alt="Universidad Veracruzana" width="68" height="68" />
          <h1>Eminus</h1>
          <p className="login-subtitle">Para estudiantes de la Universidad Veracruzana</p>
          <p className="login-fine-print">Aplicación no oficial</p>
        </div>

        <form className="login-card" onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}>
          <div className="login-fields">
            <Field name="username" className="login-field">
              <FieldLabel>Usuario o matrícula</FieldLabel>
              <div className="login-input-wrap">
                <Icon name="person" size={18} className="login-input-icon" />
                <Input
                  value={username}
                  onValueChange={(v) => {
                    setUsername(String(v))
                    if (error) setError(undefined)
                  }}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="zs12345678"
                />
              </div>
            </Field>
            <Field name="password" className="login-field">
              <FieldLabel>Contraseña</FieldLabel>
              <div className="login-input-wrap">
                <Icon name="lock" size={18} className="login-input-icon" />
                <PasswordInput
                  autoComplete="current-password"
                  value={password}
                  onValueChange={(v) => {
                    setPassword(String(v))
                    if (error) setError(undefined)
                  }}
                >
                  <PasswordInputControl placeholder="Tu contraseña" />
                  <PasswordInputToggle aria-label="Mostrar contraseña" />
                </PasswordInput>
              </div>
            </Field>
          </div>

          <Field name="keep" className="switch-field">
            <FieldLabel>Mantener sesión iniciada</FieldLabel>
            <Switch checked={keep} onCheckedChange={(v) => setKeep(Boolean(v))}>
              <SwitchThumb />
            </Switch>
            <FieldDescription>Renueva tu sesión automáticamente en este dispositivo.</FieldDescription>
          </Field>

          {error && (
            <p className="login-error" role="alert">
              <Icon name="alert" size={17} />
              <span>{error}</span>
            </p>
          )}

          <Button type="submit" className="primary-button" disabled={loading}>
            {loading ? "Entrando…" : "Iniciar sesión"}
          </Button>
        </form>
      </div>
    </div>
  )
}
