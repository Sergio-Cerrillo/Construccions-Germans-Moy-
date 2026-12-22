import type { Metadata } from "next"
import "./globals.css"
import "./styles/proposals.css"
import "./styles/studio-proposals.css"
import "./styles/moya-opening.css"
import "./styles/moya-wall-opening.css"
import "./styles/moya-cinematic.css"
import "./styles/moya-refined.css"
import "./styles/moya-navigation.css"
import "./styles/admin-readability.css"
import "./styles/client-workspace.css"
import "./styles/document-editor.css"
import "./styles/labor-workspace.css"
import "./styles/admin-controls.css"
import "./styles/private-loading.css"
import { DemoProvider } from "@/features/admin/shared/state/provider"
export const metadata: Metadata = {
  title: "Projectes Germans Moya",
  icons: { icon: { url: "/images/favicon.png", sizes: "32x32", type: "image/png" }, apple: "/apple-touch-icon.png" },
  description: "Construcción, reformas e interiorismo",
  robots: { index: false, follow: false },
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="es"><body><div className="proposals-root"><DemoProvider>{children}</DemoProvider></div></body></html>
}
