import Link from "next/link"
export function StudioFrame({ children }: { children: React.ReactNode }) {
  return <div className="sc-proposals min-h-screen"><main className="sc-proposals-main">{children}</main></div>
}
export function StudioLogo() {
  return <Link href="/" className="sc-proposals-logo" aria-label="Construccions Germans Moya, inicio"><strong>Construccions<br />Germans Moya</strong></Link>
}
