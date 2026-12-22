import type { Metadata } from "next"
import { PublicShell, PageIntro, SpaceGallery, TextLink } from "@/components/company/moya-public"
import { MoyaContact } from "@/components/company/moya-contact"
export const metadata: Metadata = { title: "Contacto | Germans Moyà" }
export default function Page() { return <PublicShell inner><PageIntro eyebrow="Tu próximo espacio" title="Primero, escucharte." accent="Después, darle forma." text="Obra nueva, una reforma o un interior por repensar. El primer paso es conocer el espacio y lo que necesitas de él." /><MoyaContact /></PublicShell> }
