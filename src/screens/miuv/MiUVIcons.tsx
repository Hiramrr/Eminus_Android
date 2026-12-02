import {
  BadgeCheck,
  CheckCircle2,
  Copy,
  GraduationCap,
  KeyRound,
  PieChart,
  QrCode,
  type LucideProps,
} from "lucide-react"

type IconProps = LucideProps & { size?: number }

export function GraduationCapIcon({ size = 20, ...props }: IconProps) {
  return <GraduationCap size={size} strokeWidth={2} aria-hidden="true" className="icon" {...props} />
}

export function QrCodeIcon({ size = 20, ...props }: IconProps) {
  return <QrCode size={size} strokeWidth={2} aria-hidden="true" className="icon" {...props} />
}

export function PieChartIcon({ size = 20, ...props }: IconProps) {
  return <PieChart size={size} strokeWidth={2} aria-hidden="true" className="icon" {...props} />
}

export function SealCheckIcon({ size = 20, ...props }: IconProps) {
  return <BadgeCheck size={size} strokeWidth={2} aria-hidden="true" className="icon" {...props} />
}

export function CopyIcon({ size = 20, ...props }: IconProps) {
  return <Copy size={size} strokeWidth={2} aria-hidden="true" className="icon" {...props} />
}

export function KeyIcon({ size = 20, ...props }: IconProps) {
  return <KeyRound size={size} strokeWidth={2} aria-hidden="true" className="icon" {...props} />
}

export function CheckCircleIcon({ size = 20, ...props }: IconProps) {
  return <CheckCircle2 size={size} strokeWidth={2} aria-hidden="true" className="icon" {...props} />
}

export function UVMonogram({ width = 46, height = 46 }: { width?: number; height?: number }) {
  return (
    <img
      src="/uv-logo.png"
      alt="Universidad Veracruzana"
      width={width}
      height={height}
      className="miuv-uv-mark"
      decoding="async"
    />
  )
}

export function CredentialWaves() {
  return <div className="miuv-cred-bg" aria-hidden="true" />
}
