import { plainTextToHTML, type CampusFile } from "../../core/models"
import type { ExamInfo, Resource, Tracking } from "./resources"

// Fictional course pages for demo mode, ported from CoursePageSamples.swift.
const hour = 3_600_000

const item = (id: string, title: string, extra: Partial<Resource> = {}): Resource => ({
  id,
  title,
  subtitle: "",
  text: "",
  files: [],
  unread: false,
  responses: [],
  ...extra,
})

const guide: CampusFile = { id: "sample-guide", name: "Guía de prácticas.pdf", url: "https://example.com/guia.pdf", size: 482_000 }

export const sampleUnits = (): Resource[] => [
  item("sample-unit-1", "Introducción a las redes", { text: "Conceptos, lecturas y práctica guiada." }),
  item("sample-unit-2", "Protocolos y servicios", { text: "Direccionamiento, DNS y herramientas de diagnóstico." }),
]

export function sampleElements(unit: string): Resource[] {
  if (unit === "0") {
    return [item("sample", "Instrucciones del curso", { text: "<p>Aquí aparecen los materiales publicados por el docente.</p>" })]
  }
  if (unit === "sample-unit-2") {
    return [
      item("dns", "Introducción a DNS", {
        text: "<p>Revisa los tipos de registros antes de hacer la práctica.</p>",
        link: "https://www.iana.org/help/nameserver-requirements",
      }),
    ]
  }
  return [
    item("notes", "Conceptos de redes", {
      text: "<h2>Antes de empezar</h2><p>Una red permite intercambiar datos entre dispositivos. En esta unidad veremos cómo se identifican y se conectan.</p><ul><li>Identifica la dirección IP de tu equipo.</li><li>Describe qué hace el <strong>router</strong>.</li></ul>",
    }),
    item("handout", "Guía de prácticas", { text: "<p>Descarga la guía para preparar el primer ejercicio.</p>", files: [guide] }),
    item("video", "Cómo funciona internet", {
      text: "<p>Repasa cómo se enrutan los paquetes.</p>",
      link: "https://www.youtube.com/watch?v=Dxcc6ycZ73M",
    }),
  ]
}

export function sampleElement(id: string): Resource | undefined {
  return ["0", "sample-unit-1", "sample-unit-2"].flatMap(sampleElements).find((e) => e.id === id)
}

export function sampleMembers(teacher: string): Resource[] {
  const now = Date.now()
  return [
    item("teacher", teacher, { subtitle: "Facilitador", email: "docente@uv.mx", lastAccess: now - hour }),
    item("student", "Ana Sofía Martínez López", { subtitle: "Estudiante", email: "zs00000000@estudiantes.uv.mx" }),
    item("student-2", "Diego Cruz Ramos", { subtitle: "Estudiante", email: "zs00000001@estudiantes.uv.mx", lastAccess: now - 2 * hour }),
  ]
}

export function sampleForums(teacher: string): Resource[] {
  const now = Date.now()
  const reply = item("forum-reply", "Respuesta", {
    author: teacher,
    date: now - 12 * hour,
    text: "<p>Sí. Incluye cuándo lo observaste y cómo lo resolviste.</p>",
  })
  const comment = item("forum-comment", "Comentario", {
    author: "Ana Sofía Martínez López",
    date: now - 24 * hour,
    text: "<p>¿Podemos hablar de un problema con la red de casa?</p>",
    responses: [reply],
  })
  return [
    item("forum-discussion", "Problemas de conexión", {
      text: "<p>Describe un problema de red que hayas observado y cómo lo diagnosticarías.</p>",
      responses: [comment],
      commentCount: 2,
      newCommentCount: 1,
    }),
    item("forum-questions", "Dudas sobre las prácticas", {
      text: "<p>Comparte tus preguntas sobre las guías y los ejercicios de la unidad.</p>",
      commentCount: 0,
    }),
  ]
}

export function sampleMessages(teacher: string): Resource[] {
  const now = Date.now()
  const reply = item("mail-reply", "Respuesta", {
    author: "Ana Sofía Martínez López",
    date: now - 8 * hour,
    text: "<p>Gracias. Revisaré la primera práctica antes de la sesión.</p>",
  })
  return [
    item("sample-message", "Material para la próxima clase", {
      author: teacher,
      date: now - 10 * hour,
      text: "<p>Lee la guía adjunta antes de clase. Revisaremos el ejercicio de la primera página.</p>",
      files: [guide],
      unread: true,
      replyTo: {},
      responses: [reply],
    }),
    item("sample-news", "Bienvenida al curso", {
      author: teacher,
      date: now - 48 * hour,
      text: "<p>El programa y las fechas de evaluación están en Contenido.</p>",
      replyTo: {},
    }),
  ]
}

export function sampleExams(): ExamInfo[] {
  const now = Date.now()
  const exam = (id: string, title: string, from: number, to: number, minutes: number, grade: string): ExamInfo => ({
    id,
    title,
    description: "",
    start: now + from * hour,
    end: now + to * hour,
    startLabel: new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(now + from * hour),
    endLabel: new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(now + to * hour),
    duration: `${minutes} min`,
    grade,
    files: [],
  })
  return [
    exam("exam-1", "Protocolos de red", -2, 24, 45, "Sin calificación"),
    exam("exam-2", "Direccionamiento y DNS", 72, 96, 60, "Sin calificación"),
    exam("exam-3", "Conceptos básicos", -72, -24, 30, "Calificación: 9 / 10"),
  ]
}

export function sampleTracking(): Tracking {
  const entry = (id: string, title: string, detail: string, done: boolean) => ({ id, title, detail, done, text: "", files: [] })
  return {
    resources: "3 / 5",
    points: "28 / 50",
    groups: [
      {
        key: "actividades",
        title: "Actividades",
        icon: "checklist",
        items: [
          entry("actividades1", "Diagnóstico de red", "10 de 10 puntos · Realizada", true),
          entry("actividades2", "Práctica de DNS", "Sin realizar", false),
        ],
      },
      { key: "foros", title: "Foros", icon: "chat", items: [entry("foros1", "Problemas de conexión", "9 de 10 puntos · Realizado", true)] },
      {
        key: "examenes",
        title: "Exámenes",
        icon: "exam",
        items: [
          entry("examenes1", "Conceptos básicos", "9 de 10 puntos · Realizado", true),
          entry("examenes2", "Direccionamiento y DNS", "Sin realizar", false),
        ],
      },
    ],
  }
}

export function sampleLounges(): Resource[] {
  const now = Date.now()
  return [
    item("room-teams", "Asesoría semanal", { date: now + 24 * hour, link: "https://teams.microsoft.com/" }),
    item("room-zoom", "Revisión de prácticas", { date: now + 72 * hour, link: "https://zoom.us/" }),
    item("room-meet", "Tutoría de redes", { date: now + 96 * hour, link: "https://meet.google.com/" }),
  ]
}

export function samplePost(text: string): Resource {
  return item(`local-${Date.now()}`, "Comentario", { author: "Tú", date: Date.now(), text: plainTextToHTML(text) })
}
