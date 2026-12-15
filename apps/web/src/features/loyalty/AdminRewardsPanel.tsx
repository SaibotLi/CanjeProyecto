import {useEffect, useRef, useState, type FormEvent} from 'react'
import {Icon} from '../../components/Icon'
import {PointsBadge} from '../../components/PointsBadge'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {decimal, formatPoints} from './loyaltyData'
import {
  listAdminRewards,
  rewardTypeLabels,
  rewardTypes,
  saveRewardOffer,
  type AdminRewardOffer,
  type RewardOfferDraft,
  type RewardType,
} from './rewardData'
import './admin-rewards.css'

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
  const [offers, setOffers] = useState<AdminRewardOffer[]>([])
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [draft, setDraft] = useState<RewardOfferDraft | null>(null)
  const [offerBusy, setOfferBusy] = useState(false)
  const [offerMsg, setOfferMsg] = useState('')
  const [offerErr, setOfferErr] = useState(false)
  const inFlight = useRef(false)
  const titleInput = useRef<HTMLInputElement>(null)
  const draftKey = draft ? draft.id ?? 'new' : null

  useEffect(() => {
    if (draftKey) titleInput.current?.focus()
  }, [draftKey])

  useEffect(() => {
    if (!business.loyaltyEnabled) return
    let active = true
    void listAdminRewards(auth.store, business.id)
      .then(list => {
        if (!active) return
        setOffers(list)
        setLoadStatus('ready')
      })
      .catch(() => { if (active) setLoadStatus('error') })
    return () => { active = false }
  }, [auth.store, business.id, business.loyaltyEnabled, loadAttempt])

  if (!business.loyaltyEnabled) return null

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
    <section className="admin-editor admin-rewards-section" aria-labelledby="admin-rewards-title">
      <div className="admin-rewards-heading">
        <h2 id="admin-rewards-title"><Icon name="gift" /> Catálogo de premios</h2>
        {!draft && (
          <button
            type="button"
            className="button-primary"
            disabled={loadStatus !== 'ready' || offerBusy || !business.isActive}
            onClick={() => setDraft(emptyDraft(Math.min(10000, (offers.at(-1)?.display_order ?? 0) + 10)))}
          >
            Agregar premio
          </button>
        )}
      </div>

      {loadStatus === 'loading' && <p role="status" className="muted">Cargando catálogo…</p>}
      {loadStatus === 'error' && <div className="admin-rewards-load-error">
        <p role="alert">No pudimos cargar el catálogo de premios.</p>
        <button className="button-secondary" type="button" onClick={() => {
          setLoadStatus('loading')
          setLoadAttempt(attempt => attempt + 1)
        }}>Reintentar</button>
      </div>}
      {loadStatus === 'ready' && offers.length === 0 && !draft && <p className="muted">Todavía no hay premios en el catálogo.</p>}

      {draft && (
        <form className="admin-form admin-reward-form" onSubmit={e => void submitOffer(e)}>
          <fieldset disabled={offerBusy || !business.isActive}>
            <legend>{draft.id ? 'Editar premio' : 'Nuevo premio'}</legend>
            <label htmlFor="reward-title">Título del premio</label>
            <input
              id="reward-title"
              ref={titleInput}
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
            <li key={o.id} className="admin-reward-card">
              <article aria-labelledby={`reward-heading-${o.id}`}>
                <div className="admin-reward-meta">
                  <span className="admin-reward-type">{rewardTypeLabels[o.reward_type]}</span>
                  <span className="admin-reward-status" data-active={o.is_active}>
                    {o.is_active ? 'Activo' : 'Pausado'}
                  </span>
                </div>
                <h3 id={`reward-heading-${o.id}`}>{o.title}</h3>
                {o.description && <p className="muted">{o.description}</p>}
                <PointsBadge>{formatPoints(o.points_cost)} PTS</PointsBadge>
                <div className="admin-reward-actions">
                  <button
                    type="button"
                    className="button-secondary"
                    disabled={offerBusy || !business.isActive}
                    aria-label={`Editar ${o.title}`}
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
                    aria-label={`${o.is_active ? 'Pausar' : 'Activar'} ${o.title}`}
                    onClick={() => void toggleOffer(o)}
                  >
                    {o.is_active ? 'Pausar' : 'Activar'}
                  </button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
