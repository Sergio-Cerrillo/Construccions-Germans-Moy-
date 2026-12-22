"use client"
import { useState, type FormEvent } from "react"
import { ArrowUpRight, Instagram } from "lucide-react"
const services = [{name:"Obra nueva"},{name:"Reformas integrales"},{name:"Cocinas y baños"},{name:"Interiorismo"},{name:"Decoración"}]
export function MoyaContact() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    service: "Reformas integrales",
    message: "",
  })
  function openMail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const subject = `Consulta sobre ${form.service}`
    const body = [
      `Nombre: ${form.name}`,
      `Correo electrónico: ${form.email}`,
      `Teléfono: ${form.phone}`,
      `Servicio: ${form.service}`,
      "",
      form.message,
    ].join("\n").replace(/\r?\n/g, "\r\n")

    window.location.href = `mailto:projectesgermansmoya@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }

  return (
      <section className="moya-section moya-contact" id="presupuesto">
        <div>
          <p className="p-eyebrow">Una primera conversación</p>
          <h2>
            Todo empieza
            <br />
            <em>por escucharte.</em>
          </h2>
          <p>Cuéntanos lo que tienes en mente.</p>
          <div className="moya-contact-channels">
            <a href="https://www.instagram.com/construccionsgermansmoyart/" target="_blank" rel="noopener noreferrer">
              <Instagram size={20} aria-hidden="true" />
              O si prefieres, contacta por Instagram
            </a>
            <a href="https://wa.me/34635420112" target="_blank" rel="noopener noreferrer">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2a10 10 0 0 0-8.65 15L2 22l5.15-1.35A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.58-1.4l-2.85.75.75-2.77A8.2 8.2 0 1 1 12 20.2Z" />
                <path d="M9.25 7.5c-.2-.45-.4-.46-.58-.47h-.5c-.18 0-.45.07-.69.33-.24.26-.9.88-.9 2.14 0 1.26.92 2.49 1.05 2.66.13.17 1.8 2.76 4.37 3.87 2.13.91 2.56.73 3.02.69.46-.04 1.49-.61 1.7-1.2.21-.59.21-1.1.15-1.2-.07-.11-.24-.17-.5-.3l-1.76-.83c-.24-.08-.41-.12-.58.13l-.81.96c-.15.17-.3.19-.56.06-.26-.13-1.1-.41-2.08-1.28-.77-.68-1.29-1.53-1.44-1.78-.15-.26-.02-.4.11-.53l.38-.45c.13-.15.17-.26.26-.43.08-.17.04-.32-.02-.45Z" />
              </svg>
              O si prefieres, contacta por WhatsApp
            </a>
          </div>
        </div>
        <form onSubmit={openMail} aria-describedby="moya-contact-mail-help">
          <div className="p-form-grid">
            <label>
              Tu nombre
              <input
                name="name"
                required
                minLength={2}
                maxLength={100}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                autoComplete="name"
                placeholder="Tu nombre"
              />
            </label>
            <label>
              Correo electrónico
              <input
                name="email"
                type="email"
                required
                maxLength={200}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                autoComplete="email"
                placeholder="nombre@example.com"
              />
            </label>
            <label>
              Teléfono
              <input
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                minLength={6}
                maxLength={30}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="000 000 000"
              />
            </label>
            <label>
              ¿Qué imaginas?
              <select
                value={form.service}
                onChange={(e) => setForm({ ...form, service: e.target.value })}
              >
                {services.map((s) => (
                  <option key={s.name}>{s.name}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Un poco sobre tu proyecto
            <textarea
              name="message"
              required
              minLength={10}
              maxLength={2000}
              rows={4}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="El espacio, tus ideas, lo que te gustaría cambiar…"
            />
          </label>
          <div className="moya-contact-mail">
            <button type="submit" className="p-button">
              Abrir en mi correo <ArrowUpRight size={18} aria-hidden="true" />
            </button>
            <p id="moya-contact-mail-help">Se abrirá un borrador en tu app de correo para que puedas revisarlo y enviarlo.</p>
          </div>
        </form>
      </section>
  )
}
