import { ArrowUpRight, ArrowDown } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { MoyaCinema } from "./moya-cinema"
import { MoyaComparison } from "./moya-comparison"
import { PublicShell, SpaceGallery, TextLink } from "./moya-public"

export function MoyaLanding() {
  return <PublicShell>
    <MoyaCinema />
    <section className="moya-editorial" id="proyectos" tabIndex={-1}>
      <div className="moya-editorial-heading"><div><p className="moya-kicker">Materiales, proporción y luz</p><h2>Una manera de<br /><em>entender el espacio.</em></h2></div><TextLink href="/proyectos">Explorar los espacios</TextLink></div>
      <SpaceGallery compact />
    </section>
    <section className="moya-brand-statement moya-photo-card" id="contenido-existente" tabIndex={-1} aria-labelledby="moya-statement-title">
      <Image className="moya-brand-image" src="/images/casa-logo.webp" alt="Vivienda mediterránea al atardecer con el emblema de Germans Moyà grabado en piedra" width={1672} height={941} loading="eager" unoptimized />
      <div className="moya-brand-copy">
        <p className="moya-kicker">El oficio. Nuestra firma.</p>
        <h2 id="moya-statement-title">El lugar que imaginas.<br /><em>El oficio de hacerlo realidad.</em></h2>
        <p>Construcción, reforma e interiorismo en Mallorca. Una misma atención, desde la primera decisión hasta el último acabado.</p>
        <Link className="moya-footer-cta moya-photo-action" href="/empresa">Nuestra forma de trabajar<span aria-hidden="true"><ArrowUpRight aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} /></span></Link>
      </div>
    </section>
    <div className="moya-process-intro"><p className="moya-kicker">Del resultado al origen</p><h2>Detrás de una casa,<br /><em>cada decisión cuenta.</em></h2><p>Recorre la construcción. Del terreno a la vivienda terminada.</p><a href="#despues-construccion">Continuar sin animación <ArrowDown aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} /></a></div>
    <MoyaCinema variant="construction" />
    <section className="moya-editorial moya-service-overview" id="despues-construccion" tabIndex={-1}><p className="moya-kicker">Cómo podemos ayudarte</p><h2>Tu proyecto.<br /><em>Una visión de conjunto.</em></h2><div className="moya-service-columns">{[["01", "Obra nueva", "Construir una vivienda desde el inicio, con una planificación que conecte espacios, materiales y ejecución."],["02", "Reforma integral", "Replantear lo existente para adaptarlo a una nueva forma de vivir."],["03", "Interiores", "Resolver cocinas, baños y estancias con atención al uso, la textura y la luz."]].map(([n,t,d])=><article key={n}><span>{n}</span><h3>{t}</h3><p>{d}</p></article>)}</div><TextLink href="/servicios">Conocer nuestros servicios</TextLink></section>
    <section className="moya-home-close">
      <p className="moya-kicker">Germans Moyà · Mallorca</p>
      <h2>Construir con criterio.<br /><em>Trabajar con cercanía.</em></h2>
    </section>
    <MoyaComparison variant="construction" />
  </PublicShell>
}
