import { Directory, Filesystem } from "@capacitor/filesystem"
import { FileOpener } from "@capawesome-team/capacitor-file-opener"
import { isNative, request } from "./http"
import { campus } from "./store"
import type { CampusFile } from "./models"

const LIMIT = 50 * 1024 * 1024

const types: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  zip: "application/zip",
  rar: "application/vnd.rar",
  mp4: "video/mp4",
  mp3: "audio/mpeg",
}

export function mimeType(name: string): string {
  return types[name.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream"
}

export function safeName(name: string): string {
  return name.replace(/[\\/:*?"<>|\r\n]/g, "_").trim() || "archivo"
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "")
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

// Downloads a file with the Bearer token and returns its bytes. Rejects HTML answers
// (an error or login page) and files of 50 MB or more.
export async function fetchFile(file: CampusFile): Promise<Blob> {
  const token = campus.api?.token
  const res = await request({
    url: file.url,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    responseType: "blob",
    timeout: 120_000,
  })
  if (res.status !== 200) throw new Error(`No se pudo descargar «${file.name}» (código ${res.status}).`)
  if ((res.headers["content-type"] ?? "").includes("text/html")) throw new Error(`Eminus no entregó «${file.name}».`)
  let blob: Blob
  if (res.data instanceof Blob) blob = res.data
  else if (typeof res.data === "string") {
    // CapacitorHttp returns blob responses as base64 text (Android Base64.DEFAULT includes line breaks).
    const bytes = Uint8Array.from(atob(res.data.replace(/\s+/g, "")), (c) => c.charCodeAt(0))
    blob = new Blob([bytes], { type: mimeType(file.name) })
  } else throw new Error(`Eminus no entregó «${file.name}».`)
  if (blob.size >= LIMIT) throw new Error(`«${file.name}» supera el límite de 50 MB.`)
  return blob
}

export async function saveAndOpen(name: string, blob: Blob): Promise<void> {
  const clean = safeName(name)
  if (!isNative) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = clean
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    return
  }
  const path = `descargas/${Date.now()}-${clean}`
  const written = await Filesystem.writeFile({
    path,
    data: await blobToBase64(blob),
    directory: Directory.Cache,
    recursive: true,
  })
  await FileOpener.openFile({ path: written.uri, mimeType: blob.type || mimeType(clean) })
}

export async function openFile(file: CampusFile): Promise<void> {
  await saveAndOpen(file.name, await fetchFile(file))
}

// External links (videos, meetings, Biblioteca) open in the system's apps.
export function openExternal(href: string) {
  window.open(href, "_blank", "noopener")
}
