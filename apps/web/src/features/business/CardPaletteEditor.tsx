import {useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react'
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

function GranularOptions({ embedded, children, summary }: { embedded: boolean; children: ReactNode; summary: string }) {
  return embedded ? <details className="theme-granular"><summary>{summary}</summary>{children}</details> : <>{children}</>
}

export function ThemeAppearanceEditor({
  businessId,
  businessName,
  theme,
  onChange,
  item,
  currencyPerPoint,
  pointsEnabled,
  disabled = false,
  embedded = false,
  titleId,
  helpId,
  title,
  translate: t = text => text,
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
  embedded?: boolean
  titleId?: string
  helpId?: string
  title?: string
  helpText?: string
  translate?: (text: string) => string
}) {
  const [previewExpanded, setPreviewExpanded] = useState(true)

  return (
    <div className="theme-editor-surface">
      {!embedded && <div className="theme-editor-header">
        <div>
          {title ? <h2 id={titleId}>{title}</h2> : <h3 className="theme-controls-heading">{t("Estilos y vista previa")}</h3>}
          <p id={helpId}>{helpText}</p>
        </div>
        <button
          type="button"
          className="theme-preview-toggle"
          aria-expanded={previewExpanded}
          aria-controls="theme-live-preview"
          onClick={() => setPreviewExpanded(v => !v)}
        >
          {previewExpanded ? t("Ocultar vista previa") : t("Ver vista previa")}
        </button>
      </div>}

      <div className={`theme-editor-layout${previewExpanded && !embedded ? '' : ' theme-preview-hidden'}`}>
        {previewExpanded && !embedded && (
          <aside id="theme-live-preview" className="theme-preview-pane" aria-label={t("Vista previa en vivo")}>
            <div
              className="business-theme card-palette-preview theme-live-preview"
              data-template={theme.template}
              data-accent={theme.accent}
              data-font={theme.font_preset}
              data-text-tone={theme.text_tone}
              data-radius={theme.radius ?? 'soft'}
              data-backdrop={theme.backdrop ?? 'solid'}
              style={cardPaletteStyle(theme.card_palette) as CSSProperties}
            >
              <p className="theme-preview-eyebrow">{t("Vista previa · sin guardar")}</p>
              <h3 className="theme-preview-heading">{businessName}</h3>
              <MenuItemCard
                item={{...(item ?? {
                  businessId, displayOrder: 0, id: 'palette-preview', categoryId: 'preview',
                  name: t("Producto de tu carta"), description: t("Así se ven fondo, tarjeta, tipografía y botones."),
                  price: 8500, isAvailable: true, isFeatured: false, imagePresentation: 'cutout',
                }), isFeatured: false, description: undefined}}
                currencyPerPoint={currencyPerPoint}
                pointsEnabled={pointsEnabled}
              />
              <div className="theme-preview-buttons">
                <span className="button-primary">{t("Botón de ejemplo")}</span>
              </div>
            </div>
          </aside>
        )}

        <div className="theme-controls-pane">
          <h3 className="theme-controls-heading">{t("Estilos recomendados (1 clic)")}</h3>
          <div className="theme-preset-strip" role="group" aria-label={t("Estilos recomendados (1 clic)")}>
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
                  onClick={() => onChange(() => preset.values)}
                >
                  <span className="theme-preset-top">
                    <strong>{t(preset.name)}</strong>
                    <span className="theme-preset-swatch" aria-hidden="true" />
                  </span>
                  <small>{t(preset.subtitle)}</small>
                </button>
              )
            })}
          </div>

          <GranularOptions embedded={embedded} summary={t("Personalizar detalles")}>
          <fieldset disabled={disabled} className="card-palette-options">
            <legend>{t("Fondo de la app")}</legend>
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
                <span><strong>{t(tpl.name)}</strong><small>{t(tpl.description)}</small></span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>{t("Botones, hover e íconos")}</legend>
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
                  <span><strong>{t(acc.name)}</strong></span>
                  <span
                    className="theme-accent-chip"
                    style={{background: hex, color: isLightTemplate(theme.template) ? '#ffffff' : '#0b0f14'}}
                    aria-hidden="true"
                  >
                    {t("Ver")}
                  </span>
                </label>
              )
            })}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>{t("Tarjetas de productos")}</legend>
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
                <span><strong>{t(palette.name)}</strong><small>{t(palette.description)}</small></span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>{t("Tipografía")}</legend>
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
                  <strong className="theme-font-sample" style={{fontFamily: font.displayFamily}}>{t(font.name)} · Aa Bb</strong>
                  <small>{t(font.description)}</small>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>{t("Bordes")}</legend>
            {themeRadii.map(value => (
              <label key={value} className="card-palette-option">
                <input
                  type="radio"
                  name="theme-radius"
                  checked={(theme.radius ?? 'soft') === value}
                  onChange={() => onChange(t => ({...t, radius: value}))}
                />
                <span>{({soft: t("Suaves"), editorial: t("Editorial"), pill: t("Cápsula")})[value]}</span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options">
            <legend>{t("Acabado del fondo")}</legend>
            {themeBackdrops.map(value => (
              <label key={value} className="card-palette-option">
                <input
                  type="radio"
                  name="theme-backdrop"
                  checked={(theme.backdrop ?? 'solid') === value}
                  onChange={() => onChange(t => ({...t, backdrop: value}))}
                />
                <span>{value === 'solid' ? t("Liso") : t("Luz ambiental")}</span>
              </label>
            ))}
          </fieldset>

          <fieldset disabled={disabled} className="card-palette-options theme-tones-grid">
            <legend>{t("Tono de texto")}</legend>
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
                  <strong className={`theme-tone-sample theme-tone-${tone.id}`}>{t(tone.name)}</strong>
                  <small>{t(tone.description)}</small>
                </span>
              </label>
            ))}
          </fieldset>
          </GranularOptions>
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
        <ThemeAppearanceEditor
          businessId={business.id}
          businessName={business.name}
          theme={theme}
          onChange={setTheme}
          item={item}
          currencyPerPoint={currencyPerPoint}
          pointsEnabled={pointsEnabled}
          disabled={busy}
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
