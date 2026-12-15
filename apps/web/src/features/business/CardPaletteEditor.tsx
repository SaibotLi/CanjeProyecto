import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {useAuth} from '../auth/authContext'
import {useAuthority} from '../authority/authorityContext'
import {adminMessage} from '../admin/adminData'
import {MenuItemCard} from '../menu/components/MenuItemCard'
import type {MenuItem} from '../menu/types'
import type {Business} from './businessData'
import {cardPalettes,cardPaletteStyle,type CardPalette} from './cardPalettes'
import {saveBusinessTheme} from './cardPaletteData'
import {
  isLightTemplate,
  productLayouts,
  normalizeBusinessTheme,
  themeRadii,
  themeBackdrops,
  themeAccents,
  themeFonts,
  themePresets,
  themeTemplates,
  themeTextTones,
  type BusinessThemeValues,
} from './themeCatalog'

const isPresetSelected = (a: BusinessThemeValues, b: BusinessThemeValues) =>
  a.template === b.template
  && a.accent === b.accent
  && a.card_palette === b.card_palette
  && a.font_preset === b.font_preset
  && a.text_tone === b.text_tone
  && (a.radius ?? 'soft') === (b.radius ?? 'soft')
  && (a.backdrop ?? 'solid') === (b.backdrop ?? 'solid')

export function ThemeAppearanceEditor({
  businessId,
  businessName,
  theme,
  onChange,
  item,
  currencyPerPoint,
  pointsEnabled,
  disabled = false,
  layoutOnly = false,
  titleId,
  helpId,
  title,
  helpText = 'Probá una combinación o ajustá cada detalle. Los cambios se aplican al guardar.',
}: {
  businessId: string
  businessName: string
  theme: BusinessThemeValues
  onChange: (updater: (prev: BusinessThemeValues) => BusinessThemeValues) => void
  item?: MenuItem
  currencyPerPoint: number
  pointsEnabled: boolean
  disabled?: boolean
  layoutOnly?: boolean
  titleId?: string
  helpId?: string
  title?: string
  helpText?: string
}) {
  const [previewExpanded, setPreviewExpanded] = useState(true)

  return (
    <div className="theme-editor-surface">
      <div className="theme-editor-header">
        <div>
          {title ? <h2 id={titleId}>{title}</h2> : <h3 className="theme-controls-heading">Estilos y vista previa</h3>}
          <p id={helpId}>{helpText}</p>
        </div>
        <button
          type="button"
          className="theme-preview-toggle"
          aria-expanded={previewExpanded}
          aria-controls="theme-live-preview"
          onClick={() => setPreviewExpanded(v => !v)}
        >
          {previewExpanded ? 'Ocultar vista previa' : 'Ver vista previa'}
        </button>
      </div>

      <div className={`theme-editor-layout${previewExpanded ? '' : ' theme-preview-hidden'}`}>
        {previewExpanded && (
          <aside id="theme-live-preview" className="theme-preview-pane" aria-label="Vista previa en vivo">
            <div
              className="business-theme card-palette-preview theme-live-preview"
              data-product-layout={theme.product_layout ?? 'vertical'}
              data-template={theme.template}
              data-accent={theme.accent}
              data-font={theme.font_preset}
              data-text-tone={theme.text_tone}
              data-radius={theme.radius ?? 'soft'}
              data-backdrop={theme.backdrop ?? 'solid'}
              style={cardPaletteStyle(theme.card_palette) as CSSProperties}
            >
              <p className="theme-preview-eyebrow">Vista previa · sin guardar</p>
              <h3 className="theme-preview-heading">{businessName}</h3>
              <MenuItemCard
                item={{...(item ?? {
                  businessId, displayOrder: 0, id: 'palette-preview', categoryId: 'preview',
                  name: 'Producto de tu carta', description: 'Así se ven fondo, tarjeta, tipografía y botones.',
                  price: 8500, isAvailable: true, isFeatured: false, imagePresentation: 'cutout',
                }), isFeatured: false, description: undefined}}
                currencyPerPoint={currencyPerPoint}
                pointsEnabled={pointsEnabled}
              />
              <div className="theme-preview-buttons">
                <span className="button-primary">Botón de ejemplo</span>
              </div>
            </div>
          </aside>
        )}

        <div className="theme-controls-pane">
          <fieldset className="card-palette-options" disabled={disabled}>
            <legend>Disposición de los productos</legend>
            {productLayouts.map(layout => <button key={layout} type="button"
              className={(theme.product_layout ?? 'vertical') === layout ? 'button-primary' : 'button-secondary'}
              aria-pressed={(theme.product_layout ?? 'vertical') === layout}
              onClick={() => onChange(current => ({...current, product_layout: layout}))}>
              {layout === 'vertical' ? 'Vertical · foto arriba' : 'Horizontal · foto al lado'}
            </button>)}
          </fieldset>
          {!layoutOnly && <>
          <h3 className="theme-controls-heading">Estilos recomendados (1 clic)</h3>
          <div className="theme-preset-strip" role="group" aria-label="Estilos recomendados (1 clic)">
            {themePresets.map(preset => {
              const active = isPresetSelected(theme, preset.values)
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`business-theme theme-preset-btn${active ? ' theme-preset-active' : ''}`}
                  data-template={preset.values.template}
                  data-accent={preset.values.accent}
                  data-font={preset.values.font_preset}
                  data-text-tone={preset.values.text_tone}
                  data-radius={preset.values.radius ?? 'soft'}
                  data-backdrop={preset.values.backdrop ?? 'solid'}
                  style={cardPaletteStyle(preset.values.card_palette) as CSSProperties}
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => onChange(current => ({...preset.values, product_layout: current.product_layout}))}
                >
                  <span className="theme-preset-top">
                    <strong>{preset.name}</strong>
                    <span className="theme-preset-pill" aria-hidden="true">Botón</span>
                  </span>
                  <small>{preset.subtitle}</small>
                </button>
              )
            })}
          </div>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>Fondo de la app</legend>
            {[...themeTemplates].sort((a, b) => Number(isLightTemplate(b.id)) - Number(isLightTemplate(a.id))).map(tpl => (
              <label
                className="card-palette-option theme-template-option"
                key={tpl.id}
                style={{
                  '--opt-bg': tpl.bg,
                  '--opt-surface': tpl.surface,
                  '--opt-ink': isLightTemplate(tpl.id) ? '#14171c' : '#f4f6f9',
                  '--opt-muted': isLightTemplate(tpl.id) ? '#525b68' : '#b8c3d0',
                } as CSSProperties}
              >
                <input
                  type="radio"
                  name="theme-template"
                  value={tpl.id}
                  checked={theme.template === tpl.id}
                  onChange={() => onChange(t => ({...t, template: tpl.id}))}
                />
                <span className="theme-dot" style={{background: tpl.bg, borderColor: tpl.surface}} aria-hidden="true" />
                <span><strong>{tpl.name}</strong><small>{tpl.description}</small></span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>Botones, hover e íconos</legend>
            {themeAccents.map(acc => {
              const hex = isLightTemplate(theme.template) ? acc.light : acc.dark
              return (
                <label className="card-palette-option" key={acc.id}>
                  <input
                    type="radio"
                    name="theme-accent"
                    value={acc.id}
                    checked={theme.accent === acc.id}
                    onChange={() => onChange(t => ({...t, accent: acc.id}))}
                  />
                  <span
                    className="theme-dot"
                    style={{background: hex, borderColor: hex}}
                    aria-hidden="true"
                  />
                  <span><strong>{acc.name}</strong></span>
                  <span
                    className="theme-accent-chip"
                    style={{background: hex, color: isLightTemplate(theme.template) ? '#ffffff' : '#0b0f14'}}
                    aria-hidden="true"
                  >
                    Ver
                  </span>
                </label>
              )
            })}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>Tarjetas de productos</legend>
            {cardPalettes.map(palette => (
              <label className="card-palette-option" key={palette.id}>
                <input
                  type="radio"
                  name="card-palette"
                  value={palette.id}
                  checked={theme.card_palette === palette.id}
                  onChange={() => onChange(t => ({...t, card_palette: palette.id}))}
                />
                <span className="card-palette-swatch" style={cardPaletteStyle(palette.id)} aria-hidden="true"><span /><span /></span>
                <span><strong>{palette.name}</strong><small>{palette.description}</small></span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>Tipografía</legend>
            {themeFonts.map(font => (
              <label className="card-palette-option" key={font.id}>
                <input
                  type="radio"
                  name="theme-font"
                  value={font.id}
                  checked={theme.font_preset === font.id}
                  onChange={() => onChange(t => ({...t, font_preset: font.id}))}
                />
                <span>
                  <strong className="theme-font-sample" style={{fontFamily: font.displayFamily}}>{font.name} · Aa Bb</strong>
                  <small>{font.description}</small>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>Bordes</legend>
            {themeRadii.map(value => (
              <label key={value} className="card-palette-option">
                <input
                  type="radio"
                  name="theme-radius"
                  checked={(theme.radius ?? 'soft') === value}
                  onChange={() => onChange(t => ({...t, radius: value}))}
                />
                <span>{({soft: 'Suaves', editorial: 'Editorial', pill: 'Cápsula'})[value]}</span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>Acabado del fondo</legend>
            {themeBackdrops.map(value => (
              <label key={value} className="card-palette-option">
                <input
                  type="radio"
                  name="theme-backdrop"
                  checked={(theme.backdrop ?? 'solid') === value}
                  onChange={() => onChange(t => ({...t, backdrop: value}))}
                />
                <span>{value === 'solid' ? 'Liso' : 'Luz ambiental'}</span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options theme-tones-grid">
            <legend>Tono de texto</legend>
            {themeTextTones.map(tone => (
              <label className="card-palette-option" key={tone.id}>
                <input
                  type="radio"
                  name="theme-text-tone"
                  value={tone.id}
                  checked={theme.text_tone === tone.id}
                  onChange={() => onChange(t => ({...t, text_tone: tone.id}))}
                />
                <span>
                  <strong className={`theme-tone-sample theme-tone-${tone.id}`}>{tone.name}</strong>
                  <small>{tone.description}</small>
                </span>
              </label>
            ))}
          </fieldset>
          </>}
        </div>
      </div>
    </div>
  )
}

export function CardPaletteEditor({
  business,
  item,
  currencyPerPoint,
  pointsEnabled,
  onClose,
  onSaved,
  onSavedTheme,
  layoutOnly = false,
}: {
  business: Business
  item?: MenuItem
  currencyPerPoint: number
  pointsEnabled: boolean
  onClose: () => void
  onSaved: (palette: CardPalette) => void
  layoutOnly?: boolean
  onSavedTheme?: (theme: BusinessThemeValues) => void
}) {
  const auth = useAuth(), authority = useAuthority(), dialog = useRef<HTMLDialogElement>(null)
  const [theme, setTheme] = useState<BusinessThemeValues>(() => normalizeBusinessTheme(business.presentation))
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
      let confirmed = theme
      if (layoutOnly) {
        const layout = theme.product_layout ?? 'vertical'
        const {data, error} = await auth.store.getClient().rpc('set_product_layout', {p_business: business.id, p_layout: layout})
        if (error || data !== layout) throw new Error('No se pudo guardar la disposición.')
      } else {
        confirmed = await saveBusinessTheme(auth.store, authority.store, business.id, theme)
      }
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
        <ThemeAppearanceEditor
          businessId={business.id}
          businessName={business.name}
          theme={theme}
          onChange={setTheme}
          item={item}
          currencyPerPoint={currencyPerPoint}
          pointsEnabled={pointsEnabled}
          disabled={busy}
          layoutOnly={layoutOnly}
          titleId="card-palette-title"
          helpId="card-palette-help"
          title={`Apariencia de ${business.name}`}
        />

        {error && <p className="card-palette-error" role="alert">{error}</p>}
        <div className="card-palette-actions">
          <button type="button" className="button-secondary" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="submit" className="button-primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar apariencia'}</button>
        </div>
      </form>
    </dialog>
  )
}
