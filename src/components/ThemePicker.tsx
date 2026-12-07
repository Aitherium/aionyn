// Compact multi-theme switcher for Aionyn (dark, light, nixmas, frost, hearth + snow controls). AGPL-3.0-only.
import { useEffect, useRef, useState } from 'react'

export type ThemeMode = 'dark' | 'light' | 'nixmas' | 'frost' | 'hearth'
export type SnowMode = 'heavy' | 'gentle' | 'off'

export const THEME_OPTIONS: ReadonlyArray<{
  id: ThemeMode
  label: string
  icon: string
  tag: string
  hasSnow: boolean
}> = [
  { id: 'nixmas', label: 'Nixmas', icon: '🎄', tag: 'snow', hasSnow: true },
  { id: 'frost', label: 'Frost', icon: '❄', tag: 'snow', hasSnow: true },
  { id: 'hearth', label: 'Hearth', icon: '🔥', tag: 'warm', hasSnow: false },
  { id: 'dark', label: 'Obsidian', icon: '◆', tag: 'dark', hasSnow: false },
  { id: 'light', label: 'Daylight', icon: '☀', tag: 'light', hasSnow: false },
]

export const VALID_THEME_MODES: ReadonlySet<string> = new Set(THEME_OPTIONS.map(t => t.id))

export function ThemePicker({
  theme,
  snowMode,
  onSelectTheme,
  onCycleSnow,
  onShakeSnow,
}: {
  theme: ThemeMode
  snowMode: SnowMode
  onSelectTheme: (next: ThemeMode) => void
  onCycleSnow: () => void
  onShakeSnow: () => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const active = THEME_OPTIONS.find(t => t.id === theme) || THEME_OPTIONS[3]

  useEffect(() => {
    if (!open) return
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('click', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('click', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const snowLabel = snowMode === 'heavy' ? '❄ Heavy' : snowMode === 'gentle' ? '❄ Gentle' : '❄ Off'

  return (
    <div className="theme-picker-wrap" ref={wrapRef}>
      <button
        type="button"
        className="theme-menu-btn"
        aria-expanded={open}
        aria-label="Choose Aionyn theme"
        onClick={(e) => { e.stopPropagation(); setOpen(o => !o) }}
      >
        <span>{active.icon}</span>
        <span>{active.label}</span>
      </button>
      {open && (
        <div className="theme-popover" role="dialog" aria-label="Aionyn themes">
          <div className="theme-pop-head">
            <span>Aionyn Themes</span>
            <span>Saved</span>
          </div>
          {THEME_OPTIONS.map(opt => (
            <button
              key={opt.id}
              type="button"
              className="theme-opt"
              aria-pressed={opt.id === theme}
              data-theme-opt={opt.id}
              onClick={() => onSelectTheme(opt.id)}
            >
              <span className="theme-opt-left">
                <span className={`theme-swatch sw-${opt.id}`} aria-hidden="true" />
                <span>{opt.icon} {opt.label}</span>
              </span>
              <span className="mono xs muted">{opt.tag}</span>
            </button>
          ))}
          {active.hasSnow && (
            <div className="theme-snow-controls">
              <button type="button" className="theme-snow-btn" onClick={onCycleSnow}>
                {snowLabel}
              </button>
              <button type="button" className="theme-snow-btn" onClick={onShakeSnow}>
                💨 Shake
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
