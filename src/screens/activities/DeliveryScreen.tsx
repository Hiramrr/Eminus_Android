import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import {
  FileInput,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
  formatFileSize,
} from "@ui-sdk/react/file-input"
import { Textarea } from "@ui-sdk/react/textarea"
import { useNav, type ScreenProps } from "../../app/nav"
import { usesLegacyDeliveryAPI, type Delivery } from "../../core/api"
import { mimeType } from "../../core/files"
import type { Activity } from "../../core/models"
import { plainText } from "../../core/richtext"
import { share } from "../../core/share"
import { campus, decorate, useCampus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Badge, Card, CourseLabel, Empty, ErrorNote, FileList, List, Loading, RichText, Row, Screen } from "../../ui/kit"
import { CardTitle } from "./ActivityScreen"
import { demoDelivery, wait } from "./demo"
import {
  chip,
  deliveryMatches,
  fullDate,
  gradeText,
  isOpen,
  MAX_UPLOAD,
  sendDelivery,
  status,
  statusTitle,
  statusTone,
  type PendingDeliveryCheck,
  type Upload,
} from "./logic"
import { useNow } from "./useNow"
import "./activities.css"

type Notice = {
  kind: "success" | "warning" | "error"
  title: string
  detail?: string
  action?: { label: string; run: () => void }
}

const emptyDelivery: Delivery = {
  id: "0",
  teamID: "0",
  rubricID: "0",
  isTeamActivity: false,
  text: "",
  feedback: "",
  files: [],
  reviewFiles: [],
}

export function DeliveryScreen({ params }: ScreenProps) {
  const nav = useNav()
  const state = useCampus()
  const now = useNow()
  const shareID = params.share
  const activity = state.activities.find((a) => a.id === params.id)
  const course = useMemo(() => decorate(state).find((c) => c.id === activity?.courseID), [state, activity?.courseID])

  const [loadState, setLoadState] = useState<"loading" | "loaded" | "failed">("loading")
  const [loadError, setLoadError] = useState<string>()
  const [delivery, setDelivery] = useState<Delivery>(emptyDelivery)
  const [text, setText] = useState("")
  const [savedText, setSavedText] = useState("")
  const [files, setFiles] = useState<File[]>([])
  const [uploadedFileNames, setUploadedFileNames] = useState<string[]>([])
  const [failedFiles, setFailedFiles] = useState<Map<File, string>>(new Map())
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState<string>()
  const [notice, setNotice] = useState<Notice>()
  const [confirm, setConfirm] = useState(false)
  const keys = useRef(new WeakMap<File, string>())
  const counter = useRef(0)
  const textRef = useRef(text)
  const savedRef = useRef(savedText)
  const uploadedRef = useRef(uploadedFileNames)
  useEffect(() => {
    textRef.current = text
    savedRef.current = savedText
    uploadedRef.current = uploadedFileNames
  }, [text, savedText, uploadedFileNames])

  const keyOf = (file: File) => {
    let key = keys.current.get(file)
    if (!key) {
      key = `archivo-${++counter.current}`
      keys.current.set(file, key)
    }
    return key
  }

  const courseID = activity?.courseID
  const remoteID = activity?.remoteID
  const load = useCallback(async () => {
    if (!courseID || !remoteID) return
    setLoadError(undefined)
    const apply = (d: Delivery) => {
      const remote = plainText(d.text).trim()
      setDelivery(d)
      setUploadedFileNames([])
      uploadedRef.current = []
      setText((t) => (t.trim() !== savedRef.current.trim() ? t : remote))
      setSavedText(remote)
      setLoadState("loaded")
    }
    if (campus.state.demo || !campus.api) {
      const current = campus.state.activities.find((a) => a.courseID === courseID && a.remoteID === remoteID)
      if (current) apply(demoDelivery(current))
      return
    }
    try {
      apply(await campus.api.delivery({ courseID, remoteID }))
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Revisa tu conexión e inténtalo de nuevo.")
      setLoadState((s) => (s === "loaded" ? s : "failed"))
    }
  }, [courseID, remoteID])

  useEffect(() => {
    void load()
  }, [load])

  // Files shared from another app ("Compartir" → Eminus) arrive as pending attachments.
  // Nothing is sent until the person presses a button.
  const seeded = useRef(false)
  useEffect(() => {
    if (!shareID || seeded.current) return
    seeded.current = true
    void share.load(shareID).then(({ files: shared, failed }) => {
      if (shared.length) setFiles((list) => [...list, ...shared])
      if (failed.length) {
        setNotice({
          kind: "error",
          title: failed.length === 1 ? "No se pudo leer un archivo compartido" : "No se pudieron leer algunos archivos compartidos",
          detail: `${failed.map((n) => `«${n}»`).join(", ")}. Vuelve a compartirlo o elígelo con «Elegir archivos».`,
        })
      }
    })
  }, [shareID])

  if (!activity) {
    return (
      <Screen title="Mi entrega">
        <Empty icon="file" title="Actividad no disponible" text="Ya no aparece en Eminus." />
      </Screen>
    )
  }

  const open = isOpen(activity, now)
  const notOpened = activity.startsAt != null && activity.startsAt > now
  const editable = open && !busy && loadState === "loaded"
  const hasChanges = loadState === "loaded" && (text.trim() !== savedText.trim() || files.length > 0)
  const canSave = editable && (!!text.trim() || files.length > 0 || delivery.files.length > 0 || uploadedFileNames.length > 0)
  const s = status(activity, loadState === "loaded" ? delivery : undefined, now)
  const isSubmitted = activity.submitted || delivery.submitted === true
  const total = delivery.files.length + uploadedFileNames.length + files.length
  const filesSummary = total === 0 ? "Sin archivos adjuntos" : total === 1 ? "1 archivo adjunto" : `${total} archivos adjuntos`
  const feedbackPlain = plainText(delivery.feedback).trim()

  // After a shared file is saved, the cached copies go away and "Listo" returns to the activities.
  const completeShare = (draft: boolean, detail?: string) => {
    if (!shareID) return false
    share.finish(shareID)
    const fromShare = nav.stack[nav.stack.length - 2]?.screen === "share"
    setNotice({
      kind: "success",
      title: draft ? "Archivo guardado como borrador en Eminus." : "Entrega enviada a Eminus.",
      detail,
      action: {
        label: "Listo",
        run: () => {
          nav.pop()
          if (fromShare) nav.pop()
        },
      },
    })
    return true
  }

  const verifyAfterSave = async (current: Activity, draft: boolean, expected: PendingDeliveryCheck) => {
    const api = campus.api
    const unverified = (detail: string) => {
      setNotice({
        kind: "warning",
        title: "Eminus aceptó los cambios.",
        detail,
        action: {
          label: "Volver a consultar",
          run: () => {
            void (async () => {
              setBusy(true)
              setNotice(undefined)
              setStep("Verificando entrega…")
              try {
                await verifyAfterSave(current, draft, expected)
              } finally {
                setBusy(false)
                setStep(undefined)
              }
            })()
          },
        },
      })
    }
    if (!api) {
      unverified("No pudimos verificarla.")
      return
    }
    setStep("Verificando entrega…")
    let refreshed: Activity | undefined
    try {
      const list = await api.activities(current.courseID)
      campus.replaceActivities(current.courseID, list)
      refreshed = list.find((a) => a.remoteID === current.remoteID)
    } catch {
      refreshed = undefined
    }
    try {
      const verified = await api.delivery(current)
      if (!deliveryMatches(verified, expected)) {
        unverified("Eminus todavía no muestra tus cambios. Vuelve a consultar en unos minutos.")
        return
      }
      const remote = plainText(verified.text).trim()
      setDelivery(verified)
      setUploadedFileNames([])
      uploadedRef.current = []
      setSavedText(remote)
      if (textRef.current === expected.text) setText(remote)
      if (draft) {
        if (!completeShare(true, "Borrador verificado.")) setNotice({ kind: "success", title: "Borrador verificado." })
      } else if (verified.submitted === false) {
        unverified("Eminus no registró el envío: la entrega sigue como borrador.")
      } else if (verified.submitted !== true && !refreshed?.submitted) {
        unverified(refreshed ? "Todavía no aparece como entregada. Vuelve a consultar en unos minutos." : "No pudimos verificarla.")
      } else if (!completeShare(false, "Entrega verificada.")) {
        setNotice({ kind: "success", title: "Entrega verificada." })
      }
    } catch {
      unverified("No pudimos verificarla.")
    }
  }

  const save = async (draft: boolean) => {
    const current = campus.state.activities.find((a) => a.id === activity.id) ?? activity
    if (!isOpen(current)) {
      setNotice({
        kind: "error",
        title: "No se pudo completar",
        detail: current.startsAt != null && current.startsAt > Date.now() ? "La entrega aún no abre." : "El plazo terminó. Ya no se puede guardar en Eminus.",
      })
      return
    }
    setBusy(true)
    setNotice(undefined)
    setStep(
      draft || files.length > 0 || (usesLegacyDeliveryAPI(delivery) && delivery.id === "0")
        ? "Guardando borrador…"
        : "Confirmando entrega…",
    )
    try {
      if (campus.state.demo || !campus.api) await simulate(current, draft)
      else await submit(current, draft)
    } catch (error) {
      setNotice({ kind: "error", title: "No se pudo completar", detail: error instanceof Error ? error.message : "Inténtalo de nuevo." })
    } finally {
      setBusy(false)
      setStep(undefined)
    }
  }

  const simulate = async (current: Activity, draft: boolean) => {
    await wait(700)
    const added = files.map((f) => ({ id: keyOf(f), name: f.name, size: f.size, url: "" }))
    setDelivery((d) => ({ ...d, id: d.id === "0" ? "1" : d.id, submitted: !draft ? true : d.submitted, text, files: [...d.files, ...added] }))
    setSavedText(text.trim())
    setFiles([])
    if (!draft) {
      const list = campus.state.activities
        .filter((a) => a.courseID === current.courseID)
        .map((a) => (a.id === current.id ? { ...a, submitted: true, submittedAt: Date.now() } : a))
      campus.replaceActivities(current.courseID, list)
    }
    if (!completeShare(draft, "En el modo de ejemplo no se envía nada a Eminus.")) {
      setNotice({ kind: "success", title: draft ? "Borrador guardado." : "Entrega simulada.", detail: "En el modo de ejemplo no se envía nada a Eminus." })
    }
  }

  const submit = async (current: Activity, draft: boolean) => {
    const api = campus.api!
    const sentText = text
    const pending = files
    const legacy = usesLegacyDeliveryAPI(delivery)
    const uploads: Upload[] = pending.map((f) => {
      const type = f.type || mimeType(f.name)
      return { key: keyOf(f), name: f.name, type, data: f.type ? f : new Blob([f], { type }) }
    })
    let savedID = delivery.id
    const previouslyUploaded = uploadedRef.current.length
    let currentUploaded = [...uploadedRef.current]
    let result
    try {
      result = await sendDelivery(
        api,
        current,
        delivery,
        sentText,
        uploads,
        draft,
        {
          step: setStep,
          saved: (id) => {
            savedID = id
            setDelivery((d) => ({ ...d, id }))
          },
          uploaded: (key, name) => {
            currentUploaded = [...currentUploaded, name]
            uploadedRef.current = currentUploaded
            setUploadedFileNames(currentUploaded)
            setFiles((list) => list.filter((f) => keyOf(f) !== key))
          },
        },
        delivery.files.length + previouslyUploaded,
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : "Inténtalo de nuevo."
      const remainingFiles = pending.length > currentUploaded.length - previouslyUploaded
      setNotice({
        kind: "error",
        title: "No se pudo completar",
        detail:
          savedID !== "0" && remainingFiles
            ? legacy
              ? `Faltan archivos por adjuntar; la entrega sigue como borrador. ${message}`
              : `Se guardó el texto como borrador, pero faltan archivos por adjuntar. ${message}`
            : message,
      })
      return
    }
    setFailedFiles(
      new Map(
        pending
          .filter((f) => result.failed.some((x) => x.key === keyOf(f)))
          .map((f) => [f, result.failed.find((x) => x.key === keyOf(f))!.error]),
      ),
    )

    if (result.failed.length) {
      setNotice({
        kind: "error",
        title: legacy
          ? "Faltan archivos por adjuntar; la entrega sigue como borrador."
          : "Se guardó el texto como borrador, pero faltan archivos por adjuntar.",
        detail: `${result.failed.map((f) => `«${f.name}»: ${f.error}`).join(" ")} Pulsa de nuevo para reintentar los archivos pendientes.`,
      })
      return
    }

    const expected: PendingDeliveryCheck = {
      id: result.id,
      text: sentText,
      filesCount: delivery.files.length + currentUploaded.length,
      uploadedNames: currentUploaded,
    }
    await verifyAfterSave(current, draft, expected)
  }

  const attachments = (
    <Card>
      <CardTitle icon="file" count={files.length || undefined}>
        Adjuntar archivos
      </CardTitle>
      <p className="muted fine">Hasta 25 MB por archivo</p>
      <FileInput
        multiple
        maxSize={MAX_UPLOAD}
        value={files}
        disabled={!editable}
        onValueChange={(value) => {
          setFiles(value)
          setFailedFiles((m) => new Map([...m].filter(([f]) => value.includes(f))))
        }}
        onReject={(rejected) => {
          const names = rejected.map((r) => r.file.name)
          setNotice({
            kind: "error",
            title: "No se pudo completar",
            detail: names.length === 1 ? `«${names[0]}» supera el límite de 25 MB.` : `${names.length} archivos superan el límite de 25 MB.`,
          })
        }}
        className="delivery-files"
      >
        <FileInputList aria-label="Archivos por subir" className="pending-files">
          <FileInputItem className="pending-file">
            {({ file }) => (
              <>
                <Icon name="file" />
                <span className="pending-file-text">
                  <span className="pending-file-name">{file.name}</span>
                  <span className="pending-file-detail" data-tone={failedFiles.has(file) ? "danger" : undefined}>
                    {failedFiles.has(file) ? `No se subió: ${failedFiles.get(file)}` : `${formatFileSize(file.size)} · Por subir`}
                  </span>
                </span>
                <FileInputItemRemove />
              </>
            )}
          </FileInputItem>
        </FileInputList>
        <FileInputTrigger className="pick-files">
          <Icon name="plus" size={20} />
          {open ? "Elegir archivos" : notOpened ? "Entrega aún no abierta" : "Entrega cerrada"}
        </FileInputTrigger>
      </FileInput>
    </Card>
  )

  return (
    <Screen title="Mi entrega" onRefresh={() => load()}>
      <Card tone="accent">
        <CourseLabel course={course} />
        <h2 className="detail-title">{activity.title}</h2>
        <div className="badges">
          <Badge tone={statusTone[s]}>{statusTitle[s]}</Badge>
          <Badge>{chip(activity, now)}</Badge>
          {hasChanges && <Badge tone="warning">Sin guardar</Badge>}
        </div>
      </Card>

      {loadState === "loading" && (
        <Card>
          <Loading label="Consultando entrega" />
        </Card>
      )}

      {loadState === "failed" && (
        <Empty
          icon="alert"
          title="No pudimos consultar tu entrega"
          text={loadError ?? "Revisa tu conexión e inténtalo de nuevo."}
          action={
            <Button className="secondary-button" onClick={() => load()}>
              Reintentar
            </Button>
          }
        />
      )}

      {loadState === "loaded" && (
        <>
          {!open && (
            <div className="banner" data-tone="warning" role="status">
              <Icon name={notOpened ? "clock" : "alert"} size={20} />
              <div>
                <strong>{notOpened ? "La entrega aún no abre" : "La entrega está cerrada"}</strong>
                {notOpened && activity.startsAt != null && <p>Abre el {fullDate(activity.startsAt)}.</p>}
                {!notOpened && activity.deadline != null && <p>El plazo terminó el {fullDate(activity.deadline)}.</p>}
              </div>
            </div>
          )}
          {state.demo && (
            <div className="banner" data-tone="accent" role="status">
              <Icon name="info" size={20} />
              <div>
                <strong>Modo de ejemplo</strong>
                <p>Los botones simulan el envío. Nada sale de tu teléfono.</p>
              </div>
            </div>
          )}

          {(feedbackPlain || delivery.grade != null || delivery.reviewFiles.length > 0) && (
            <Card>
              <CardTitle icon="check">Revisión del docente</CardTitle>
              {delivery.grade != null && <strong className="grade-line">Calificación: {gradeText(delivery.grade, activity.maximumGrade)}</strong>}
              {feedbackPlain && <RichText html={delivery.feedback} />}
              {delivery.reviewFiles.length > 0 && <FileList files={delivery.reviewFiles} />}
            </Card>
          )}

          {shareID && attachments}

          <Card>
            <Field className="delivery-field">
              <FieldLabel>Texto de entrega</FieldLabel>
              <Textarea
                value={text}
                onValueChange={(v) => setText(v)}
                disabled={!editable}
                autoResize
                placeholder={open ? "Escribe tu respuesta o comentarios para el docente…" : "Sin texto registrado."}
              />
              <FieldDescription>
                {open
                  ? "Puedes guardar un borrador antes de enviar."
                  : notOpened
                    ? "Solo lectura hasta que abra la entrega."
                    : "Solo lectura porque la entrega está cerrada."}
              </FieldDescription>
            </Field>
          </Card>

          {delivery.files.length > 0 && (
            <Card>
              <CardTitle icon="check" count={delivery.files.length}>
                Archivos guardados
              </CardTitle>
              {state.demo ? (
                <List>
                  {delivery.files.map((f) => (
                    <Row key={f.id} leading={<Icon name="file" />} title={f.name} subtitle={formatFileSize(f.size ?? 0)} />
                  ))}
                </List>
              ) : (
                <FileList files={delivery.files} />
              )}
            </Card>
          )}

          {!shareID && attachments}

          <div className="delivery-bar">
            {notice && (
              <div className="banner" data-tone={notice.kind === "success" ? "success" : notice.kind === "warning" ? "warning" : "danger"} role={notice.kind === "error" ? "alert" : "status"}>
                <Icon name={notice.kind === "success" ? "check" : "alert"} size={20} />
                <div className="banner-body">
                  <strong>{notice.title}</strong>
                  {notice.detail && <p>{notice.detail}</p>}
                  {notice.action && (
                    <Button className="secondary-button banner-action" disabled={busy} onClick={notice.action.run}>
                      {notice.action.label}
                    </Button>
                  )}
                </div>
              </div>
            )}
            {loadError && <ErrorNote message={loadError} onRetry={() => void load()} />}
            {busy && step && <Loading label={step} />}
            <div className="delivery-actions">
              <Button className="secondary-button" disabled={!canSave} onClick={() => save(true)}>
                Guardar borrador
              </Button>
              <Button className="primary-button" disabled={!canSave} onClick={() => setConfirm(true)}>
                <Icon name="send" size={18} />
                {isSubmitted ? "Actualizar entrega" : "Entregar"}
              </Button>
            </div>
          </div>
        </>
      )}

      <AlertDialog
        open={confirm}
        onOpenChange={(next, details) => {
          setConfirm(next)
          if (!next && details.returnValue === "confirm") void save(false)
        }}
      >
        <AlertDialogBackdrop />
        <AlertDialogContent className="confirm-dialog">
          <AlertDialogTitle>{isSubmitted ? "¿Actualizar en Eminus?" : "¿Entregar en Eminus?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {activity.title} · {filesSummary}. Después de entregar, la app consulta tu entrega para verificarla.
          </AlertDialogDescription>
          <div className="confirm-actions">
            <AlertDialogClose>Cancelar</AlertDialogClose>
            <AlertDialogClose value="confirm" data-agent-confirm="Envía la entrega a Eminus">
              {isSubmitted ? "Actualizar" : "Entregar"}
            </AlertDialogClose>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </Screen>
  )
}
