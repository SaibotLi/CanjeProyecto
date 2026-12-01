import {useEffect, useRef, useState, type FormEvent} from 'react'
import {PointsBadge} from '../../components/PointsBadge'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {decimal, formatPaid, formatPoints, readRule} from './loyaltyData'
import {
  listAdminRewards,
  rewardTypeLabels,
  rewardTypes,
  saveRewardOffer,
  updateLoyaltyRule,
  type AdminRewardOffer,
  type RewardOfferDraft,
  type RewardType,
} from './rewardData'

const emptyDraft = (nextOrder: number): RewardOfferDraft => ({
  title: '',
  description: '',
  reward_type: 'free_item',
  points_cost: 300,
  discount_amount: null,
  display_order: nextOrder,
  is_active: true,
})

export function AdminRewardsPanel() {
  const auth = useAuth()
  const {business} = useBusiness()
  const [divisor, setDivisor] = useState('100')
  const [pointsEnabled, setPointsEnabled] = useState(true)
  const [ruleLoaded, setRuleLoaded] = useState(false)
  const [ruleBusy, setRuleBusy] = useState(false)
  const [ruleMsg, setRuleMsg] = useState('')
  const [ruleErr, setRuleErr] = useState(false)

  const [offers, setOffers] = useState<AdminRewardOffer[]>([])
  const [offersLoaded, setOffersLoaded] = useState(false)
  const [draft, setDraft] = useState<RewardOfferDraft | null>(null)
  const [offerBusy, setOfferBusy] = useState(false)
  const [offerMsg, setOfferMsg] = useState('')
  const [offerErr, setOfferErr] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    if (!business.loyaltyEnabled) return
    let active = true
    void Promise.all([
      readRule(auth.store.getClient(), business.id),
      listAdminRewards(auth.store, business.id),
    ])
      .then(([ruleRes, listRes]) => {
        if (!active) return
        setDivisor(ruleRes.divisor.replace(/\.00$/, ''))
        setPointsEnabled(ruleRes.enabled)
        setRuleLoaded(true)
        setOffers(listRes)
        setOffersLoaded(true)
      })
      .catch(cause => {
        if (active) {
          setOfferErr(true)
          setOfferMsg(cause instanceof Error ? cause.message : 'No pudimos cargar la configuración de puntos y premios.')
        }
      })
    return () => { active = false }
  }, [auth.store, business.id, business.loyaltyEnabled])

  if (!business.loyaltyEnabled) return null

  async function submitRule(e: FormEvent) {
    e.preventDefault()
    if (ruleBusy || !ruleLoaded) return
    setRuleBusy(true)
    setRuleMsg('')
    try {
      const normalized = decimal(divisor)
      const saved = await updateLoyaltyRule(auth.store, business.id, normalized, pointsEnabled)
      setDivisor(saved.currency_per_point.replace(/\.00$/, ''))
      setPointsEnabled(saved.points_enabled)
      setRuleErr(false)
      setRuleMsg(`Regla guardada: ${formatPaid(saved.currency_per_point)} = 1 punto.`)
    } catch (cause) {
      setRuleErr(true)
      setRuleMsg(cause instanceof Error ? cause.message : 'No pudimos guardar la regla.')
    } finally {
      setRuleBusy(false)
    }
  }

  async function submitOffer(e: FormEvent) {
    e.preventDefault()
    if (!draft || inFlight.current) return
    inFlight.current = true
    setOfferBusy(true)
    setOfferMsg('')
    try {
      const payload: RewardOfferDraft = {
        ...draft,
        discount_amount: draft.reward_type === 'discount' && draft.discount_amount ? decimal(draft.discount_amount) : null,
      }
      await saveRewardOffer(auth.store, business.id, payload)
      const refreshed = await listAdminRewards(auth.store, business.id)
      setOffers(refreshed)
      setDraft(null)
      setOfferErr(false)
      setOfferMsg('Premio guardado en el catálogo.')
    } catch (cause) {
      setOfferErr(true)
      setOfferMsg(cause instanceof Error ? cause.message : 'No pudimos guardar el premio.')
    } finally {
      inFlight.current = false
      setOfferBusy(false)
    }
  }

  async function toggleOffer(offer: AdminRewardOffer) {
    if (inFlight.current) return
    inFlight.current = true
    setOfferBusy(true)
    setOfferMsg('')
    try {
      await saveRewardOffer(auth.store, business.id, {
        id: offer.id,
        title: offer.title,
        description: offer.description,
        reward_type: offer.reward_type,
        points_cost: Number(offer.points_cost),
        discount_amount: offer.discount_amount,
        display_order: offer.display_order,
        is_active: !offer.is_active,
      })
      const refreshed = await listAdminRewards(auth.store, business.id)
      setOffers(refreshed)
      setOfferErr(false)
      setOfferMsg(offer.is_active ? 'Premio pausado.' : 'Premio activado.')
    } catch (cause) {
      setOfferErr(true)
      setOfferMsg(cause instanceof Error ? cause.message : 'No pudimos actualizar el premio.')
    } finally {
      inFlight.current = false
      setOfferBusy(false)
    }
  }

  return (
    <section className="admin-editor" aria-labelledby="loyalty-economy-title">
      <h2 id="loyalty-economy-title">Economía de puntos y catálogo de premios</h2>
      <p className="muted">
        Ajustá cuántos pesos equivalen a 1 punto para proteger tu margen ante inflación sin tener que rehacer los premios.
      </p>

      <form className="admin-form" onSubmit={e => void submitRule(e)}>
        <fieldset disabled={!ruleLoaded || ruleBusy || !business.isActive}>
          <legend>Regla de conversión (Anti-inflación)</legend>
          <label htmlFor="loyalty-divisor">Importe en {business.currency} por cada 1 punto</label>
          <input
            id="loyalty-divisor"
            inputMode="decimal"
            required
            value={divisor}
            onChange={e => setDivisor(e.target.value)}
          />
          <small className="muted">Ejemplo: 100 {business.currency} por punto equivale a 100 PTS por cada 10.000 {business.currency}.</small>
          <label className="admin-check">
            <input
              type="checkbox"
              checked={pointsEnabled}
              onChange={e => setPointsEnabled(e.target.checked)}
            />
            Programa de puntos activo
          </label>
        </fieldset>
        {ruleMsg && <p role={ruleErr ? 'alert' : 'status'}>{ruleMsg}</p>}
        <button type="submit" className="button-primary" disabled={!ruleLoaded || ruleBusy || !business.isActive}>
          {ruleBusy ? 'Guardando…' : 'Guardar regla de puntos'}
        </button>
      </form>

      <div className="admin-rewards-section">
        <div className="section-heading">
          <h3>Premios configurados ({offers.length})</h3>
          {!draft && (
            <button
              type="button"
              className="button-secondary"
              disabled={!offersLoaded || offerBusy || !business.isActive}
              onClick={() => setDraft(emptyDraft((offers.at(-1)?.display_order ?? 0) + 10))}
            >
              + Agregar premio
            </button>
          )}
        </div>

        {draft && (
          <form className="admin-form admin-reward-form" onSubmit={e => void submitOffer(e)}>
            <fieldset disabled={offerBusy || !business.isActive}>
              <legend>{draft.id ? 'Editar premio' : 'Nuevo premio'}</legend>
              <label htmlFor="reward-title">Título del premio</label>
              <input
                id="reward-title"
                required
                maxLength={120}
                placeholder="Ej.: 50% OFF en Fernet Branca"
                value={draft.title}
                onChange={e => setDraft(d => d ? {...d, title: e.target.value} : d)}
              />
              <label htmlFor="reward-desc">Descripción breve (opcional)</label>
              <input
                id="reward-desc"
                maxLength={300}
                placeholder="Ej.: Pagás la mitad en el comercio."
                value={draft.description}
                onChange={e => setDraft(d => d ? {...d, description: e.target.value} : d)}
              />
              <label htmlFor="reward-type">Tipo de beneficio</label>
              <select
                id="reward-type"
                value={draft.reward_type}
                onChange={e => setDraft(d => d ? {...d, reward_type: e.target.value as RewardType} : d)}
              >
                {rewardTypes.map(t => <option key={t} value={t}>{rewardTypeLabels[t]}</option>)}
              </select>
              <label htmlFor="reward-cost">Costo en puntos</label>
              <input
                id="reward-cost"
                type="number"
                min={1}
                max={1000000}
                required
                value={draft.points_cost}
                onChange={e => setDraft(d => d ? {...d, points_cost: Number(e.target.value)} : d)}
              />
              {draft.reward_type === 'discount' && (
                <>
                  <label htmlFor="reward-discount">Descuento máximo en {business.currency}</label>
                  <input
                    id="reward-discount"
                    inputMode="decimal"
                    required
                    placeholder="1000"
                    value={draft.discount_amount ?? ''}
                    onChange={e => setDraft(d => d ? {...d, discount_amount: e.target.value} : d)}
                  />
                </>
              )}
              <label htmlFor="reward-order">Orden de aparición</label>
              <input
                id="reward-order"
                type="number"
                min={0}
                max={10000}
                value={draft.display_order}
                onChange={e => setDraft(d => d ? {...d, display_order: Number(e.target.value)} : d)}
              />
              <label className="admin-check">
                <input
                  type="checkbox"
                  checked={draft.is_active}
                  onChange={e => setDraft(d => d ? {...d, is_active: e.target.checked} : d)}
                />
                Visible y canjeable para clientes
              </label>
            </fieldset>
            <div className="operator-links">
              <button type="button" className="button-secondary" disabled={offerBusy} onClick={() => setDraft(null)}>
                Cancelar
              </button>
              <button type="submit" className="button-primary" disabled={offerBusy || !business.isActive}>
                {offerBusy ? 'Guardando…' : 'Guardar premio'}
              </button>
            </div>
          </form>
        )}

        {offerMsg && <p role={offerErr ? 'alert' : 'status'}>{offerMsg}</p>}

        {offers.length > 0 && (
          <ul className="admin-reward-list">
            {offers.map(o => (
              <li key={o.id} className={!o.is_active ? 'is-paused' : ''}>
                <div>
                  <span className={`reward-type-pill reward-type-${o.reward_type}`}>{rewardTypeLabels[o.reward_type]}</span>
                  <strong>{o.title}</strong>
                  <p className="muted">
                    <PointsBadge>{formatPoints(o.points_cost)} PTS</PointsBadge> · {o.is_active ? 'Activo' : 'Pausado'}
                  </p>
                </div>
                <div className="admin-reward-actions">
                  <button
                    type="button"
                    className="button-secondary"
                    disabled={offerBusy || !business.isActive}
                    onClick={() => setDraft({
                      id: o.id,
                      title: o.title,
                      description: o.description,
                      reward_type: o.reward_type,
                      points_cost: Number(o.points_cost),
                      discount_amount: o.discount_amount,
                      display_order: o.display_order,
                      is_active: o.is_active,
                    })}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="button-secondary"
                    disabled={offerBusy || !business.isActive}
                    onClick={() => void toggleOffer(o)}
                  >
                    {o.is_active ? 'Pausar' : 'Activar'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
