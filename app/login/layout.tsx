import { ArrowLeft } from "lucide-react"
import { getImageProps } from "next/image"
import Link from "next/link"
import type { CSSProperties, ReactNode } from "react"
import styles from "./login.module.css"

const photo = { alt: "", quality: 85, loading: "eager" } as const
const { props: desktop } = getImageProps({
  ...photo, src: "/images/casa-logo.png", width: 1672, height: 941, sizes: "100vw",
})
const { props: mobile } = getImageProps({
  ...photo, src: "/images/logo-movil.png", width: 729, height: 957,
})

export default function LoginLayout({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page} style={{ "--stone": `url("${mobile.src}")` } as CSSProperties}>
      <picture className={styles.photo}>
        <source
          media="(max-width: 760px), (max-width: 1024px) and (orientation: portrait), (max-width: 1024px) and (max-height: 540px)"
          srcSet={mobile.src}
        />
        <img {...desktop} alt="" fetchPriority="high" />
      </picture>

      <Link href="/" className={styles.back} aria-label="Volver a la web">
        <ArrowLeft size={18} strokeWidth={1.6} aria-hidden="true" />
        <span>Volver<span> a la web</span></span>
      </Link>

      <section className={styles.panel} aria-labelledby="login-title">
        <header className={styles.heading}>
          <p>Projectes Germans Moyà</p>
          <h1 id="login-title">Área <em>privada</em></h1>
        </header>
        {children}
      </section>
    </main>
  )
}
