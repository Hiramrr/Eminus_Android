import type { MiUVSession, MiUVSnapshot } from "./miuv"

const SAMPLE_QR =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABUAAAAVCAAAAACMfPpKAAAAaklEQVR4nF1QQRIAIQji/59mxwiktUtiIASoOIeEi1MHhSbUTd1cPAsKFKPfSuki1s2odsL8tWAX25h/9jHUlbNVP0IkZBsvFW7W12YnywUet02Q6X+262t/kE5ZvxOoUeN8dcEELw+V9QOp6Nwk26wYFwAAAABJRU5ErkJggg=="

function formatDMY(offsetDays: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  return `${dd}/${mm}/${d.getFullYear()}`
}

function session(
  weekday: number,
  time: string,
  building: string,
  room: string,
  teacher = "ANA LÓPEZ RUIZ",
  email = "alopez@uv.mx",
): MiUVSession {
  return { weekday, time, building, room, teacher, email }
}

export function sampleMiUVSnapshot(): MiUVSnapshot {
  const weekdays = [1, 2, 3, 4, 5]
  return {
    card: {
      name: "Alex Ejemplo Pérez",
      program: "Ingeniería de Software",
      campus: "Xalapa",
      enrollment: "S00000000",
      validity: "AGO-ENE 2027",
      qr: SAMPLE_QR,
    },
    classes: [
      {
        id: "10002",
        name: "CIENCIA DE DATOS",
        nrc: "10002",
        credits: "6",
        modality: "Presencial",
        situation: "ORDINARIO",
        sessions: weekdays.map((day) => session(day, "09:00-10:59", "ECONEX", "AULA 105")),
      },
      {
        id: "10001",
        name: "INTERNET DE LAS COSAS",
        nrc: "10001",
        credits: "8",
        modality: "Presencial",
        situation: "ORDINARIO",
        sessions: weekdays.map((day) => session(day, "11:00-12:59", "FEI", "F102")),
      },
      {
        id: "10003",
        name: "INGENIERÍA DE REQUERIMIENTOS",
        nrc: "10003",
        credits: "6",
        modality: "Presencial",
        situation: "ORDINARIO",
        sessions: [1, 3, 5].map((day) =>
          session(day, "13:00-14:59", "FEI", "F104", "LUIS RUIZ SOTO", "lruiz@uv.mx"),
        ),
      },
    ],
    progress: {
      total: 360,
      earned: 292,
      remaining: 68,
      areas: [
        { name: "Área de formación básica general", required: 20, earned: 20, percent: 100 },
        { name: "Iniciación a la disciplina", required: 57, earned: 57, percent: 100 },
        { name: "Área de formación disciplinaria", required: 213, earned: 197, percent: 92 },
        { name: "Área de formación terminal", required: 52, earned: 0, percent: 0 },
        { name: "Área de formación de elección libre", required: 18, earned: 18, percent: 100 },
      ],
    },
    periods: [
      {
        id: "202701",
        name: "AGOSTO 2026 - ENERO 2027",
        grades: [
          {
            id: "10001-INTERNET DE LAS COSAS",
            course: "10001-INTERNET DE LAS COSAS",
            status: "Sin Calificar",
            inKardex: false,
            date: "",
            attempt: "PRIMERA",
            exam: "",
            credits: "8",
          },
          {
            id: "10002-CIENCIA DE DATOS",
            course: "10002-CIENCIA DE DATOS",
            status: "Sin Calificar",
            inKardex: false,
            date: "",
            attempt: "PRIMERA",
            exam: "",
            credits: "6",
          },
          {
            id: "10003-INGENIERÍA DE REQUERIMIENTOS",
            course: "10003-INGENIERÍA DE REQUERIMIENTOS",
            status: "Sin Calificar",
            inKardex: false,
            date: "",
            attempt: "PRIMERA",
            exam: "",
            credits: "6",
          },
        ],
      },
      {
        id: "202651",
        name: "FEBRERO - JULIO 2026",
        grades: [
          {
            id: "49104-CIBERSEGURIDAD APLICADA",
            course: "49104-CIBERSEGURIDAD APLICADA",
            grade: "10",
            status: "",
            inKardex: true,
            date: "22/06/2026",
            attempt: "PRIMERA",
            exam: "ORDINARIO",
            credits: "9",
          },
          {
            id: "48913-DESARROLLO MÓVIL",
            course: "48913-DESARROLLO MÓVIL",
            grade: "9",
            status: "",
            inKardex: true,
            date: "17/06/2026",
            attempt: "PRIMERA",
            exam: "ORDINARIO",
            credits: "8",
          },
          {
            id: "48920-ARQUITECTURA DE SOFTWARE",
            course: "48920-ARQUITECTURA DE SOFTWARE",
            grade: "9",
            status: "",
            inKardex: true,
            date: "15/06/2026",
            attempt: "PRIMERA",
            exam: "ORDINARIO",
            credits: "8",
          },
        ],
      },
    ],
    exams: [
      {
        id: "10001INTERNET DE LAS COSAS",
        nrc: "10001",
        course: "INTERNET DE LAS COSAS",
        teacher: "ANA LÓPEZ RUIZ",
        ordinary: formatDMY(5),
        ordinaryTime: "11:00",
        extraordinary: formatDMY(16),
        title: formatDMY(23),
        building: "FEI",
        room: "F102",
      },
      {
        id: "10002CIENCIA DE DATOS",
        nrc: "10002",
        course: "CIENCIA DE DATOS",
        teacher: "ANA LÓPEZ RUIZ",
        ordinary: formatDMY(12),
        ordinaryTime: "09:00",
        extraordinary: "",
        title: "",
        building: "ECONEX",
        room: "AULA 105",
      },
      {
        id: "48913DESARROLLO MÓVIL",
        nrc: "48913",
        course: "DESARROLLO MÓVIL",
        teacher: "LUIS RUIZ SOTO",
        ordinary: formatDMY(-40),
        ordinaryTime: "10:00",
        extraordinary: "",
        title: "",
        building: "FEI",
        room: "F104",
      },
    ],
    updated: Date.now() - 240_000,
  }
}
