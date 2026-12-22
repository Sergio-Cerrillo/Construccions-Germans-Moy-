import { ASSET_PATH } from "@/lib/company/assets"

export function LoadingLogo({ label = "Cargando…", compact = false }: { label?: string; compact?: boolean }) {
  return (
    <div className={compact ? "private-loading private-loading-compact" : "private-loading"} role="status">
      <img src={`${ASSET_PATH}/logo-projectes.png`} alt="" width={1492} height={1054} />
      <span className="sr-only">{label}</span>
    </div>
  )
}

export function PrivateLoadingScreen() {
  return <main className="a-loading"><LoadingLogo label="Preparando el espacio de gestión…" /></main>
}
