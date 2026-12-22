import { LoaderCircle } from "lucide-react"
import styles from "./login.module.css"

export default function LoginLoading() {
  return (
    <div className={styles.loading} role="status">
      <LoaderCircle className={styles.spinner} size={24} aria-hidden="true" />
      Preparando el acceso…
    </div>
  )
}
