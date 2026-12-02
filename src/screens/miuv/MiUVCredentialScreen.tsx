import { useEffect, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { useMiUV } from "../../core/miuv"
import { campus } from "../../core/store"
import { Icon } from "../../ui/Icon"
import { Empty, Screen } from "../../ui/kit"
import { CopyIcon, CredentialWaves, QrCodeIcon, UVMonogram } from "./MiUVIcons"
import "./miuv.css"

function formatLiveClock(date: Date): string {
  const datePart = new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
    .format(date)
    .replace(/\./g, "")
  const timePart = new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date)
  return `${datePart} · ${timePart}`
}

function CredentialField({ label, value }: { label: string; value: string }) {
  return (
    <div className="miuv-cred-field">
      <span className="miuv-cred-label">{label}</span>
      <span className="miuv-cred-value">{value || "No disponible"}</span>
    </div>
  )
}

export function MiUVCredentialScreen() {
  const card = useMiUV().snapshot?.card
  const [now, setNow] = useState(() => new Date())
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const copyEnrollment = async () => {
    if (!card?.enrollment) return
    try {
      await navigator.clipboard.writeText(card.enrollment)
      setCopied(true)
      campus.notify("Matrícula copiada al portapapeles.", "success")
    } catch {
      campus.notify("No se pudo copiar la matrícula.", "error")
    }
  }

  return (
    <Screen title="Credencial UV">
      {!card ? (
        <Empty icon="id" title="Sin credencial" text="MiUV no devolvió los datos de tu credencial." />
      ) : (
        <div className="miuv-cred-screen">
          <div className="miuv-cred-face">
            <CredentialWaves />
            <div className="miuv-cred-top">
              <span className="miuv-cred-role">Estudiante</span>
              <UVMonogram width={64} height={54} />
            </div>

            <div className="miuv-cred-photo-wrap">
              <span className="miuv-photo" style={{ width: 82, height: 106 }}>
                {card.photo ? (
                  <img src={card.photo} alt={`Fotografía de ${card.name}`} />
                ) : (
                  <Icon name="person" size={38} />
                )}
              </span>
            </div>

            <CredentialField label="Nombre" value={card.name} />
            <CredentialField label="Programa educativo" value={card.program} />
            <CredentialField label="Campus" value={card.campus} />
            <CredentialField label="Matrícula" value={card.enrollment} />
            <CredentialField label="Vigencia" value={card.validity} />

            <div className="miuv-cred-qr-wrap">
              {card.qr ? (
                <img className="miuv-cred-qr" src={card.qr} alt="Código QR de la credencial de MiUV" />
              ) : (
                <span className="miuv-cred-qr-missing">
                  <QrCodeIcon size={18} />
                  MiUV no devolvió el código QR
                </span>
              )}
            </div>
          </div>

          <time className="miuv-cred-clock" dateTime={now.toISOString()} aria-label={`Fecha y hora del dispositivo ${formatLiveClock(now)}`}>
            {formatLiveClock(now)}
          </time>

          {card.enrollment && (
            <Button className="miuv-cred-copy" onClick={copyEnrollment}>
              {copied ? <Icon name="check" size={16} /> : <CopyIcon size={16} />}
              {copied ? "Matrícula copiada" : "Copiar matrícula"}
            </Button>
          )}
        </div>
      )}
    </Screen>
  )
}
