import { useSyncExternalStore } from "react"
import { Capacitor, type PluginListenerHandle } from "@capacitor/core"
import { Filesystem } from "@capacitor/filesystem"
import { CapacitorShareTarget, type ShareReceivedEvent } from "@capgo/capacitor-share-target"
import { isNative } from "./http"
import { mimeType as guessMimeType } from "./files"

// Files that other apps share to Eminus (Android "Compartir" → Eminus), like the iOS share
// extension: the person picks an activity and the files arrive at its delivery screen.
// Nothing is uploaded until they press "Guardar borrador" or "Entregar".

export const SHARE_MAX_BYTES = 25_000_000

export interface SharedItem {
  id: string
  name: string
  mimeType: string
  /** Cached copy made by the native plugin (absolute path), or a content:// URI. */
  path?: string
  size?: number
  oversized: boolean
  /** Already in memory (browser and tests). */
  file?: File
}

export interface ShareBatch {
  id: string
  receivedAt: number
  files: SharedItem[]
}

export interface ShareState {
  pending?: ShareBatch
  /** Batch the app already navigated to, so it is opened only once. */
  opened?: string
}

let counter = 0
const nextID = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${++counter}`

function cleanName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ""
  return base.replace(/[\r\n"]/g, "_").trim() || "archivo"
}

export class ShareStore {
  state: ShareState = {}
  private listeners = new Set<() => void>()
  private handle?: Promise<PluginListenerHandle>

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  get = () => this.state

  private set(patch: Partial<ShareState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((l) => l())
  }

  init() {
    if (!isNative || this.handle) return
    // The plugin keeps the event until a listener exists, so a share that launched the app arrives too.
    this.handle = CapacitorShareTarget.addListener("shareReceived", (event) => void this.receiveNative(event))
  }

  async receiveNative(event: ShareReceivedEvent) {
    const items: SharedItem[] = []
    for (const shared of event.files ?? []) {
      if (!shared?.uri) continue
      const name = cleanName(shared.name)
      const size = await this.sizeOf(shared.uri)
      items.push({
        id: nextID("archivo"),
        name,
        mimeType: shared.mimeType && shared.mimeType !== "application/octet-stream" ? shared.mimeType : guessMimeType(name),
        path: shared.uri,
        size,
        oversized: size != null && size > SHARE_MAX_BYTES,
      })
    }
    this.adopt(items)
  }

  /** Browser and tests: files already in memory. */
  receiveFiles(files: File[]) {
    this.adopt(
      files.map((file) => ({
        id: nextID("archivo"),
        name: cleanName(file.name),
        mimeType: file.type || guessMimeType(file.name),
        size: file.size,
        oversized: file.size > SHARE_MAX_BYTES,
        file,
      })),
    )
  }

  private adopt(files: SharedItem[]) {
    if (!files.length) return
    const previous = this.state.pending
    this.set({ pending: { id: nextID("compartido"), receivedAt: Date.now(), files } })
    if (previous) void this.cleanup(previous.files)
  }

  batch(id?: string): ShareBatch | undefined {
    const pending = this.state.pending
    return pending && (!id || pending.id === id) ? pending : undefined
  }

  markOpened(id: string) {
    if (this.state.opened !== id) this.set({ opened: id })
  }

  removeFile(itemID: string) {
    const pending = this.state.pending
    if (!pending) return
    const removed = pending.files.filter((f) => f.id === itemID)
    const files = pending.files.filter((f) => f.id !== itemID)
    this.set({ pending: files.length ? { ...pending, files } : undefined })
    void this.cleanup(removed)
  }

  /** Reads the valid files of the batch as File objects for the delivery screen. */
  async load(id: string): Promise<{ files: File[]; failed: string[] }> {
    const pending = this.batch(id)
    if (!pending) return { files: [], failed: [] }
    const files: File[] = []
    const failed: string[] = []
    for (const item of pending.files) {
      if (item.oversized) continue
      try {
        const file = item.file ?? (await this.read(item))
        if (file.size > SHARE_MAX_BYTES) {
          failed.push(item.name)
          continue
        }
        files.push(file)
      } catch {
        failed.push(item.name)
      }
    }
    return { files, failed }
  }

  /** Delivery saved: the cached copies are no longer needed. */
  finish(id: string) {
    const pending = this.batch(id)
    if (!pending) return
    this.set({ pending: undefined })
    void this.cleanup(pending.files)
  }

  discard(id?: string) {
    const pending = this.batch(id)
    if (!pending) return
    this.set({ pending: undefined })
    void this.cleanup(pending.files)
  }

  private async read(item: SharedItem): Promise<File> {
    if (!item.path) throw new Error("Sin archivo")
    const res = await fetch(Capacitor.convertFileSrc(fileURI(item.path)))
    if (!res.ok) throw new Error(`Código ${res.status}`)
    const blob = await res.blob()
    return new File([blob], item.name, { type: item.mimeType || blob.type || "application/octet-stream" })
  }

  private async sizeOf(path: string): Promise<number | undefined> {
    try {
      return (await Filesystem.stat({ path: fileURI(path) })).size
    } catch {
      return undefined
    }
  }

  private async cleanup(items: SharedItem[]) {
    for (const item of items) {
      // Only the copies the plugin made in the app cache; never the original content:// source.
      if (!item.path || !item.path.includes("/shared_files/") || item.path.startsWith("content:")) continue
      await Filesystem.deleteFile({ path: fileURI(item.path) }).catch(() => {})
    }
  }
}

function fileURI(path: string) {
  return path.startsWith("/") ? `file://${path}` : path
}

export const share = new ShareStore()

export function useShare(): ShareState {
  return useSyncExternalStore(share.subscribe, share.get, share.get)
}
