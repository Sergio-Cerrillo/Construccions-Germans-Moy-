"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, LockKeyhole, Menu, X } from "lucide-react";

export function MoyaHeader() {
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [floating, setFloating] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setFloating(window.scrollY > 24);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pageshow", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pageshow", update);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !headerRef.current?.contains(event.target)
      )
        setOpen(false);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const desktop = matchMedia("(min-width: 761px)");
    const resize = () => {
      if (desktop.matches) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keyboard);
    desktop.addEventListener("change", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keyboard);
      desktop.removeEventListener("change", resize);
    };
  }, [open]);

  return (
    <header
      ref={headerRef}
      className="moya-topbar"
      data-floating={floating}
      data-menu-open={open}
    >
      <Link href="/" className="moya-header-logo" aria-label="Germans Moyà · Inicio" onClick={() => setOpen(false)}>
        <img src="/images/logo-sin-fondo.png" alt="Construccions Germans Moyà" width={1261} height={1247} fetchPriority="high" />
      </Link>
      <nav
        id="moya-main-navigation"
        className={open ? "open" : ""}
        aria-label="Navegación principal"
      >
        {[
          ["Inicio", "/"],
          ["Espacios", "/proyectos"],
          ["Servicios", "/servicios"],
          ["Empresa", "/empresa"],
        ].map(([label, id]) => (
          <Link key={id} href={id} aria-current={pathname === id ? "page" : undefined} onClick={() => setOpen(false)}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="moya-header-actions">
        <Link className="moya-nav-cta" href="/contacto" onClick={() => setOpen(false)}>
          Hablamos <ArrowUpRight size={16} />
        </Link>
        <Link href="/login" className="moya-private-access" aria-label="Acceder al área privada" title="Área privada" onClick={() => setOpen(false)}>
          <LockKeyhole size={19} />
        </Link>
      </div>
      <button
        ref={buttonRef}
        type="button"
        className="moya-mobile-menu"
        aria-label={
          open ? "Cerrar menú principal" : "Abrir menú principal"
        }
        aria-expanded={open}
        aria-controls="moya-main-navigation"
        onClick={() => setOpen((value) => !value)}
      >
        <span>Menú</span>
        {open ? <X size={19} /> : <Menu size={19} />}
      </button>
    </header>
  );
}
