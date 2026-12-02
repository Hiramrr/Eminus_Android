import { useRef, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input"
import { miuv, useMiUV } from "../../core/miuv"
import { useCampus } from "../../core/store"
import { ErrorNote } from "../../ui/kit"
import "./miuv.css"

export function MiUVSignInForm({ prefill = true, onSuccess }: { prefill?: boolean; onSuccess?: () => void }) {
  const state = useMiUV()
  const campusState = useCampus()
  const [user, setUser] = useState(() => (prefill && !state.demo ? campusState.username : ""))
  const [password, setPassword] = useState("")
  const [hideError, setHideError] = useState(false)
  const submitting = useRef(false)

  const error = hideError || state.loading ? undefined : state.error
  const canSubmit = user.trim().length > 0 && password.length > 0 && !state.loading

  const submit = async () => {
    if (!canSubmit || submitting.current) return
    submitting.current = true
    setHideError(true)
    try {
      await miuv.refresh(user.trim(), password)
      setHideError(false)
      if (!miuv.get().needsPassword && !miuv.get().error) {
        setPassword("")
        onSuccess?.()
      }
    } finally {
      submitting.current = false
    }
  }

  return (
    <form
      className="miuv-signin-form"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div>
        <h3>Entrar con tu cuenta institucional</h3>
        <p className="miuv-signin-note">
          Usa tu cuenta de la UV para consultar tu credencial, horario y calificaciones.
        </p>
      </div>

      <Field name="miuvUser" disabled={state.loading}>
        <FieldLabel>Usuario o matrícula</FieldLabel>
        <Input
          value={user}
          onValueChange={(v) => {
            setUser(String(v))
            setHideError(true)
          }}
          placeholder="zs12345678"
          autoComplete="username"
          autoCapitalize="none"
          required
          autoCorrect="off"
        />
      </Field>

      <Field name="miuvPassword" disabled={state.loading}>
        <FieldLabel>Contraseña</FieldLabel>
        <PasswordInput
          required
          autoComplete="current-password"
          value={password}
          onValueChange={(v) => {
            setPassword(String(v))
            setHideError(true)
          }}
        >
          <PasswordInputControl />
          <PasswordInputToggle aria-label="Mostrar contraseña" />
        </PasswordInput>
      </Field>

      {error && <ErrorNote message={error} />}

      <Button
        type="submit"
        className="primary-button"
        disabled={!canSubmit}
        pendingAnnouncement="Consultando MiUV"
      >
        {state.loading ? "Consultando MiUV…" : "Entrar a MiUV"}
      </Button>
    </form>
  )
}
