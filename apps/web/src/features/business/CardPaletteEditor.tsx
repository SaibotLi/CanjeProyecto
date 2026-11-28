import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {useAuth} from '../auth/authContext'
import {useAuthority} from '../authority/authorityContext'
import {adminMessage} from '../admin/adminData'
import {MenuItemCard} from '../menu/components/MenuItemCard'
import type {MenuItem} from '../menu/types'
import type {Business} from './businessData'
import {cardPalettes,cardPaletteStyle,isCardPalette,type CardPalette} from './cardPalettes'
import {saveBusinessTheme} from './cardPaletteData'
import {
  isThemeAccent,
  isThemeFont,
  isThemeTemplate,
  isThemeTextTone,
  themeAccents,
  themeFonts,
  themePresets,
  themeTemplates,
  themeTextTones,
  type BusinessThemeValues,
} from './themeCatalog'

export function CardPaletteEditor({
  business,
  item,
  currencyPerPoint,
  pointsEnabled,
  onClose,
  onSaved,
  onSavedTheme,
}: {
  business: Business
  item?: MenuItem
  currencyPerPoint: number
  pointsEnabled: boolean
  onClose: () => void
  onSaved: (palette: CardPalette) => void
  onSavedTheme?: (theme: BusinessThemeValues) => void
}) {
  const auth = useAuth(), authority = useAuthority(), dialog = useRef<HTMLDialogElement>(null)
  const [theme, setTheme] = useState<BusinessThemeValues>(() => ({
    template: isThemeTemplate(business.presentation.template) ? business.presentation.template : 'night',
    accent: isThemeAccent(business.presentation.accent) ? business.presentation.accent : 'amber',
    card_palette: isCardPalette(business.presentation.card_palette) ? business.presentation.card_palette : 'original',
    font_preset: isThemeFont(business.presentation.font_preset) ? business.presentation.font_preset : 'industrial',
    text_tone: isThemeTextTone(business.presentation.text_tone) ? business.presentation.text_tone : 'auto',
  }))
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const saving = useRef(false), mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    const element = dialog.current
    element?.showModal()
    return () => { mounted.current = false; element?.close() }
  }, [])

  async function save() {
    if (saving.current) return
    saving.current = true; setBusy(true); setError('')
    try {
      const confirmed = await saveBusinessTheme(auth.store, authority.store, business.id, theme)
      if (mounted.current) {
        onSaved(confirmed.card_palette)
        onSavedTheme?.(confirmed)
        onClose()
      }
    } catch (cause) {
      if (mounted.current) setError(adminMessage(cause))
    } finally {
      saving.current = false
      if (mounted.current) setBusy(false)
    }
  }

  return (
    <dialog
      className="card-palette-dialog theme-editor-dialog"
      ref={dialog}
      aria-labelledby="card-palette-title"
      aria-describedby="card-palette-help"
      onCancel={event => { event.preventDefault(); if (!saving.current) onClose() }}
    >
      <form onSubmit={event => { event.preventDefault(); void save() }}>
        <h2 id="card-palette-title">Apariencia de {business.name}</h2>
        <p id="card-palette-help">
          Elegí una combinación lista o ajustá fondo, tarjetas, botones, texto y tipografía con contraste validado.
        </p>

        <div className="theme-preset-strip" role="group" aria-label="Combinaciones recomendadas">
          {themePresets.map(preset => (
            <button
              key={preset.id}
              type="button"
              className="theme-preset-btn"
              disabled={busy}
              onClick={() => setTheme(preset.values)}
            >
              <strong>{preset.name}</strong>
              <small>{preset.subtitle}</small>
            </button>
          ))}
        </div>

        <fieldset disabled={busy} className="card-palette-options">
          <legend>Fondo de la app</legend>
          {themeTemplates.map(tpl => (
            <label className="card-palette-option" key={tpl.id}>
              <input
                type="radio"
                name="theme-template"
                value={tpl.id}
                checked={theme.template === tpl.id}
                onChange={() => setTheme(t => ({...t, template: tpl.id}))}
              />
              <span className="theme-dot" style={{background: tpl.bg, borderColor: tpl.surface}} aria-hidden="true" />
              <span><strong>{tpl.name}</strong><small>{tpl.description}</small></span>
            </label>
          ))}
        </fieldset>

        <fieldset disabled={busy} className="card-palette-options">
          <legend>Botones, hover e íconos</legend>
          {themeAccents.map(acc => (
            <label className="card-palette-option" key={acc.id}>
              <input
                type="radio"
                name="theme-accent"
                value={acc.id}
                checked={theme.accent === acc.id}
                onChange={() => setTheme(t => ({...t, accent: acc.id}))}
              />
              <span
                className="theme-dot"
                style={{background: theme.template === 'light' ? acc.light : acc.dark}}
                aria-hidden="true"
              />
              <span><strong>{acc.name}</strong></span>
            </label>
          ))}
        </fieldset>

        <fieldset disabled={busy} className="card-palette-options">
          <legend>Tarjetas de productos</legend>
          {cardPalettes.map(palette => (
            <label className="card-palette-option" key={palette.id}>
              <input
                type="radio"
                name="card-palette"
                value={palette.id}
                checked={theme.card_palette === palette.id}
                onChange={() => setTheme(t => ({...t, card_palette: palette.id}))}
              />
              <span className="card-palette-swatch" style={cardPaletteStyle(palette.id)} aria-hidden="true"><span /><span /></span>
              <span><strong>{palette.name}</strong><small>{palette.description}</small></span>
            </label>
          ))}
        </fieldset>

        <fieldset disabled={busy} className="card-palette-options">
          <legend>Tipografía</legend>
          {themeFonts.map(font => (
            <label className="card-palette-option" key={font.id}>
              <input
                type="radio"
                name="theme-font"
                value={font.id}
                checked={theme.font_preset === font.id}
                onChange={() => setTheme(t => ({...t, font_preset: font.id}))}
              />
              <span><strong>{font.name}</strong><small>{font.description}</small></span>
            </label>
          ))}
        </fieldset>

        <fieldset disabled={busy} className="card-palette-options theme-tones-grid">
          <legend>Tono de texto</legend>
          {themeTextTones.map(tone => (
            <label className="card-palette-option" key={tone.id}>
              <input
                type="radio"
                name="theme-text-tone"
                value={tone.id}
                checked={theme.text_tone === tone.id}
                onChange={() => setTheme(t => ({...t, text_tone: tone.id}))}
              />
              <span><strong>{tone.name}</strong><small>{tone.description}</small></span>
            </label>
          ))}
        </fieldset>

        <div
          className="business-theme card-palette-preview theme-live-preview"
          data-template={theme.template}
          data-accent={theme.accent}
          data-font={theme.font_preset}
          data-text-tone={theme.text_tone}
          style={cardPaletteStyle(theme.card_palette) as CSSProperties}
        >
          <p className="theme-preview-eyebrow">Vista previa en vivo · sin cambios hasta guardar</p>
          <h3 className="theme-preview-heading">{business.name}</h3>
          <MenuItemCard
            item={item ?? {
              businessId: business.id, displayOrder: 0, id: 'palette-preview', categoryId: 'preview',
              name: 'Producto de tu carta', description: 'Así se ven fondo, tarjeta, tipografía y botones.',
              price: 8500, isAvailable: true, isFeatured: false, imagePresentation: 'cutout',
            }}
            currencyPerPoint={currencyPerPoint}
            pointsEnabled={pointsEnabled}
          />
          <div className="theme-preview-buttons">
            <span className="button-primary">Botón principal</span>
            <span className="button-secondary">Botón secundario</span>
          </div>
        </div>

        {error && <p className="card-palette-error" role="alert">{error}</p>}
        <div className="card-palette-actions">
          <button type="button" className="button-secondary" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="submit" className="button-primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar apariencia'}</button>
        </div>
      </form>
    </dialog>
  )
}
