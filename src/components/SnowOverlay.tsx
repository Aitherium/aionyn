// Surface-accumulating Canvas2D snow physics + holiday garland for Aionyn. AGPL-3.0-only.
import { useEffect, useRef } from 'react'
import type { SnowMode, ThemeMode } from './ThemePicker'

const BIN_W = 6
const MAX_CARD_DEPTH = 11
const MAX_FLOOR_DEPTH = 15
const LEDGE_SEL = [
  '.stream-header',
  '.rail-section',
  '.signin-strip',
  '.pane-section',
  '.left-rail-foot',
  '.brand-lockup',
  'button.primary',
  '.feed-card',
  '.world-card',
  '.space-card',
  '.account-card',
].join(',')

interface Flake {
  x: number; y: number; r: number; vy: number; vx: number
  phase: number; amp: number; alpha: number; collides: boolean; glint: boolean
}
interface Puff { x: number; y: number; vx: number; vy: number; r: number; life: number }
interface Ledge {
  el: Element; left: number; right: number; top: number; bins: Float32Array; maxDepth: number
}

function seedDusting(bins: Float32Array, minH: number, maxH: number) {
  const n = bins.length
  if (n < 3) return
  const ph = Math.random() * Math.PI * 2
  for (let i = 1; i < n - 1; i++) {
    const t = i / (n - 1)
    bins[i] = Math.max(bins[i], Math.sin(t * Math.PI) * (minH + (maxH - minH) * (0.55 + 0.45 * Math.sin(t * 7 + ph))))
  }
  bins[0] = 0
  bins[n - 1] = 0
}

function relaxBins(bins: Float32Array, idx: number, maxD: number) {
  const n = bins.length
  for (let p = 0; p < 2; p++) {
    const lo = Math.max(1, idx - 3)
    const hi = Math.min(n - 2, idx + 3)
    for (let i = lo; i <= hi; i++) {
      if (bins[i] > maxD) bins[i] = maxD
      const dl = bins[i] - bins[i - 1]
      if (dl > 1.25) { const m = (dl - 1.25) * 0.36; bins[i] -= m; bins[i - 1] = Math.min(maxD, bins[i - 1] + m) }
      const dr = bins[i] - bins[i + 1]
      if (dr > 1.25) { const m = (dr - 1.25) * 0.36; bins[i] -= m; bins[i + 1] = Math.min(maxD, bins[i + 1] + m) }
    }
  }
  bins[0] = Math.min(bins[0], 1.1)
  bins[n - 1] = Math.min(bins[n - 1], 1.1)
}

function drawDrift(
  ctx: CanvasRenderingContext2D, left: number, baseY: number, bins: Float32Array, frost: boolean, icicles: boolean,
) {
  const n = bins.length
  if (n < 3) return
  let maxH = 0
  for (let i = 0; i < n; i++) if (bins[i] > maxH) maxH = bins[i]
  if (maxH < 0.45) return
  const g = ctx.createLinearGradient(0, baseY - maxH - 1, 0, baseY + 2)
  g.addColorStop(0, frost ? 'rgba(244,250,255,0.94)' : 'rgba(255,255,255,0.95)')
  g.addColorStop(1, frost ? 'rgba(186,224,250,0.72)' : 'rgba(218,236,248,0.75)')
  ctx.beginPath()
  ctx.moveTo(left, baseY + 1)
  for (let i = 0; i < n; i++) {
    const x = left + i * BIN_W
    const y = baseY - bins[i]
    if (i === 0) ctx.lineTo(x, y)
    else {
      const px = left + (i - 1) * BIN_W
      const py = baseY - bins[i - 1]
      ctx.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5)
    }
  }
  ctx.lineTo(left + (n - 1) * BIN_W, baseY + 1)
  ctx.closePath()
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.52)'
  ctx.lineWidth = 0.75
  ctx.stroke()

  if (icicles && maxH > 7) {
    ctx.fillStyle = 'rgba(210,238,255,0.45)'
    for (let i = 2; i < n - 2; i += 5) {
      if (bins[i] > 7.2) {
        const ix = left + i * BIN_W
        const len = Math.min(6.5, (bins[i] - 6.2) * 1.1)
        ctx.beginPath()
        ctx.moveTo(ix - 1.3, baseY + 1)
        ctx.lineTo(ix + 1.3, baseY + 1)
        ctx.lineTo(ix, baseY + 1 + len)
        ctx.closePath()
        ctx.fill()
      }
    }
  }
}

const BULB_CLASSES = ['b-gold', 'b-emerald', 'b-berry', 'b-frost']

export function SnowOverlay({
  theme,
  snowMode,
  shakeCount,
}: {
  theme: ThemeMode
  snowMode: SnowMode
  shakeCount: number
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const shakeRef = useRef<() => void>(() => {})
  const showGarland = theme === 'nixmas'
  const showSnow = (theme === 'nixmas' || theme === 'frost') && snowMode !== 'off'

  useEffect(() => {
    if (shakeCount > 0) shakeRef.current()
  }, [shakeCount])

  useEffect(() => {
    if (!showSnow) return
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return
    const canvas = canvasRef.current
    if (!canvas || typeof canvas.getContext !== 'function') return
    let ctx: CanvasRenderingContext2D | null = null
    try { ctx = canvas.getContext('2d') } catch { return }
    if (!ctx) return

    const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    let w = window.innerWidth
    let h = window.innerHeight
    let rafId = 0
    let windPhase = 0
    let lastScan = 0
    let seeded = false
    let lastMouseX = -9999
    const store = new WeakMap<Element, Float32Array>()
    let ledges: Ledge[] = []
    let floorBins = new Float32Array(Math.max(8, Math.ceil(w / BIN_W) + 1))
    const flakes: Flake[] = []
    const puffs: Puff[] = []

    const spawn = (randY: boolean): Flake => {
      const bg = Math.random() < 0.34
      return {
        x: Math.random() * w,
        y: randY ? Math.random() * h : -8 - Math.random() * 36,
        r: bg ? 0.9 + Math.random() : 1.4 + Math.random() * 1.9,
        vy: bg ? 0.35 + Math.random() * 0.45 : 0.7 + Math.random() * 1.0,
        vx: (Math.random() - 0.5) * 0.3,
        phase: Math.random() * Math.PI * 2,
        amp: bg ? 0.25 + Math.random() * 0.3 : 0.4 + Math.random() * 0.65,
        alpha: bg ? 0.32 + Math.random() * 0.25 : 0.65 + Math.random() * 0.32,
        collides: !bg,
        glint: !bg && Math.random() < 0.14,
      }
    }

    const scanLedges = (force: boolean) => {
      const now = performance.now()
      if (!force && now - lastScan < 240) return
      lastScan = now
      const els = document.querySelectorAll(LEDGE_SEL)
      const next: Ledge[] = []
      for (let i = 0; i < els.length && next.length < 44; i++) {
        const el = els[i]
        const r = el.getBoundingClientRect()
        if (r.width < 54 || r.height < 20 || r.top < 12 || r.top > h - 12 || r.right <= 0 || r.left >= w) continue
        const needed = Math.max(4, Math.ceil(r.width / BIN_W) + 1)
        let bins = store.get(el)
        if (!bins || bins.length !== needed) {
          const fresh = new Float32Array(needed)
          if (bins) fresh.set(bins.subarray(0, Math.min(bins.length, needed)))
          else if (seeded) seedDusting(fresh, 1.3, 3.6)
          bins = fresh
          store.set(el, bins)
        }
        next.push({ el, left: r.left + 4, right: r.right - 4, top: r.top, bins, maxDepth: r.height < 42 ? 7 : MAX_CARD_DEPTH })
      }
      ledges = next
      if (!seeded) {
        seeded = true
        for (const l of ledges) seedDusting(l.bins, 1.5, Math.min(4.2, l.maxDepth * 0.45))
        seedDusting(floorBins, 2.2, 5.5)
      }
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = Math.max(1, Math.floor(w * dpr))
      canvas.height = Math.max(1, Math.floor(h * dpr))
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      const fc = Math.max(8, Math.ceil(w / BIN_W) + 1)
      if (floorBins.length !== fc) {
        const nf = new Float32Array(fc)
        nf.set(floorBins.subarray(0, Math.min(fc, floorBins.length)))
        floorBins = nf
      }
      const target = snowMode === 'heavy' ? Math.min(165, Math.max(60, Math.round(w / 9))) : Math.min(75, Math.max(30, Math.round(w / 19)))
      while (flakes.length < target) flakes.push(spawn(true))
      if (flakes.length > target) flakes.length = target
      scanLedges(true)
    }

    const renderFrame = () => {
      ctx!.clearRect(0, 0, w, h)
      const isFrost = theme === 'frost'
      for (const l of ledges) drawDrift(ctx!, l.left, l.top + 1, l.bins, isFrost, true)
      drawDrift(ctx!, 0, h, floorBins, isFrost, false)
      for (const f of flakes) {
        ctx!.fillStyle = `rgba(242,249,255,${f.alpha.toFixed(2)})`
        ctx!.beginPath(); ctx!.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx!.fill()
      }
      for (const p of puffs) {
        ctx!.fillStyle = `rgba(255,255,255,${(p.life * 0.85).toFixed(2)})`
        ctx!.beginPath(); ctx!.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx!.fill()
      }
    }

    shakeRef.current = () => {
      for (const l of ledges) {
        for (let b = 0; b < l.bins.length; b++) {
          if (l.bins[b] > 1 && puffs.length < 160 && b % 2 === 0) {
            puffs.push({ x: l.left + b * BIN_W, y: l.top - l.bins[b], vx: (Math.random() - 0.5) * 3.6, vy: -1.3 - Math.random() * 2.5, r: 1.4 + Math.random() * 1.6, life: 1 })
          }
          l.bins[b] = 0
        }
      }
      for (let i = 0; i < floorBins.length; i++) floorBins[i] *= 0.25
      if (reduced) renderFrame()
    }

    const onMove = (e: MouseEvent) => {
      if (reduced) return
      const dx = lastMouseX > -9000 ? e.clientX - lastMouseX : 0
      lastMouseX = e.clientX
      for (const l of ledges) {
        if (e.clientX < l.left - 12 || e.clientX > l.right + 12 || Math.abs(e.clientY - l.top) > 18) continue
        const c = Math.floor((e.clientX - l.left) / BIN_W)
        for (let b = Math.max(0, c - 2); b <= Math.min(l.bins.length - 1, c + 2); b++) {
          if (l.bins[b] > 0.8) {
            l.bins[b] = Math.max(0, l.bins[b] - 2.6)
            if (puffs.length < 80 && Math.random() < 0.7) {
              puffs.push({ x: l.left + b * BIN_W, y: l.top - l.bins[b] - 2, vx: Math.max(-3.2, Math.min(3.2, dx * 0.15 + (Math.random() - 0.5) * 1.3)), vy: -0.9 - Math.random() * 1.7, r: 1.2 + Math.random() * 1.4, life: 1 })
            }
          }
        }
      }
    }

    const tick = () => {
      if (document.hidden) { rafId = 0; return }
      scanLedges(false)
      windPhase += 0.008
      const wind = Math.sin(windPhase) * 0.34
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]
        f.phase += 0.022
        f.x += f.vx + wind + Math.sin(f.phase) * f.amp
        f.y += f.vy
        if (f.x < -8) f.x = w + 6
        if (f.x > w + 8) f.x = -6
        let landed = false
        if (f.collides) {
          for (const l of ledges) {
            if (f.x < l.left || f.x > l.right) continue
            const bin = Math.max(0, Math.min(l.bins.length - 1, Math.floor((f.x - l.left) / BIN_W)))
            if (f.y >= l.top - l.bins[bin] && f.y <= l.top + 6 && l.bins[bin] < l.maxDepth && Math.random() < 0.72) {
              l.bins[bin] = Math.min(l.maxDepth, l.bins[bin] + 0.75 + f.r * 0.25)
              relaxBins(l.bins, bin, l.maxDepth)
              landed = true
              break
            }
          }
        }
        if (!landed && f.y >= h - 2) {
          const fb = Math.max(0, Math.min(floorBins.length - 1, Math.floor(f.x / BIN_W)))
          if (f.collides && floorBins[fb] < MAX_FLOOR_DEPTH) {
            floorBins[fb] = Math.min(MAX_FLOOR_DEPTH, floorBins[fb] + 0.65)
            relaxBins(floorBins, fb, MAX_FLOOR_DEPTH)
          }
          landed = true
        }
        if (landed || f.y > h + 10) flakes[i] = spawn(false)
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]
        p.x += p.vx; p.y += p.vy; p.vy += 0.085; p.vx *= 0.985; p.life -= 0.022
        if (p.life <= 0 || p.y > h + 10) puffs.splice(i, 1)
      }
      renderFrame()
      rafId = requestAnimationFrame(tick)
    }

    const onScroll = () => scanLedges(true)
    const onVis = () => { if (!document.hidden && !rafId && !reduced) rafId = requestAnimationFrame(tick) }
    resize()
    window.addEventListener('resize', resize, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('mousemove', onMove, { passive: true })
    document.addEventListener('visibilitychange', onVis)
    const obs = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => scanLedges(false)) : null
    if (obs) obs.observe(document.body, { childList: true, subtree: true })

    if (reduced) renderFrame()
    else rafId = requestAnimationFrame(tick)

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('mousemove', onMove)
      document.removeEventListener('visibilitychange', onVis)
      if (obs) obs.disconnect()
      ctx!.clearRect(0, 0, w, h)
    }
  }, [showSnow, snowMode, theme])

  if (!showGarland && !showSnow) return null

  return (
    <>
      {showGarland && (
        <div className="aionyn-garland" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => (
            <span key={i} className={`aionyn-bulb ${BULB_CLASSES[i % BULB_CLASSES.length]}`} />
          ))}
        </div>
      )}
      {showSnow && <canvas ref={canvasRef} className="aionyn-snow-canvas" aria-hidden="true" />}
    </>
  )
}
