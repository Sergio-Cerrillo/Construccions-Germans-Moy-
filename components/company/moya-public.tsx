import { ArrowUpRight, ArrowUp } from "lucide-react"
import Link from "next/link"
import Image from "next/image"
import { MoyaHeader } from "./moya-header"

const legalDocuments = [
  { title: "Aviso legal", href: "/legales/aviso-legal.pdf" },
  { title: "Política de privacidad", href: "/legales/politica-privacidad.pdf" },
  { title: "Política de cookies", href: "/legales/politica-cookies.pdf" },
]

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link className="moya-text-link" href={href}>{children}<span aria-hidden="true"><ArrowUpRight aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} /></span></Link>
}

export function PhotoInvitation({ title, image, action }: { title: string; image: string; action: string }) {
  return (
    <div className="moya-photo-card moya-photo-invitation">
      <Image src={image} alt="" fill unoptimized />
      <div>
        <h2>{title}</h2>
        <Link className="moya-footer-cta moya-photo-action" href="/contacto">
          {action}<span aria-hidden="true"><ArrowUpRight aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} /></span>
        </Link>
      </div>
    </div>
  )
}
function MoyaFooter() {
  return (
    <footer className="moya-premium-footer">
      <div className="moya-footer-invitation">
        <div>
          <p className="moya-kicker">Projectes Germans Moyà · Mallorca</p>
          <h2>Tu próxima etapa.<br /><em>Un espacio para vivirla.</em></h2>
        </div>
        <Link className="moya-footer-cta" href="/contacto">Cuéntanos tu proyecto<span aria-hidden="true"><ArrowUpRight aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} /></span></Link>
      </div>
      <div className="moya-footer-main">
        <div className="moya-footer-brand">
          <Link href="/" aria-label="Projectes Germans Moyà — Inicio"><img src="/images/logo-projectes.png" alt="Projectes Germans Moyà" width="1492" height="1054" loading="lazy" /></Link>
          <p>Construcción, reformas e interiorismo en Mallorca. El cuidado de los detalles, desde la primera idea.</p>
        </div>
        <nav className="moya-footer-nav" aria-label="Explora la web">
          <h3>Explora</h3>
          <Link href="/">Inicio</Link>
          <Link href="/proyectos">Espacios</Link>
          <Link href="/empresa">Nuestra empresa</Link>
          <Link href="/contacto">Contacto</Link>
        </nav>
        <nav className="moya-footer-nav" aria-label="Nuestros servicios">
          <h3>Qué podemos hacer</h3>
          <Link href="/servicios">Construcción</Link>
          <Link href="/servicios">Reformas</Link>
          <Link href="/servicios">Interiorismo</Link>
          <Link href="/servicios">Ver todos los servicios <span aria-hidden="true"><ArrowUpRight aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} /></span></Link>
        </nav>
        <div className="moya-footer-contact">
          <h3>Empecemos por una idea</h3>
          <p>Una nueva vivienda, una reforma o ese espacio que quieres transformar. Estamos para escucharte.</p>
          <TextLink href="/contacto">Hablemos de tu proyecto</TextLink>
          <span className="moya-footer-location">Mallorca · Illes Balears</span>
        </div>
      </div>
      <div className="moya-footer-bottom">
        <p>© {new Date().getFullYear()} Projectes Germans Moyà</p>
        <nav className="moya-footer-legal" aria-label="Información legal">
          {legalDocuments.map(({ title, href }) => (
            <a
              key={href}
              href={href}
              type="application/pdf"
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${title} (PDF, se abre en una pestaña nueva)`}
            >
              {title}
            </a>
          ))}
        </nav>
        <div className="moya-footer-utilities"><Link href="/login">Área privada</Link><a href="#contenido-principal">Volver arriba <span aria-hidden="true"><ArrowUp aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} /></span></a></div>
      </div>
      <div className="moya-footer-signature">
        <a className="moya-footer-studio" href="https://scwebstudio.tech" target="_blank" rel="noopener noreferrer" aria-label="Desarrollado por SCWebStudio (se abre en una pestaña nueva)">
          <span>Desarrollado por</span><img src="/images/logo-full-w.png" alt="SCWebStudio" width="1920" height="540" loading="lazy" />
        </a>
      </div>
    </footer>
  )
}
export function PublicShell({ children, inner = false }: { children: React.ReactNode; inner?: boolean }) {
  return <main className={`moya-site moya-refined${inner ? " moya-inner" : ""}`}><a className="moya-skip" href="#contenido-principal">Ir al contenido</a><MoyaHeader /><div id="contenido-principal" tabIndex={-1}>{children}</div><MoyaFooter /></main>
}
export function PageIntro({ eyebrow, title, accent, text }: { eyebrow: string; title: string; accent: string; text: string }) {
  return <header className="moya-editorial moya-page-intro"><p className="moya-kicker">{eyebrow}</p><h1>{title}<br /><em>{accent}</em></h1><p>{text}</p></header>
}
export function SpaceGallery({ compact = false }: { compact?: boolean }) {
  const spaces = [{ image: "fachada-2", title: "La vivienda mediterránea", detail: "Piedra, sombra y relación con el exterior." }, { image: "interior", title: "La vida en el interior", detail: "Piedra, luz y continuidad entre estancias." }, { image: "cocina", title: "El centro de la casa", detail: "Superficies naturales y espacios para compartir." }, { image: "cotidiano", title: "Lo cotidiano, con calma", detail: "Texturas y proporciones en los espacios más íntimos." }]
  return <><div className="moya-space-grid">{spaces.slice(0, compact ? 2 : 4).map(s => <figure key={s.image}><div className="moya-space-image"><img src={`/images/${s.image}.png`} alt={`${s.title}. Imagen de referencia arquitectónica.`} loading="lazy" /></div><figcaption><h3>{s.title}</h3><p>{s.detail}</p></figcaption></figure>)}</div></>
}
