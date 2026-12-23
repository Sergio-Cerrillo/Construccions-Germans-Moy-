"use client"

import { ArrowUpRight } from "lucide-react"
import { useEffect, useRef, useState } from 'react'
import './moya-cinema.css'

const villaScenes = [
  { label: 'Construcción y reforma en Mallorca', accent: 'para vivirla.', title: 'Arquitectura', text: 'Construccions Germans Moyà' },
  { label: 'La luz. La materia. El espacio.', accent: 'con el exterior.', title: 'En diálogo', text: '' },
  { label: 'Una mirada al conjunto', accent: 'en los detalles.', title: 'El carácter,', text: '' },
]

// Opacity depends only on position, so stopping or reversing scroll freezes/reverses it.
function opacityAt(p: number, i: number) {
  const local = p * 3 - i
  if (local < 0 || local > 1) return 0
  return Math.max(0, Math.min(1, i === 0 ? 1 : local / .14, i === 2 ? 1 : (1 - local) / .14))
}

const constructionScenes = [
  { label: '01 / El origen', title: 'Preparar el terreno.', accent: 'Definir la base.', text: '' },
  { label: '02 / La estructura', title: 'Levantar la idea.', accent: 'Dar forma al espacio.', text: '' },
  { label: '03 / La vivienda', title: 'Completar el conjunto.', accent: 'Cuidar los encuentros.', text: '' },
]

export function MoyaCinema({ variant = 'villa' }: { variant?: 'villa' | 'construction' }) {
  const construction = variant === 'construction'
  const scenes = construction ? constructionScenes : villaScenes
  const source = construction ? '/videos/construccion-scroll.mp4' : '/videos/recorrido-villa.mp4?v=1080'
  const mobileSource = construction ? '/videos/construccion-movil.mp4?v=2' : '/videos/recorrido-movil.mp4?v=2'
  const poster = construction ? '/videos/construccion-poster.webp' : '/videos/recorrido-villa-inicio.jpg'
  const mobilePoster = construction ? '/videos/construccion-movil-inicio.jpg' : '/videos/recorrido-movil-inicio.jpg'
  const section = useRef<HTMLElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const cards = useRef<(HTMLElement | null)[]>([])
  const [mode, setMode] = useState<'pending' | 'scroll' | 'static'>('pending')
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const mobile = matchMedia('(max-width: 760px)')
    const media = video.current!
    let observer: IntersectionObserver | undefined
    let frame = 0, target = 0, disposed = false, failed = false
    let lastRender: number | undefined
    const seek = () => {
      if (!disposed && !media.seeking && media.readyState >= 1 && Number.isFinite(media.duration)) {
        const time = target * Math.max(0, media.duration - 1 / 24)
        if (Math.abs(media.currentTime - time) > 1 / 48) media.currentTime = time
      }
    }
    const render = (now: number) => {
      frame = 0
      if (failed || preference.matches || !section.current) return
      const box = section.current.getBoundingClientRect()
      // The last frames play while the next section enters the viewport.
      const stageHeight = media.parentElement?.offsetHeight || innerHeight
      const travel = section.current.offsetHeight - stageHeight * .58
      const progress = Math.max(0, Math.min(1, -box.top / Math.max(1, travel)))
      // Smooth touch scroll bursts, keeping video and captions on the same timeline.
      const delta = progress - target
      const elapsed = lastRender === undefined ? 0 : now - lastRender
      lastRender = now
      if (mobile.matches && elapsed > 0 && Math.abs(delta) > .001 && Math.abs(delta) < .45) {
        target += delta * (1 - Math.exp(-Math.min(elapsed, 32) / 55))
        frame = requestAnimationFrame(render)
      } else target = progress
      section.current.style.setProperty('--cinema-progress', String(target))
      cards.current.forEach((card, i) => {
        if (!card) return
        const opacity = opacityAt(target, i)
        const local = Math.max(0, Math.min(1, target * 3 - i))
        const eased = opacity * opacity * (3 - 2 * opacity)
        card.style.opacity = String(eased)
        card.style.setProperty('--reveal', String(eased))
        card.style.setProperty('--drift', `${(local - .5) * -18}px`)
        card.style.transform = `translate3d(${(1 - eased) * (i === 1 ? 28 : -28)}px,${(1 - eased) * (local < .5 ? 24 : -24)}px,0)`
        card.style.visibility = opacity > 0 ? 'visible' : 'hidden'
        card.inert = opacity < .5
        card.setAttribute('aria-hidden', String(opacity < .5))
      })
      seek()
    }
    const update = () => { if (!frame) frame = requestAnimationFrame(render) }
    const showStatic = () => {
      failed = true
      setMode('static')
      cards.current.forEach(card => { if (card) { card.removeAttribute('style'); card.inert = false; card.removeAttribute('aria-hidden') } })
    }
    const configure = () => {
      failed = false
      setMode(preference.matches ? 'static' : 'scroll')
      media.pause()
      observer?.disconnect()
      if (!preference.matches) {
        const selectedSource = mobile.matches ? mobileSource : source
        const load = () => {
          if (media.getAttribute('src') === selectedSource) return
          media.parentElement?.removeAttribute('data-video-ready')
          media.src = selectedSource
          media.load()
        }
        if (construction && section.current && !media.hasAttribute('src')) {
          observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { load(); observer?.disconnect() } }, { rootMargin: '100% 0px' })
          observer.observe(section.current)
        } else load()
        update()
      } else {
        media.parentElement?.removeAttribute('data-video-ready')
        media.removeAttribute('src')
        media.load()
        cards.current.forEach(card => { if (card) { card.removeAttribute('style'); card.inert = false; card.removeAttribute('aria-hidden') } })
      }
    }
    media.addEventListener('loadedmetadata', update)
    media.addEventListener('seeked', seek)
    media.addEventListener('error', showStatic)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    preference.addEventListener('change', configure)
    mobile.addEventListener('change', configure)
    configure()
    return () => {
      disposed = true; observer?.disconnect(); cancelAnimationFrame(frame)
      media.removeEventListener('loadedmetadata', update); media.removeEventListener('seeked', seek); media.removeEventListener('error', showStatic)
      window.removeEventListener('scroll', update); window.removeEventListener('resize', update)
      preference.removeEventListener('change', configure)
      mobile.removeEventListener('change', configure)
    }
  }, [source, mobileSource, construction])
  return <section ref={section} className={`moya-cinema${construction ? ' moya-cinema-construction' : ''}`} data-motion={mode} aria-label={construction ? 'De los cimientos a la vivienda terminada' : 'Recorrido por una villa en Mallorca'}>
    <div className="moya-cinema-stage">
      <picture>
        <source media="(max-width: 760px)" srcSet={mobilePoster} />
        <img className="moya-cinema-poster" src={poster} alt={construction ? 'Vivienda terminada: el resultado de nuestro proceso de construcción' : 'Villa contemporánea con piscina, fachada de piedra y entrada acristalada'} fetchPriority={construction ? 'auto' : 'high'} loading={construction ? 'lazy' : 'eager'} />
      </picture>
      <video onLoadedData={event => { event.currentTarget.parentElement?.setAttribute('data-video-ready', 'true') }} ref={video} className="moya-cinema-video" muted playsInline preload="auto" aria-hidden="true" />
      <div className="moya-cinema-shade" aria-hidden="true" />
      <div className="moya-cinema-copy">{scenes.map((scene, i) => <article key={scene.label} ref={node => { cards.current[i] = node }} className={`moya-cinema-scene scene-${i}`}>
        <div className="moya-cinema-rule" aria-hidden="true" /><p className="moya-cinema-eyebrow">{scene.label}</p>
        {!construction && i === 0 ? <h1><span>{scene.title}</span><em>{scene.accent}</em></h1> : <h2><span>{scene.title}</span><em>{scene.accent}</em></h2>}{scene.text && <p className="moya-cinema-description">{scene.text}</p>}
        {construction && i === 2 && <a className="moya-cinema-cta" href="/empresa">Nuestro método <span aria-hidden="true"><ArrowUpRight aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} /></span></a>}
      </article>)}</div>
      <div className="moya-cinema-scroll"><svg className="moya-cinema-scroll-arrow" width="20" height="28" viewBox="0 0 20 28" fill="none" aria-hidden="true"><path d="M10 1v24m-6-6 6 6 6-6" stroke="currentColor" strokeWidth="1" /></svg><p>Desliza para descubrir</p></div>
      <span className="moya-cinema-progress" aria-hidden="true" />
    </div>
  </section>
}
