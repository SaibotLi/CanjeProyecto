import {useBusinessOptional} from '../business/businessContext'
import {useMemo, useState} from 'react'
import {usePublicMenu} from '../menu/usePublicMenu'
import {formatMenuPrice} from '../menu/presentation'
import {applyAmountDelta, pickQuickMenuItems, quickAmounts} from './quickBarModel'

type Props = {
  businessSlug: string
  amount: string
  disabled: boolean
  onAmountChange: (next: string) => void
}

export function QuickBarCalculator({businessSlug, amount, disabled, onAmountChange}: Props) {
  const currency=useBusinessOptional()?.business.currency
  const {state} = usePublicMenu(businessSlug)
  const [mode, setMode] = useState<'add' | 'sub'>('add')
  const [showAllItems, setShowAllItems] = useState(false)
  const [counts, setCounts] = useState<Record<string, number>>({})

  const allAvailable = useMemo(() => {
    const items = state.status === 'success' ? state.data.items : []
    return pickQuickMenuItems(items, 40)
  }, [state])

  const visibleItems = showAllItems ? allAvailable : allAvailable.slice(0, 6)
  const visibleCounts = amount ? counts : {}
  const sign = mode === 'add' ? 1 : -1

  function tapProduct(id: string, price: number) {
    if (disabled) return
    onAmountChange(applyAmountDelta(amount, sign * price))
    setCounts(prev => {
      const base = amount ? prev : {}
      const nextCount = Math.max(0, (base[id] ?? 0) + sign)
      if (nextCount === 0) {
        const rest = {...base}
        delete rest[id]
        return rest
      }
      return {...base, [id]: nextCount}
    })
  }

  function tapAmount(value: number) {
    if (disabled) return
    onAmountChange(applyAmountDelta(amount, sign * value))
  }

  function clearAll() {
    if (disabled) return
    setCounts({})
    onAmountChange('')
  }

  return (
    <div className="quick-bar-calc" aria-label="Calculadora rápida de consumo">
      <div className="quick-bar-input-group">
        <label htmlFor="paid-amount">Total pagado · ARS</label>
        <input
          id="paid-amount"
          name="paid-amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="12500"
          maxLength={15}
          value={amount}
          disabled={disabled}
          onChange={e => {
            setCounts({})
            onAmountChange(e.target.value)
          }}
        />
        <p className="muted">Escribí el importe exacto o tocá los productos y montos rápidos.</p>
      </div>
      {visibleItems.length > 0 && (
        <div className="quick-bar-section">
          <div className="quick-bar-header">
            <span className="quick-bar-label">Productos de la carta</span>
            {allAvailable.length > 6 && (
              <button
                type="button"
                className="quick-bar-toggle"
                disabled={disabled}
                onClick={() => setShowAllItems(v => !v)}
              >
                {showAllItems ? 'Ver menos' : `Ver todos (${allAvailable.length})`}
              </button>
            )}
          </div>
          <div className="quick-bar-products">
            {visibleItems.map(item => {
              const qty = visibleCounts[item.id] ?? 0
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`quick-chip ${qty > 0 ? 'quick-chip-active' : ''}`}
                  disabled={disabled}
                  onClick={() => tapProduct(item.id, item.price)}
                >
                  <span className="quick-chip-name">
                    {mode === 'sub' ? '− ' : '+ '}
                    {item.name}
                  </span>
                  <span className="quick-chip-meta">
                    <span>{formatMenuPrice(item.price,currency)}</span>
                    {qty > 0 && <strong className="quick-chip-count">×{qty}</strong>}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="quick-bar-section">
        <div className="quick-bar-header">
          <span className="quick-bar-label">Montos rápidos</span>
          <div className="quick-bar-controls">
            <div className="quick-mode-switch" role="group" aria-label="Modo sumar o restar">
              <button
                type="button"
                className={mode === 'add' ? 'is-selected' : ''}
                aria-pressed={mode === 'add'}
                disabled={disabled}
                onClick={() => setMode('add')}
              >
                + Sumar
              </button>
              <button
                type="button"
                className={mode === 'sub' ? 'is-selected' : ''}
                aria-pressed={mode === 'sub'}
                disabled={disabled}
                onClick={() => setMode('sub')}
              >
                − Restar
              </button>
            </div>
            {amount && (
              <button type="button" className="quick-bar-clear" disabled={disabled} onClick={clearAll}>
                Limpiar
              </button>
            )}
          </div>
        </div>

        <div className="quick-bar-amounts">
          {quickAmounts.map(val => (
            <button
              key={val}
              type="button"
              className={`quick-amount-btn ${mode === 'sub' ? 'is-sub' : ''}`}
              disabled={disabled}
              onClick={() => tapAmount(val)}
            >
              {mode === 'sub' ? '−' : '+'} ${val.toLocaleString('es-AR')}
            </button>
          ))}
        </div>
      </div>

    </div>
  )
}
