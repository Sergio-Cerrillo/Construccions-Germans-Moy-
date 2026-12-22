"use client"

import { ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from "lucide-react"
import { useState, type FormEvent } from "react"
import Link from "next/link"
import { signIn } from "@/app/login/actions"
import styles from "@/app/login/login.module.css"

export function PrivateLogin() {
  const [visible, setVisible] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError("")
    try {
      const result = await signIn({ error: "" }, form)
      setError(result.error)
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <form className={styles.form} method="post" onSubmit={submit} aria-busy={pending}>
        <div className={styles.field}>
          <label htmlFor="email">Correo electrónico</label>
          <div className={styles.control}>
            <Mail size={19} strokeWidth={1.5} aria-hidden="true" />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="tu@correo.com"
              required
              disabled={pending}
            />
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="password">Contraseña</label>
          <div className={styles.control}>
            <LockKeyhole size={19} strokeWidth={1.5} aria-hidden="true" />
            <input
              id="password"
              name="password"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="••••••••"
              required
              disabled={pending}
            />
            <button
              className={styles.reveal}
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-controls="password"
              disabled={pending}
            >
              {visible ? <EyeOff size={20} strokeWidth={1.6} /> : <Eye size={20} strokeWidth={1.6} />}
            </button>
          </div>
        </div>

        {error && (
          <p className={styles.error} role="alert">
            <CircleAlert size={18} aria-hidden="true" />
            {error}
          </p>
        )}

        <button type="submit" className={styles.submit} disabled={pending}>
          {pending ? (
            <>Comprobando acceso… <LoaderCircle className={styles.spinner} size={19} aria-hidden="true" /></>
          ) : (
            <>Iniciar sesión <ArrowRight size={20} strokeWidth={1.8} aria-hidden="true" /></>
          )}
        </button>
      </form>

      <Link className={styles.helpLink} href="/login/recuperar">¿Has olvidado tu contraseña?</Link>
    </>
  )
}
