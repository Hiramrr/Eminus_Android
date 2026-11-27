import { request, type HttpResponse } from "./http"
import { readToken, sealPassword } from "./crypto"
import {
  epoch,
  flag,
  identifier,
  IMAGE_BASE,
  mediaURL,
  num,
  plainTextToHTML,
  rows,
  str,
  type Activity,
  type ActivityContent,
  type CampusFile,
  type Course,
  type Profile,
  type Row,
} from "./models"

export const NEW_API = "https://eminus.uv.mx/eminusapi8/api"
export const LEGACY_API = "https://eminus.uv.mx/eminusapi/api"

export type EminusErrorKind = "signedOut" | "forbidden" | "invalid" | "http" | "network" | "credentials" | "tooMany" | "passwordChange"

export class EminusError extends Error {
  kind: EminusErrorKind
  status?: number
  constructor(kind: EminusErrorKind, status?: number) {
    super(messages[kind](status))
    this.kind = kind
    this.status = status
  }
}

const messages: Record<EminusErrorKind, (s?: number) => string> = {
  signedOut: () => "Tu sesión venció. Vuelve a entrar a Eminus.",
  forbidden: () => "Eminus no permite consultar esta sección con tu cuenta.",
  invalid: () => "Eminus devolvió una respuesta que no se pudo leer.",
  http: (s) => `Eminus no pudo completar la consulta. Código ${s}.`,
  network: () => "No se pudo conectar con Eminus. Revisa tu conexión e inténtalo de nuevo.",
  credentials: () => "Usuario o contraseña incorrectos. Revísalos e inténtalo de nuevo.",
  tooMany: () => "Eminus recibió demasiados intentos. Espera unos minutos y vuelve a intentarlo.",
  passwordChange: () => "Eminus pide cambiar tu contraseña. Cámbiala en el portal de la UV y vuelve a entrar.",
}

export interface Grant {
  token: string
  exp?: number
  account?: string
}

export async function signIn(username: string, password: string): Promise<Grant> {
  const sealed = await sealPassword(password)
  let res: HttpResponse
  try {
    res = await request({
      url: `${LEGACY_API}/auth`,
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      data: { username: username.trim(), password: sealed },
    })
  } catch {
    throw new EminusError("network")
  }
  if (res.status === 429) throw new EminusError("tooMany")
  if (res.status >= 400 && res.status < 500) throw new EminusError("credentials")
  if (res.status >= 500) throw new EminusError("http", res.status)
  let record: unknown = res.data
  if (record && typeof record === "object" && !Array.isArray(record) && "contenido" in record) record = (record as Row).contenido
  if (Array.isArray(record)) record = record[record.length - 1]
  const row = (record ?? {}) as Row
  if (num(row.estadoUsuarioChecar) === 2) throw new EminusError("passwordChange")
  const token = str(row.accessToken)
  if (!token || /\s/.test(token)) throw new EminusError("invalid")
  const claims = readToken(token)
  if (claims.exp && claims.exp * 1000 < Date.now()) throw new EminusError("invalid")
  return { token, exp: claims.exp, account: claims.account }
}

export class EminusAPI {
  token: string
  onUnauthorized?: () => Promise<string | undefined>

  constructor(token: string) {
    this.token = token
  }

  async get(path: string, options: { base?: string; missingIsEmpty?: boolean } = {}): Promise<unknown> {
    const run = () =>
      request({
        url: (options.base ?? NEW_API) + path,
        headers: { Authorization: `Bearer ${this.token}`, Accept: "application/json" },
      })
    let res: HttpResponse
    try {
      res = await run()
      if (res.status === 401 && this.onUnauthorized) {
        const renewed = await this.onUnauthorized()
        if (renewed) {
          this.token = renewed
          res = await run()
        }
      }
    } catch {
      throw new EminusError("network")
    }
    if (res.status === 204) return []
    if (res.status === 401) throw new EminusError("signedOut")
    if (res.status === 403) throw new EminusError("forbidden")
    if (res.status === 404 && options.missingIsEmpty) {
      const body = res.data as Row | null
      if (num(body?.codigo) === 404 && str(body?.salida) === "No se encontraron actividades") return { contenido: [] }
    }
    if (res.status < 200 || res.status >= 300) throw new EminusError("http", res.status)
    if (typeof res.data === "string") {
      try {
        return JSON.parse(res.data)
      } catch {
        throw new EminusError("invalid")
      }
    }
    return res.data
  }

  legacy(path: string) {
    return this.get(path, { base: LEGACY_API })
  }

  async post(path: string, body: unknown, base = NEW_API): Promise<unknown> {
    let res: HttpResponse
    try {
      res = await request({
        url: base + path,
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, Accept: "application/json", "Content-Type": "application/json" },
        data: body,
      })
    } catch {
      throw new EminusError("network")
    }
    return checkWrite(res)
  }

  async courses(): Promise<Course[]> {
    const seen = new Set<string>()
    const list: Course[] = []
    for (const row of rows(await this.get("/Course/getAllCourses"))) {
      const raw = (row.curso as Row) ?? row
      const id = identifier(raw.idCurso)
      if (!id || flag(raw.archivado) || seen.has(id)) continue
      seen.add(id)
      const end = epoch(raw.fechaTerminoEpoch)
      const color = str(raw.codigoHexa)
      list.push({
        id,
        title: str(raw.nombre, `Curso ${id}`),
        teacher: str(raw.nombreDocente ?? raw.docente),
        current: end == null || end >= Date.now(),
        endsAt: end,
        favorite: flag(raw.esFavorito),
        color: /^#[0-9A-Fa-f]{6}$/.test(color) ? color : undefined,
        imageURL: mediaURL(raw.ruta),
      })
    }
    return list.sort((a, b) => {
      if (a.current !== b.current) return a.current ? -1 : 1
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1
      return a.title.localeCompare(b.title, "es", { numeric: true })
    })
  }

  async activities(courseID: string): Promise<Activity[]> {
    if (!identifier(courseID)) throw new EminusError("invalid")
    const json = await this.get(`/Activity/getActividadesEstudiante/${courseID}`, { missingIsEmpty: true })
    const seen = new Set<string>()
    const list: Activity[] = []
    for (const raw of rows(json)) {
      const id = identifier(raw.idActividad)
      if (!id || seen.has(id)) continue
      seen.add(id)
      if (raw.visible != null && ["0", "false"].includes(str(raw.visible).toLowerCase())) continue
      const deadline = epoch(raw.fechaProrrogaEpoch) ?? epoch(raw.fechaTerminoEpoch)
      const state = num(raw.idEstado) ?? num(raw.estadoEntrega)
      const deliveredAt = epoch(raw.fechaEntregaEpoch)
      let submitted: boolean
      if (state != null) submitted = state > 0
      else {
        const delivered = str(raw.fechaEntrega)
        submitted = deliveredAt != null || (!!delivered && !delivered.startsWith("0001") && delivered !== str(raw.fechaTermino))
      }
      const value = num(raw.valor)
      list.push({
        id: `${courseID}-${id}`,
        courseID,
        remoteID: id,
        title: str(raw.titulo, `Actividad ${id}`),
        deadline,
        submitted,
        grade: num(raw.calificacion),
        maximumGrade: value && value > 0 ? value : undefined,
        startsAt: epoch(raw.fechaInicioEpoch),
        submittedAt: deliveredAt,
        reviewedAt: epoch(raw.fechaRevisionEpoch),
      })
    }
    return list
  }

  async activityContent(activity: Pick<Activity, "courseID" | "remoteID">): Promise<ActivityContent> {
    const json = await this.get(`/Activity/getActividadEstudiante/${activity.courseID}/${activity.remoteID}`)
    let raw: Row | undefined
    try {
      raw = rows(json)[0]
    } catch {
      const o = json as Row
      raw = (o?.contenido as Row) ?? (o?.descripcion != null ? o : undefined)
    }
    if (!raw) throw new EminusError("invalid")
    return {
      description: str(raw.descripcion),
      attachments: files(raw, activity.courseID, activity.remoteID),
      teamID: identifier(raw.idEquipo) ?? "0",
      rubricID: identifier(raw.idRubricaUtilizada) ?? "0",
    }
  }

  async delivery(activity: Pick<Activity, "courseID" | "remoteID">): Promise<Delivery> {
    const content = await this.activityContent(activity)
    const empty: Delivery = { id: "0", teamID: content.teamID, text: "", feedback: "", files: [], reviewFiles: [] }
    let json: unknown
    try {
      json = await this.get(
        `/Activity/getActUsuarioMiRevision/${activity.courseID}/${activity.remoteID}/${content.teamID}/${content.rubricID}`,
      )
    } catch (error) {
      if (error instanceof EminusError && error.status === 404) return empty
      throw error
    }
    const o = (json as Row)?.contenido
    const raw = (Array.isArray(o) ? o[0] : o) as Row | undefined
    if (!raw) return empty
    return {
      id: identifier(raw.idActividadEntrega ?? raw.idActividadEntregas) ?? "0",
      teamID: content.teamID,
      text: str(raw.descEntrega ?? raw.texto),
      feedback: str(raw.descRevision),
      grade: num(raw.calificacion),
      files: files({ archivosEntregaConTamano: raw.archivosEntregaConTamano }, activity.courseID, activity.remoteID),
      reviewFiles: files({ archivosRevisionConTamano: raw.archivosRevisionConTamano }, activity.courseID, activity.remoteID),
    }
  }

  async saveDelivery(
    activity: Pick<Activity, "courseID" | "remoteID">,
    delivery: Pick<Delivery, "id" | "teamID">,
    text: string,
    draft: boolean,
  ): Promise<string> {
    const json = (await this.post("/Activity/InsertaActividadEntrega", {
      idActividad: Number(activity.remoteID),
      idCurso: Number(activity.courseID),
      idEquipo: Number(delivery.teamID) || 0,
      idActividadEntrega: Number(delivery.id) || 0,
      texto: plainTextToHTML(text),
      esBorrador: draft ? 1 : 0,
      visible: true,
    })) as Row
    const answer = (json?.respuestaFechaEntrega as Row) ?? json
    const state = num(answer?.estado)
    if (state != null && state !== 200 && state !== 201) throw new EminusError("http", state)
    return identifier(answer?.salida) ?? delivery.id
  }

  async upload(
    activity: Pick<Activity, "courseID" | "remoteID">,
    deliveryID: string,
    file: { name: string; type: string; data: Blob },
  ): Promise<void> {
    if (file.data.size > 25 * 1024 * 1024) throw new Error("El archivo supera 25 MB.")
    const form = new FormData()
    form.append("files", file.data, file.name.replace(/["\r\n]/g, "_"))
    const query = `idCurso=${activity.courseID}&idActividad=${activity.remoteID}&idActividadEntregas=${deliveryID}`
    let res: HttpResponse
    try {
      res = await request({
        url: `${NEW_API}/Activity/adjuntarEntrega?${query}`,
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, Accept: "application/json" },
        data: form,
        timeout: 120_000,
      })
    } catch {
      throw new EminusError("network")
    }
    checkWrite(res)
  }

  async profile(): Promise<Profile> {
    const raw = (await this.legacy("/Usuario/getUsuario")) as Row
    if (!raw || typeof raw !== "object") throw new EminusError("invalid")
    return {
      firstName: str(raw.nombre),
      lastNames: [str(raw.paterno), str(raw.materno)].filter(Boolean).join(" "),
      email: str(raw.correo),
      photoURL: mediaURL(raw.ruta),
    }
  }

  async teachers(courseID: string): Promise<string> {
    return rows(await this.legacy(`/Usuario/getIntegrantesRes/${courseID}/1`))
      .map(fullName)
      .filter(Boolean)
      .join(", ")
  }

  members(courseID: string) {
    return this.legacy(`/Usuario/getIntegrantes/${courseID}`).then(rows)
  }
  units(courseID: string) {
    return this.legacy(`/Contenido/getUnidades/${courseID}/0`).then(rows)
  }
  elements(courseID: string, unitID: string) {
    return this.legacy(`/Contenido/getElementos/${courseID}/${unitID}`).then(rows)
  }
  async element(courseID: string, elementID: string): Promise<Row> {
    const json = await this.legacy(`/Contenido/getElemento/${courseID}/${elementID}`)
    try {
      return rows(json)[0] ?? {}
    } catch {
      return ((json as Row)?.contenido as Row) ?? (json as Row)
    }
  }
  forums(courseID: string) {
    return this.legacy(`/Foro/getForos/${courseID}/0`).then(rows)
  }
  comments(courseID: string, forumID: string) {
    return this.legacy(`/Foro/getComentariosForo/${courseID}/${forumID}`).then(rows)
  }
  comment(courseID: string, forumID: string, text: string) {
    return this.post(
      "/Foro/InsertaComentarioForo",
      {
        listaArchivos: [],
        IdComentarioForo: 0,
        Descripcion: plainTextToHTML(text),
        IdPadre: 0,
        IdCurso: Number(courseID),
        IdForo: Number(forumID),
      },
      LEGACY_API,
    )
  }
  messages(courseID = "0") {
    return this.get(`/MessageCenter/GetListadoMensajes/1/${courseID}`).then(rows)
  }
  message(messageID: string) {
    return this.legacy(`/centromensajes/GetMensajeDetalle/${messageID}`).then(rows)
  }
  reply(original: Row, recipient: unknown, text: string) {
    const subject = str(original.asunto)
    return this.post(
      "/centromensajes/insertaActualizaMensaje",
      {
        asunto: subject.startsWith("RE:") ? subject : `RE: ${subject}`,
        destinatarios: [recipient],
        destinatarioscc: [],
        idMensaje: 0,
        mensaje: plainTextToHTML(text),
        idMensajeCarpeta: 1,
        idMensajePadre: Number(str(original.idMensaje)),
      },
      LEGACY_API,
    )
  }
  exams(courseID: string) {
    return this.legacy(`/Examen/getExamenesEst/${courseID}`).then(rows)
  }
  tracking(courseID: string, account: string) {
    return this.legacy(`/Seguimiento/SegDetalle/${courseID}/${encodeURIComponent(account)}`).then(rows)
  }
  notifications() {
    return this.legacy("/Global/NotificacionesUsuario")
  }
  async lounges(courseID: string): Promise<Row[]> {
    const paths = [
      `/SalonInteractivo/getSalonesInteractivos/${courseID}/0`,
      `/SalonInteractivo/salonInteractivoTeams/${courseID}`,
      `/SalonInteractivo/getSalonZoomEst/${courseID}`,
      `/SalonInteractivo/getSalonOtros/${courseID}`,
    ]
    const results = await Promise.allSettled(paths.map((p) => this.legacy(p).then(rows)))
    return results.flatMap((r) => (r.status === "fulfilled" ? r.value : []))
  }
}

export interface Delivery {
  id: string
  teamID: string
  text: string
  feedback: string
  grade?: number
  files: CampusFile[]
  reviewFiles: CampusFile[]
}

function checkWrite(res: HttpResponse): unknown {
  if (res.status === 401) throw new EminusError("signedOut")
  if (res.status < 200 || res.status >= 300) throw new EminusError("http", res.status)
  let data = res.data
  if (typeof data === "string") {
    try {
      data = JSON.parse(data)
    } catch {
      /* plain text answer */
    }
  }
  const o = data as Row | null
  const code = num(o?.codigo) ?? num(o?.estado)
  if (code != null && code >= 400) throw new EminusError("http", code)
  return data
}

export function fullName(row: Row): string {
  const parts = ["nombre", "paterno", "materno"].map((k) => str(row[k])).filter(Boolean)
  return parts.length ? parts.join(" ") : str(row.nombreCompleto)
}

const fileKeys = [
  "archivosActsConTamano",
  "archivosEntregaConTamano",
  "archivosRevisionConTamano",
  "archivosElementosConTamano",
  "archivoForoConTamano",
  "listaArchivos",
  "archivos",
]

export function files(row: Row, course?: string, activity?: string): CampusFile[] {
  const out: CampusFile[] = []
  for (const key of fileKeys) {
    const list = row[key]
    if (!Array.isArray(list)) continue
    for (const raw of list as Row[]) {
      const name = str(raw.nombreOriginal ?? raw.nombreArchivo ?? raw.nombre ?? raw.fileName)
      const size = num(raw.tamano ?? raw.tamanio ?? raw.size)
      const c = course ?? identifier(raw.idCurso ?? row.idCurso)
      const element = identifier(raw.idElemento ?? row.idElemento)
      const elementFile = identifier(raw.idArchivosElementos)
      if (c && element && elementFile) {
        out.push({ id: elementFile, name, size, url: `${LEGACY_API}/contenido/descargaElementoArchivo/${c}/${element}/${elementFile}` })
        continue
      }
      const message = identifier(row.idMensaje)
      const messageFile = identifier(raw.idArchivosMensajes)
      if (message && messageFile) {
        out.push({ id: messageFile, name, size, url: `${LEGACY_API}/centromensajes/descargaCentroMensajesArchivo/${message}/${messageFile}` })
        continue
      }
      const activityFile = identifier(raw.idArchivosActividades ?? raw.idArchivosEntregas ?? raw.idArchivoActividadRevision)
      if (c && activity && activityFile) {
        const type = key === "archivosActsConTamano" ? 2 : key === "archivosRevisionConTamano" ? 3 : 1
        out.push({ id: activityFile, name, size, url: `${NEW_API}/Activity/descargaArchivo/${c}/${activity}/${activityFile}/${type}` })
        continue
      }
      const path = str(raw.ruta ?? raw.rutaArchivo ?? raw.url).replace(/\\/g, "/")
      if (!path || path.includes("..")) continue
      const url = path.startsWith("https://") ? path : `${IMAGE_BASE}/${path.replace(/^\/+|\/+$/g, "")}`
      try {
        const parsed = new URL(url)
        if (parsed.protocol !== "https:" || parsed.host !== "eminus.uv.mx") continue
        out.push({ id: url, name: name || parsed.pathname.split("/").pop() || "archivo", size, url })
      } catch {
        continue
      }
    }
  }
  return out
}

// `ultimoAcceso` comes without a time zone; read it as local time like the official client.
export function localDate(raw: unknown): number | undefined {
  const text = str(raw)
  if (!text || text.startsWith("0001-")) return undefined
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$/.exec(text)
  if (!m) return undefined
  const ms = m[7] ? Number(m[7].slice(0, 3).padEnd(3, "0")) : 0
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], ms).getTime()
}
