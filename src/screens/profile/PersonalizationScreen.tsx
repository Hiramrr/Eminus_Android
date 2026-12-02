import { useEffect, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { defaultAppearance, loadAppearance, saveAppearance, type AppearanceSettings } from "../../app/appearance"
import { titleCase } from "../../core/models"
import { useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card, Screen, Section } from "../../ui/kit"
import { schemes, themes } from "./themes"
import "./profile.css"

function initialAppearance(): AppearanceSettings {
  const { theme, scheme } = document.documentElement.dataset
  return {
    theme: theme || defaultAppearance.theme,
    scheme: scheme === "light" || scheme === "dark" ? scheme : "system",
  }
}

export function PersonalizationScreen() {
  const state = useCampus()
  const [settings, setSettings] = useState<AppearanceSettings>(initialAppearance)

  useEffect(() => {
    let active = true
    void loadAppearance().then((saved) => {
      if (active) setSettings(saved)
    })
    return () => {
      active = false
    }
  }, [])

  const update = (patch: Partial<AppearanceSettings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    void saveAppearance(next)
  }

  const greetingName = state.profile?.firstName ? titleCase(state.profile.firstName.split(" ")[0]!) : "estudiante"
  const isDefault = settings.theme === defaultAppearance.theme && settings.scheme === defaultAppearance.scheme

  return (
    <Screen title="Personalización">
      <Section title="Vista previa">
        <Card tone="accent">
          <div className="preview-card">
            <p className="preview-greeting">Hola, {greetingName}</p>
            <div className="preview-activity">
              <span className="preview-icon" aria-hidden="true">
                <Icon name="book" size={20} />
              </span>
              <div>
                <p className="row-title">Tu próxima actividad</p>
                <p className="row-subtitle">Así se ven los colores y tarjetas de tu agenda.</p>
              </div>
            </div>
            <div className="preview-footer">
              <Badge tone="accent">Hoy, 23:59</Badge>
              <span className="preview-cta">Entregar</span>
            </div>
          </div>
        </Card>
      </Section>

      <Section title="Apariencia">
        <Field>
          <FieldLabel>Modo de color</FieldLabel>
          <SegmentedControl
            className="scheme-control"
            value={settings.scheme}
            onValueChange={(next) => {
              if (next === "system" || next === "light" || next === "dark") {
                update({ scheme: next })
              }
            }}
          >
            <SegmentedControlIndicator />
            {schemes.map((option) => (
              <SegmentedControlItem key={option.value} value={option.value}>
                {option.label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <FieldDescription>
            {settings.theme === "oled" && settings.scheme !== "light"
              ? "El tema OLED usa negro puro en modo oscuro."
              : "Sistema sigue la apariencia configurada en tu dispositivo."}
          </FieldDescription>
        </Field>
      </Section>

      <Section title="Temas">
        <Field>
          <FieldLabel>Tema de color</FieldLabel>
          <RadioGroup
            className="theme-grid"
            value={settings.theme}
            onValueChange={(next) => {
              if (next) update({ theme: next })
            }}
          >
            {themes.map((option) => {
              const forceDarkSwatch = Boolean(option.forcesDark && settings.scheme !== "light")
              const swatchVars = {
                "--swatch-accent": forceDarkSwatch
                  ? option.accentDark
                  : `light-dark(${option.accentLight}, ${option.accentDark})`,
                "--swatch-bg": forceDarkSwatch ? option.bgDark : `light-dark(${option.bgLight}, ${option.bgDark})`,
                "--swatch-surface": forceDarkSwatch
                  ? option.surfaceDark
                  : `light-dark(${option.surfaceLight}, ${option.surfaceDark})`,
              } as React.CSSProperties
              return (
                <label key={option.id} className="theme-option">
                  <span className="theme-swatch" style={swatchVars} aria-hidden="true">
                    <span className="theme-swatch-card">
                      <span className="theme-swatch-pill" />
                    </span>
                  </span>
                  <span className="theme-option-footer">
                    <span>{option.name}</span>
                    <Radio value={option.id}>
                      <RadioIndicator />
                    </Radio>
                  </span>
                </label>
              )
            })}
          </RadioGroup>
        </Field>
      </Section>

      <Button
        className="secondary-button profile-reset"
        disabled={isDefault}
        onClick={() => update(defaultAppearance)}
      >
        Restablecer personalización
      </Button>
    </Screen>
  )
}
