"use client"

import { MoveHorizontal } from "lucide-react"
import { useState, type CSSProperties } from "react"

const constructionPhotos = {
  before: { src: "/images/construccion-antes.png", width: 976, height: 1291, alt: "Antes de la construcción" },
  after: { src: "/images/construccion-despues.PNG", width: 941, height: 1672, alt: "Después de la construcción" },
}

const kitchenPhotos = {
  before: { src: "/images/cocina-antes-despues-horizontal/cocina-antes.webp", width: 1168, height: 657, alt: "Antes: cocina clásica de madera sin isla" },
  after: { src: "/images/cocina-antes-despues-horizontal/cocina-despues.webp", width: 1168, height: 657, alt: "Después: cocina con isla de piedra y mobiliario de madera" },
}

export function MoyaComparison({ variant = "kitchen" }: { variant?: "kitchen" | "construction" }) {
  const [compare, setCompare] = useState(50)
  const construction = variant === "construction"
  const photos = construction ? constructionPhotos : kitchenPhotos

  return (
    <section className={construction ? "moya-editorial moya-construction-comparison" : "moya-editorial moya-reference-comparison"} aria-label={construction ? "Antes y después de la construcción" : undefined}>
      {construction ? <div className="moya-construction-copy">
        <h2>Nos encargamos de todo el proceso.</h2>
        <p>Desde la planificación y la preparación del terreno hasta los últimos acabados. Coordinamos los equipos y supervisamos la obra en cada etapa, hasta la entrega.</p>
        <p className="moya-reference-note">Desliza para ver el antes y el después.</p>
      </div> : <>
        <p className="moya-kicker">Una transformación de referencia</p>
        <h2>El mismo espacio.<br /><em>Otra forma de vivirlo.</em></h2>
      </>}
      <div className="moya-comparison" style={{ "--compare": `${compare}%` } as CSSProperties}>
        <img {...photos.after} loading="lazy" />
        <img {...photos.before} className="moya-before" loading="lazy" />
        <span className="before-label" style={{ opacity: compare > 8 ? 1 : 0 }}>Antes</span>
        <span className="after-label" style={{ opacity: compare < 92 ? 1 : 0 }}>Después</span>
        <div className="comparison-handle" aria-hidden="true"><span><MoveHorizontal aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} /></span></div>
        <input
          type="range"
          min="0"
          max="100"
          value={compare}
          onChange={event => setCompare(Number(event.target.value))}
          aria-label={construction ? "Comparar el antes y el después de la construcción" : "Comparar el antes y el después de la cocina"}
          aria-valuetext={`${compare}% de la imagen anterior visible`}
        />
      </div>
    </section>
  )
}
