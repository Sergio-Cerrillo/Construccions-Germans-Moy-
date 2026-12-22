import { MoyaComparison } from "@/components/company/moya-comparison"
import type { Metadata } from "next"
import { PublicShell, PageIntro, SpaceGallery, PhotoInvitation } from "@/components/company/moya-public"
export const metadata: Metadata = { title: "Espacios | Germans Moyà" }
export default function Page() { return <PublicShell inner><PageIntro eyebrow="Una mirada a los espacios" title="La arquitectura se vive." accent="El detalle se siente." text="Una selección de referencias para hablar de proporción, materiales y formas de habitar. El punto de partida para imaginar tu proyecto." /><section className="moya-editorial moya-gallery-page"><SpaceGallery /><PhotoInvitation title="¿Qué te gustaría transformar?" action="Hablemos de tu espacio" image="/images/interior.webp" /></section><MoyaComparison /></PublicShell> }
