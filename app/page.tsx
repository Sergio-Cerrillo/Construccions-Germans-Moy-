import type { Metadata } from "next"
import { MoyaLanding } from "@/components/company/moya-landing"
export const metadata: Metadata = {
  title: "Projectes Germans Moya",
}
export default function MoyaPage() {
  return <MoyaLanding />
}
