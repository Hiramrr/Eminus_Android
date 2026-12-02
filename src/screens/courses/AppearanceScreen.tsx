import { useState, type CSSProperties } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Radio, RadioGroup } from "@ui-sdk/react/radio"
import { useNav, type ScreenProps } from "../../app/nav"
import { courseIcon, courseTitle, type CourseAppearance } from "../../core/models"
import { campus, useCampus } from "../../core/store"
import { Icon, iconNames } from "../../ui/Icon"
import { Card, CourseMark, Section } from "../../ui/kit"
import { CoursePage, useCourse } from "./shared"

export const palette: { color: string; title: string }[] = [
  { color: "#0A84FF", title: "Azul" },
  { color: "#5856D6", title: "Índigo" },
  { color: "#AF52DE", title: "Morado" },
  { color: "#34C759", title: "Verde" },
  { color: "#30B0C7", title: "Turquesa" },
  { color: "#FF9500", title: "Naranja" },
  { color: "#FF2D55", title: "Rosa" },
  { color: "#FF3B30", title: "Rojo" },
  { color: "#8E8E93", title: "Gris" },
]

export const courseIcons: { icon: string; title: string }[] = [
  { icon: "book", title: "Libro" },
  { icon: "library", title: "Libros" },
  { icon: "grades", title: "Estudios" },
  { icon: "network", title: "Redes" },
  { icon: "database", title: "Datos" },
  { icon: "code", title: "Programación" },
  { icon: "cpu", title: "Electrónica" },
  { icon: "function", title: "Matemáticas" },
  { icon: "chart", title: "Estadística" },
  { icon: "bolt", title: "Electricidad" },
  { icon: "flask", title: "Laboratorio" },
  { icon: "language", title: "Idiomas" },
  { icon: "shield", title: "Seguridad" },
  { icon: "brush", title: "Arte" },
  { icon: "health", title: "Salud" },
  { icon: "trend", title: "Economía" },
  { icon: "research", title: "Investigación" },
  { icon: "columns", title: "Humanidades" },
  { icon: "map", title: "Geografía" },
  { icon: "people", title: "Trabajo en equipo" },
  { icon: "chat", title: "Comunicación" },
  { icon: "video", title: "Multimedia" },
].filter((i) => iconNames.includes(i.icon))

const ORIGINAL = "original"
const AUTO = "auto"

export function CourseAppearanceScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const course = useCourse(courseID)
  const nav = useNav()
  const saved = useCampus().appearances[courseID]
  const [appearance, setAppearance] = useState<CourseAppearance>(saved ?? {})
  const changed = (appearance.color ?? "") !== (saved?.color ?? "") || (appearance.icon ?? "") !== (saved?.icon ?? "")
  const isDefault = !appearance.color && !appearance.icon

  if (!course) return <CoursePage title="Icono y color">{null}</CoursePage>
  const base = { ...course, appearance: undefined }
  const preview = { ...course, appearance }
  const iconTitle = appearance.icon ? (courseIcons.find((i) => i.icon === appearance.icon)?.title ?? "Icono personalizado") : "Icono automático"
  const colorTitle = appearance.color ? (palette.find((p) => p.color === appearance.color)?.title ?? "Color personalizado") : "Color original"

  return (
    <CoursePage course={preview} title="Icono y color">
      <Card>
        <div className="course-appearance-preview" aria-label={`Vista previa de ${courseTitle(course)}: ${iconTitle}, ${colorTitle}`} role="img">
          <CourseMark course={preview} size={64} />
          <div>
            <strong>{courseTitle(course)}</strong>
            <p className="muted">{`${iconTitle} · ${colorTitle}`}</p>
          </div>
        </div>
      </Card>

      <Section title="Color">
        <Card>
          <Field>
            <FieldLabel className="visually-hidden">Color del curso</FieldLabel>
            <RadioGroup
              className="course-swatches"
              value={appearance.color ?? ORIGINAL}
              onValueChange={(v) => setAppearance((a) => ({ ...a, color: !v || v === ORIGINAL ? undefined : v }))}
            >
              <Radio
                value={ORIGINAL}
                aria-label="Color original"
                className="course-swatch"
                style={{ "--swatch": base.color ?? "#1697A6" } as CSSProperties}
              />
              {palette.map((p) => (
                <Radio key={p.color} value={p.color} aria-label={p.title} className="course-swatch" style={{ "--swatch": p.color } as CSSProperties} />
              ))}
            </RadioGroup>
          </Field>
        </Card>
      </Section>

      <Section title="Icono">
        <Card>
          <Field>
            <FieldLabel className="visually-hidden">Icono del curso</FieldLabel>
            <RadioGroup
              className="course-icons"
              value={appearance.icon ?? AUTO}
              onValueChange={(v) => setAppearance((a) => ({ ...a, icon: !v || v === AUTO ? undefined : v }))}
            >
              <Radio value={AUTO} aria-label="Automático" className="course-icon-option">
                <Icon name={courseIcon(base)} size={22} />
                <span className="course-icon-auto">Auto</span>
              </Radio>
              {courseIcons.map((i) => (
                <Radio key={i.icon} value={i.icon} aria-label={i.title} className="course-icon-option">
                  <Icon name={i.icon} size={22} />
                </Radio>
              ))}
            </RadioGroup>
          </Field>
        </Card>
      </Section>

      <div className="course-actions">
        <Button
          className="primary-button"
          disabled={!changed}
          onClick={() => {
            campus.setAppearance(courseID, isDefault ? undefined : appearance)
            campus.notify("Se guardó el icono y el color del curso.", "success")
            nav.pop()
          }}
        >
          Guardar
        </Button>
        <Button className="secondary-button" disabled={isDefault} onClick={() => setAppearance({})}>
          Restablecer icono y color
        </Button>
        <p className="course-note">Se guarda en este dispositivo para tu cuenta. No cambia el curso en Eminus.</p>
      </div>
    </CoursePage>
  )
}
