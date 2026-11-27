import type { Activity, Course, Profile } from "./models"

// Fictional data for demo mode (?demo in the browser, or the demo button on the login screen).
export const sampleProfile: Profile = {
  firstName: "Alejandra",
  lastNames: "Gómez Ramírez",
  email: "zs21000000@estudiantes.uv.mx",
}

const hour = 3_600_000
const day = 24 * hour

export function sampleCourses(): Course[] {
  const end = Date.now() + 60 * day
  return [
    { id: "101", title: "REDES DE COMPUTADORAS (22201)", teacher: "MARTÍNEZ LÓPEZ JORGE", current: true, endsAt: end, favorite: true, color: "#1697A6" },
    { id: "102", title: "BASES DE DATOS (22202)", teacher: "HERNÁNDEZ CRUZ MARÍA ELENA", current: true, endsAt: end, favorite: false, color: "#6B4FBB" },
    { id: "103", title: "CÁLCULO INTEGRAL (22203)", teacher: "RAMOS PÉREZ LUIS", current: true, endsAt: end, favorite: false, color: "#C2410C" },
    { id: "104", title: "INGLÉS II (22204)", teacher: "SMITH NAVARRO ANA", current: true, endsAt: end, favorite: false, color: "#15803D" },
    { id: "105", title: "PROGRAMACIÓN WEB (22205)", teacher: "TORRES DÍAZ CARLOS", current: true, endsAt: end, favorite: false, color: "#B91C1C" },
    { id: "090", title: "ÁLGEBRA LINEAL (21101)", teacher: "VEGA ROJAS PATRICIA", current: false, endsAt: Date.now() - 120 * day, favorite: false, color: "#475569" },
  ]
}

export function sampleActivities(): Activity[] {
  const now = Date.now()
  const a = (courseID: string, remoteID: string, title: string, deadline: number | undefined, extra: Partial<Activity> = {}): Activity => ({
    id: `${courseID}-${remoteID}`,
    courseID,
    remoteID,
    title,
    deadline,
    submitted: false,
    ...extra,
  })
  return [
    a("101", "1", "Práctica 3: subredes VLSM", now + 5 * hour, { maximumGrade: 10 }),
    a("101", "2", "Cuestionario capa de transporte", now + 1 * day + 2 * hour, { maximumGrade: 10 }),
    a("101", "3", "Reporte de laboratorio 2", now - 3 * day, { submitted: true, submittedAt: now - 4 * day, grade: 9.5, maximumGrade: 10, reviewedAt: now - 2 * day }),
    a("102", "4", "Modelo entidad-relación del proyecto", now + 3 * day, { maximumGrade: 20 }),
    a("102", "5", "Consultas SQL avanzadas", now - 1 * day, { maximumGrade: 10 }),
    a("102", "6", "Normalización hasta 3FN", now - 10 * day, { submitted: true, submittedAt: now - 11 * day, grade: 8, maximumGrade: 10, reviewedAt: now - 8 * day }),
    a("103", "7", "Tarea 5: integrales por partes", now + 6 * day, { maximumGrade: 10 }),
    a("103", "8", "Examen parcial 1 (entrega de procedimiento)", now - 15 * day, { submitted: true, grade: 7.2, maximumGrade: 10, reviewedAt: now - 12 * day }),
    a("104", "9", "Essay: my ideal job", now + 12 * day, { maximumGrade: 100 }),
    a("104", "10", "Listening practice unit 4", now - 6 * day, { submitted: true, grade: 0, maximumGrade: 10, reviewedAt: now - 5 * day }),
    a("105", "11", "Proyecto final: avance 1", now + 20 * day, { maximumGrade: 30 }),
    a("105", "12", "Lectura sobre accesibilidad web", undefined),
  ]
}
