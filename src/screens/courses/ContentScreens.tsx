import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@ui-sdk/react/accordion"
import { useNav, type ScreenProps } from "../../app/nav"
import { identifier } from "../../core/models"
import { plainText } from "../../core/richtext"
import { useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Card, List, Row, Section } from "../../ui/kit"
import { elementKind, plural, resource, type Resource } from "./resources"
import { sampleElement, sampleElements, sampleUnits } from "./samples"
import { api, CoursePage, Files, Heading, LoadState, memo, ResourceText, useCourse, useLoad } from "./shared"

const elementKey = (courseID: string, id: string) => `element:${courseID}:${id}`

function UnitElements({ courseID, unitID }: { courseID: string; unitID: string }) {
  const demo = useCampus().demo
  const nav = useNav()
  const load = useLoad<Resource[]>(
    async () =>
      demo
        ? sampleElements(unitID)
        : (await api().elements(courseID, unitID)).map((row, i) => resource(row, `Recurso ${i + 1}`)),
    [demo, courseID, unitID],
  )
  return (
    <LoadState load={load} isEmpty={(v) => !v.length} empty={{ icon: "file", title: "Sin contenido" }} label="Cargando recursos…">
      {(items) => (
        <List>
          {items.map((item) => {
            const kind = elementKind(item)
            const preview = plainText(item.text)
            return (
              <Row
                key={item.id}
                leading={<Icon name={kind.icon} />}
                title={plainText(item.title) || item.title}
                subtitle={[kind.label, item.files.length ? plural(item.files.length, "adjunto", "adjuntos") : ""].filter(Boolean).join(" · ")}
                detail={preview ? <span className="course-clamp">{preview}</span> : undefined}
                onPress={() => {
                  memo.set(elementKey(courseID, item.id), item)
                  nav.push({ screen: "courseElement", params: { courseID, elementID: item.id } })
                }}
              />
            )
          })}
        </List>
      )}
    </LoadState>
  )
}

export function CourseContentScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const course = useCourse(courseID)
  const demo = useCampus().demo
  const load = useLoad<Resource[]>(
    async () =>
      demo ? sampleUnits() : (await api().units(courseID)).map((row, i) => resource(row, `Unidad ${i + 1}`)),
    [demo, courseID],
  )
  return (
    <CoursePage course={course} title="Contenido" onRefresh={load.reload}>
      <LoadState load={load} label="Cargando contenido…">
        {(units) => {
          const others = units.filter((u) => u.id !== "0")
          return (
            <Accordion multiple defaultValue={["0"]} className="course-accordion">
              <AccordionItem value="0">
                <AccordionHeader>
                  <AccordionTrigger>
                    <Heading icon="today" title="Inicio del curso" />
                  </AccordionTrigger>
                </AccordionHeader>
                <AccordionPanel>
                  <UnitElements courseID={courseID} unitID="0" />
                </AccordionPanel>
              </AccordionItem>
              {others.length > 0 && <p className="course-accordion-label">{`Unidades · ${others.length}`}</p>}
              {others.map((unit, i) => (
                <AccordionItem key={unit.id} value={unit.id}>
                  <AccordionHeader>
                    <AccordionTrigger>
                      <Heading
                        icon="archive"
                        eyebrow={`Unidad ${i + 1}`}
                        title={plainText(unit.title) || unit.title}
                        subtitle={plainText(unit.text) || undefined}
                      />
                    </AccordionTrigger>
                  </AccordionHeader>
                  <AccordionPanel>
                    <UnitElements courseID={courseID} unitID={unit.id} />
                  </AccordionPanel>
                </AccordionItem>
              ))}
            </Accordion>
          )
        }}
      </LoadState>
    </CoursePage>
  )
}

export function CourseElementScreen({ params }: ScreenProps) {
  const courseID = params.courseID ?? ""
  const elementID = params.elementID ?? ""
  const course = useCourse(courseID)
  const demo = useCampus().demo
  const known = memo.get(elementKey(courseID, elementID))
  const load = useLoad<Resource>(async () => {
    if (demo) {
      const sample = sampleElement(elementID) ?? known
      if (!sample) throw new Error("Este recurso ya no está disponible.")
      return sample
    }
    if (!identifier(elementID)) throw new Error("Este recurso ya no está disponible.")
    const item = resource(await api().element(courseID, elementID), "Recurso")
    if (item.title === "Recurso" && known) item.title = known.title
    if (!item.files.length && known?.files.length) item.files = known.files
    return item
  }, [demo, courseID, elementID])
  const item = load.value ?? known
  const kind = item ? elementKind(item) : undefined
  return (
    <CoursePage course={course} title="Contenido" onRefresh={load.reload}>
      {item && kind && (
        <Card>
          <Heading icon={kind.icon} title={plainText(item.title) || item.title} subtitle={kind.label} />
          <ResourceText html={item.text} link={item.link} />
        </Card>
      )}
      <LoadState load={load} label="Cargando recurso…">
        {(value) =>
          value.files.length > 0 && (
            <Section>
              <Files files={value.files} />
            </Section>
          )
        }
      </LoadState>
    </CoursePage>
  )
}
