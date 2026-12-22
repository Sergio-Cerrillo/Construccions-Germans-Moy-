"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"
import { createClient } from "@/lib/supabase/client"
import styles from "./login.module.css"

export function RecoveryForm({ change = false, invalid = false }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState(invalid ? "El enlace ha caducado o no es válido. Solicita otro desde este navegador." : "")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const values = new FormData(event.currentTarget)
    setBusy(true)
    setError("")
    try {
      const { auth } = createClient()
      if (change) {
        const password = String(values.get("password"))
        if (password !== values.get("repeat")) return setError("Las contraseñas no coinciden.")
        const { error } = await auth.updateUser({ password })
        if (error) return setError("No se pudo cambiar la contraseña. Usa una clave diferente o solicita otro enlace.")
        await auth.signOut({ scope: "local" })
      } else {
        const { error } = await auth.resetPasswordForEmail(String(values.get("email")).trim(), {
          redirectTo: window.location.origin + "/login/confirmar",
        })
        if (error) return setError("No se pudo enviar el enlace. Espera unos minutos y vuelve a intentarlo.")
      }
      setDone(true)
    } catch {
      setError("No se ha podido conectar. Inténtalo más tarde o contacta con administración.")
    } finally {
      setBusy(false)
    }
  }

  return <>
    <form className={styles.form} method="post" onSubmit={submit}>
      <div className={styles.recovery} role="status">
        <h2>{change ? done ? "Contraseña actualizada" : "Nueva contraseña" : done ? "Revisa tu correo" : "Recuperar contraseña"}</h2>
        <p>{change ? done ? "Ya puedes acceder con tu nueva contraseña." : "Elige una contraseña de al menos 12 caracteres."
          : done ? "Si existe una cuenta con ese correo, recibirás un enlace. Ábrelo en este mismo navegador."
          : "Introduce el correo de tu cuenta para recibir un enlace de recuperación."}</p>
      </div>
      {!done && <>
        {change ? ["password", "repeat"].map((id, i) => (
          <div className={styles.field} key={id}>
            <label htmlFor={id}>{i ? "Repite la contraseña" : "Nueva contraseña"}</label>
            <div className={styles.control}>
              <input id={id} type="password" name={id} autoComplete="new-password" minLength={12} maxLength={128} required disabled={busy}/>
            </div>
          </div>
        )) : (
          <div className={styles.field}>
            <label htmlFor="email">Correo electrónico</label>
            <div className={styles.control}>
              <input id="email" name="email" type="email" autoComplete="email" required disabled={busy} placeholder="tu@correo.com"/>
            </div>
          </div>
        )}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.submit} disabled={busy}>{busy ? "Procesando…" : change ? "Guardar contraseña" : "Enviar enlace"}</button>
      </>}
    </form>
    <Link href="/login" prefetch={false} className={styles.helpLink}>Volver al inicio de sesión</Link>
  </>
}
