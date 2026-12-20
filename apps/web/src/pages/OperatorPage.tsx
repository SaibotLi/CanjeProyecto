import {DeliveryInbox} from '../features/delivery/DeliveryOrders'
import {PurchaseInbox} from '../features/loyalty/PurchaseRequests'
import {ManualAchievementPanel} from '../features/achievements/ManualAchievementPanel'
import {RewardValidation} from '../features/loyalty/RewardValidation'
import {QuickBarCalculator} from '../features/loyalty/QuickBarCalculator'
import {PurchaseClaimQr} from '../features/loyalty/PurchaseClaimQr'
import {createPurchaseClaimQr, type PurchaseToken} from '../features/loyalty/purchaseQr'
import '../features/loyalty/rewards.css'
import '../features/loyalty/loyalty.css'
import '../features/admin/admin.css'
import {useCallback, useEffect, useState, useSyncExternalStore} from 'react'
import {Link, useSearchParams} from 'react-router-dom'
import {RewardScanner} from '../features/loyalty/RewardScanner'
import {parseCustomerQr} from '../features/loyalty/customerQr'
import {useAuth} from '../features/auth/authContext'
import {useAuthority} from '../features/authority/authorityContext'
import {AuthStatus} from '../features/auth/components/AuthStatus'
import {PageHeading} from '../components/PageHeading'
import {PointsBadge} from '../components/PointsBadge'
import {createLoyaltyActions, estimate, formatPaid, formatPoints, readableCode, readRule, readOwnCode} from '../features/loyalty/loyaltyData'
import {createOperationStore, operationKey} from '../features/loyalty/operationStore'
import {createOperationRegistry} from '../features/loyalty/operationRegistry'
import {useLoyaltyRead} from '../features/loyalty/useLoyaltyRead'
import {useHistory} from '../features/loyalty/useHistory'
import {LoyaltyHistory} from '../features/loyalty/LoyaltyHistory'
import {readSupabaseEnvironment} from '../lib/env'
import {useBusiness} from '../features/business/businessContext'
import {Icon} from '../components/Icon'

const stores = createOperationRegistry()
const unavailableStorage = {
  getItem: () => { throw new Error('Storage unavailable') },
  setItem: () => { throw new Error('Storage unavailable') },
}

export function OperatorPage() {
  const auth = useAuth()
  const authority = useAuthority()
  const business = authority.data?.operatorTenant
  if (!auth.session) return null
  if (!business) {
    return (
      <section className="auth-panel">
        <h1>{authority.status === 'ready' ? 'Sin acceso operativo' : 'Comprobando acceso…'}</h1>
        <p>
          {authority.status === 'ready'
            ? 'Necesitás una membresía vigente de Admin o Staff en este comercio.'
            : 'Revisamos tus permisos antes de habilitar operaciones.'}
        </p>
        <button type="button" className="button-secondary" onClick={() => { void authority.store.reload() }}>
          Volver a comprobar
        </button>
        <Link className="text-link" to="/profile">Mi cuenta</Link>
      </section>
    )
  }
  return <OperatorWorkspace key={`${auth.session.user.id}:${business.id}`} userId={auth.session.user.id} businessId={business.id} />
}

function OperatorWorkspace({userId, businessId}: {userId: string; businessId: string}) {
  const auth = useAuth()
  const authority = useAuthority()
  const client = auth.store.getClient()
  const context = useBusiness()

  const key = operationKey(readSupabaseEnvironment().url, userId, businessId)
  const [store] = useState(() => stores.get(key, () => {
      let storage: Pick<Storage, 'getItem' | 'setItem'>
      try { storage = window.sessionStorage } catch { storage = unavailableStorage }
      return createOperationStore(storage, key, userId, businessId, createLoyaltyActions(auth.store, authority.store))
  }))
  useEffect(() => stores.retain(key,store),[key,store])

  const [params] = useSearchParams()
  const personalCode = params.get('cliente')
  const [qrError, setQrError] = useState('')
  const [creditMode, setCreditMode] = useState<'none' | 'direct'>(() => (personalCode ? 'direct' : 'none'))
  const [activePurchaseQr, setActivePurchaseQr] = useState<PurchaseToken | null>(null)
  const [qrGenerating, setQrGenerating] = useState(false)
  const [qrGenError, setQrGenError] = useState('')

  useEffect(() => {
    if (!personalCode) return
    try {
      const code = parseCustomerQr(personalCode, window.location.origin, context.business.slug)
      store.edit('code', code)
    } catch {
      /* Keep manual entry when a link is invalid. */
    }
  }, [store, personalCode, context.business.slug])

  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  const business = authority.data?.operatorBusinesses.find(b => b.id === businessId)
  const allowed = authority.status === 'ready' && !authority.checking && !!business && !context.checking && !context.refreshError
  const admin = allowed && business?.role === 'admin'
  const loadRule = useCallback(() => readRule(client, businessId), [client, businessId])
  const rule = useLoyaltyRead(loadRule, auth.revision)
  const history = useHistory(client, businessId, false, auth.revision, business?.role ?? 'unverified')
  const refreshHistory = history.refresh
  useEffect(() => { if (state.last) { void refreshHistory() } }, [state.last, refreshHistory])

  const busy = state.status === 'sending' || qrGenerating
  const locked = busy || !!state.pending
  const enabled = allowed && context.business.loyaltyEnabled && business?.isActive && !!rule.data?.enabled && !rule.error && !state.storageError

  let preview: string | null = null
  try { if (rule.data && state.draft.amount) preview = estimate(state.draft.amount, rule.data.divisor) } catch { /* incomplete input */ }

  const loadOwnCode = useCallback(() => readOwnCode(client, userId), [client, userId])
  const ownCode = useLoyaltyRead(loadOwnCode, auth.revision)
  const selfCredit = !!ownCode.data && !ownCode.error && state.pending?.kind === 'credit' && state.pending.code === ownCode.data
  const selected = history.entries.find(row => row.id === state.reversal?.originalId)
  const previewId = selected?.id
  const [reversalPreview, setReversalPreview] = useState<{id: string; balance?: string} | null>(null)
  useEffect(() => {
    if (!previewId || !allowed) return
    let active = true
    void client.rpc('preview_credit_reversal', {p_business: businessId, p_credit: previewId}).then(({data, error}) => {
      if (active) setReversalPreview({id: previewId, balance: error ? undefined : data?.balance_after})
    })
    return () => { active = false }
  }, [previewId, allowed, client, businessId])
  const reversalBalance = reversalPreview?.id === previewId ? reversalPreview?.balance : undefined
  const staffCanReverse = !!selected
    && reversalBalance !== undefined && !reversalBalance.startsWith('-')

  const showDirectMode = creditMode === 'direct' || !!state.customer || !!state.draft.code
  const onPurchaseClaimed = useCallback(() => {
    store.edit('amount', '')
    store.edit('reference', '')
    void refreshHistory()
  }, [store, refreshHistory])

  async function generatePurchaseQr() {
    if (!enabled || locked || preview === null) return
    setQrGenerating(true)
    setQrGenError('')
    try {
      const token = await createPurchaseClaimQr(
        auth.store,
        businessId,
        state.draft.amount,
        crypto.randomUUID(),
        state.draft.reference || null,
      )
      setActivePurchaseQr(token)
      setCreditMode('none')
    } catch (cause) {
      setQrGenError(cause instanceof Error ? cause.message : 'No pudimos generar el QR de compra.')
    } finally {
      setQrGenerating(false)
    }
  }

  return (
    <div className="loyalty-workspace operator-workspace">
      <PageHeading
        eyebrow={`OPERACIONES · ${business?.name ?? context.business.name}`}
        title="Operaciones del comercio"
        description={
          context.business.loyaltyEnabled
            ? 'Acreditá consumos, entregá premios y consultá los movimientos confirmados.'
            : 'Gestioná los pedidos con envío y consultá el historial del comercio.'
        }
      />
      <nav className="operator-section-nav" aria-label="Operaciones">
        {context.business.loyaltyEnabled && <a href="#operator-credit"><Icon name="points"/> Acreditar</a>}
        <a href="#purchase-inbox"><Icon name="menu"/> Pedidos</a>
        <a href="#reward-validation-title"><Icon name="gift"/> Entregar</a>
        <a href="#operational-history"><Icon name="history"/> Historial</a>
      </nav>
      {allowed && business?.isActive && <DeliveryInbox/>}
      <div id="operator-credit" className="operator-section-anchor"/>

      {!allowed && !authority.checking && !context.checking && (
        <div role="alert" className="loyalty-notice">
          No pudimos verificar permisos actuales. Conservamos el formulario; las operaciones están pausadas.{' '}
          <button type="button" className="button-secondary" onClick={() => { void authority.store.reload() }}>
            Revisar permisos
          </button>
        </div>
      )}
      {business && !business.isActive && (
        <AuthStatus error message="Negocio inactivo: no se registran operaciones nuevas. Podés recuperar un intento anterior." />
      )}
      {state.storageError && (
        <div role="alert" className="loyalty-notice">
          {state.message}
          <button type="button" className="button-secondary" onClick={store.retryStorage}>
            Comprobar almacenamiento
          </button>
        </div>
      )}
      {state.pending && (
        <section className="pending-operation" aria-label="Intento pendiente">
          <h2>{state.pending.kind === 'credit' ? 'Acreditación pendiente' : 'Reversa pendiente'}</h2>
          {state.pending.kind === 'credit' && (
            <p>Código {readableCode(state.pending.code)} · {formatPaid(state.pending.amount)}</p>
          )}
          <p>
            {selfCredit
              ? 'Este código es el de tu propia cuenta. La base de datos no permite autoacreditaciones; podés descartar este intento y elegir otro cliente.'
              : 'No inicies otro consumo para reemplazar éste. Recuperar consulta o completa la misma operación.'}
          </p>
          {selfCredit ? (
            <button
              className="button-secondary"
              type="button"
              disabled={busy || state.storageError}
              onClick={() => { if (ownCode.data) store.discardSelfCredit(ownCode.data) }}
            >
              Descartar autoacreditación y cambiar cliente
            </button>
          ) : (
            <button
              className="button-primary"
              type="button"
              disabled={busy || !allowed || state.storageError || (state.pending.kind === 'reversal' && !admin)}
              onClick={() => { void store.recover() }}
            >
              {busy ? 'Confirmando…' : 'Recuperar mismo intento'}
            </button>
          )}
          {admin && state.parked.length < 20 && (
            <button className="button-secondary" type="button" disabled={busy || state.storageError} onClick={store.leavePending}>
              Salir de esta operación y revisar después
            </button>
          )}
          {state.status === 'rejected' && (
            <button className="button-secondary" type="button" onClick={store.editRejected}>
              Corregir intento rechazado
            </button>
          )}
        </section>
      )}
      {state.parked.length > 0 && (
        <section className="admin-editor" aria-label="Operaciones por revisar">
          <h2>Operaciones por revisar</h2>
          <p className="muted">Salir del formulario no anula una operación en el servidor. Retomá el mismo intento para comprobar su resultado.</p>
          <ul>
            {state.parked.map(intent => (
              <li key={intent.requestId}>
                <p>{intent.kind === 'credit' ? `Acreditación · ${readableCode(intent.code)} · ${formatPaid(intent.amount)}` : 'Reversa pendiente'}</p>
                <button
                  className="button-secondary"
                  type="button"
                  disabled={busy || !!state.pending || state.storageError}
                  onClick={() => { store.resumePending(intent.requestId) }}
                >
                  Retomar mismo intento
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {state.message && !state.storageError && (
        <AuthStatus error={['uncertain', 'rejected'].includes(state.status)} message={state.message} />
      )}
      {state.last && (
        <section className="operation-receipt" role="status">
          <h2>{state.last.entry_type === 'credit' ? 'Consumo confirmado' : 'Reversa confirmada'}</h2>
          <p>{readableCode(state.last.customer_code)} · {formatPaid(state.last.paid_amount)}</p>
          <strong>
            <PointsBadge negative={state.last.entry_type !== 'credit'}>
              {state.last.entry_type === 'credit' ? '+' : ''}
              {formatPoints(state.last.points_delta)} PTS
            </PointsBadge>
          </strong>
          <p className="muted">Resultado confirmado por {context.business.name}.</p>
        </section>
      )}

      {context.business.loyaltyEnabled && activePurchaseQr ? (
        <PurchaseClaimQr
          key={activePurchaseQr.id}
          token={activePurchaseQr}
          onUpdate={setActivePurchaseQr}
          onClaimed={onPurchaseClaimed}
          onClose={() => {
            if (activePurchaseQr.status === 'claimed') {
              store.edit('amount', '')
              store.edit('reference', '')
            }
            setActivePurchaseQr(null)
          }}
        />
      ) : context.business.loyaltyEnabled && (
        <form
          className="auth-form credit-form"
          onSubmit={event => {
            event.preventDefault()
            void store.credit()
          }}
          aria-busy={busy}
        >
          <span className="eyebrow">PASO 1 · ARMÁ EL CONSUMO</span>
          <QuickBarCalculator
            businessSlug={context.business.slug}
            amount={state.draft.amount}
            disabled={locked}
            onAmountChange={val => {
              setQrGenError('')
              store.edit('amount', val)
            }}
          />

          {rule.error && (
            <div role="alert">
              No pudimos actualizar la regla.{' '}
              <button type="button" className="button-secondary" onClick={() => { void rule.refresh() }}>
                Reintentar regla
              </button>
            </div>
          )}
          {rule.data && !rule.data.enabled && <AuthStatus error message="El programa de puntos está deshabilitado." />}

          <div className="points-estimate" aria-live="polite">
            <span>Puntos a acreditar</span>
            <strong>
              <PointsBadge>{preview === null ? '—' : `+${formatPoints(preview)} PTS`}</PointsBadge>
            </strong>
            <small>
              {rule.data ? `Regla vigente: ${formatPaid(rule.data.divisor)} = 1 punto.` : 'El comercio confirma el resultado final.'}
            </small>
          </div>

          <details>
            <summary>Referencia comercial opcional</summary>
            <label htmlFor="commercial-reference">Referencia</label>
            <input
              id="commercial-reference"
              maxLength={120}
              value={state.draft.reference}
              disabled={locked}
              onChange={e => store.edit('reference', e.target.value)}
            />
          </details>

          <div className="credit-mode-divider">
            <span className="eyebrow">PASO 2 · ELEGÍ CÓMO ACREDITAR</span>
            <p className="muted">Dos formas igual de seguras para sumar los puntos al cliente:</p>
          </div>

          <div className="credit-mode-actions">
            <div className="credit-mode-card">
              <strong>Opción rápida · Atención ágil</strong>
              <p className="muted">Mostrás un QR de un solo uso (90 s) y el cliente lo escanea con su celu.</p>
              <button
                className="button-primary"
                type="button"
                disabled={locked || !enabled || preview === null}
                onClick={() => void generatePurchaseQr()}
              >
                {qrGenerating ? 'Generando QR…' : 'Mostrar QR al cliente'}
              </button>
              {qrGenError && <p role="alert">{qrGenError}</p>}
            </div>

            <div className="credit-mode-card">
              <strong>Opción clásica · Acreditar a un cliente</strong>
              <p className="muted">Escaneás el QR personal del cliente o pegás su código.</p>
              {!showDirectMode ? (
                <button
                  className="button-secondary"
                  type="button"
                  disabled={locked}
                  onClick={() => setCreditMode('direct')}
                >
                  Escanear o buscar cliente
                </button>
              ) : (
                <div className="direct-customer-panel">
                  <label htmlFor="customer-code">Código del cliente</label>
                  <div className="code-entry">
                    <input
                      id="customer-code"
                      name="customer-code"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      placeholder="ABCD-EFGH-JK"
                      maxLength={12}
                      value={state.draft.code}
                      disabled={locked}
                      onChange={e => store.edit('code', e.target.value)}
                    />
                    <button
                      className="button-secondary"
                      type="button"
                      disabled={locked || !allowed || state.status === 'resolving'}
                      onClick={() => { void store.lookup() }}
                    >
                      {state.status === 'resolving' ? 'Buscando…' : 'Buscar cliente'}
                    </button>
                  </div>
                  <RewardScanner
                    label="Escanear QR personal del cliente"
                    disabled={locked || !allowed || state.status === 'resolving'}
                    onRead={value => {
                      try {
                        const code = parseCustomerQr(value, window.location.origin, context.business.slug)
                        setQrError('')
                        store.edit('code', code)
                        void store.lookup()
                      } catch (cause) {
                        setQrError(cause instanceof Error ? cause.message : 'QR inválido.')
                      }
                    }}
                  />
                  {qrError && <p role="alert">{qrError}</p>}
                  {state.customer && (
                    <section className="resolved-customer" aria-label="Cliente identificado">
                      <strong>{state.customer.display_name || 'Cuenta sin nombre visible'}</strong>
                      <p>{readableCode(state.customer.customer_code)}</p>
                      <p className="muted">Confirmá con el cliente que éste es su código.</p>
                    </section>
                  )}
                  <button
                    className="button-primary"
                    type="submit"
                    disabled={locked || !enabled || !state.customer || preview === null}
                  >
                    {busy ? 'Confirmando…' : 'Confirmar acreditación'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </form>
      )}

      {context.business.loyaltyEnabled && state.customer && allowed && (
        <ManualAchievementPanel
          key={state.customer.customer_code}
          businessId={businessId}
          code={state.customer.customer_code}
          name={state.customer.display_name}
          disabled={!enabled || locked || state.customer.customer_code === ownCode.data}
        />
      )}

      {context.business.loyaltyEnabled && state.reversal && (
        <section className="reversal-confirmation" aria-label="Confirmar reversa">
          <h2>Revertir consumo completo</h2>
          {selected && (
            <p>
              {readableCode(selected.customer_code)} · {formatPaid(selected.paid_amount)} ·{' '}
              <PointsBadge>{formatPoints(selected.points_delta)} PTS</PointsBadge>
            </p>
          )}
          <p>Se conservará el crédito original y se registrará un movimiento compensatorio completo.</p>
          <p>{reversalBalance !== undefined ? `Saldo estimado después de revertir: ${formatPoints(reversalBalance)} PTS.` :
            reversalPreview?.id === previewId ? 'No pudimos verificar el saldo o el plazo de esta reversión.' : 'Consultando saldo…'}</p>
          {reversalBalance?.startsWith('-') && <p>{admin ? 'Esta reversión dejará saldo negativo.' : 'El saldo no alcanza. Consultá con administración.'}</p>}
          <label htmlFor="reversal-reason">Motivo obligatorio</label>
          <textarea
            id="reversal-reason"
            maxLength={240}
            value={state.reversal.reason}
            disabled={locked}
            onChange={e => store.reason(e.target.value)}
          />
          <div className="operator-links">
            <button type="button" className="button-secondary" disabled={locked} onClick={() => store.selectReversal(null)}>
              Cancelar reversa
            </button>
            <button
              type="button"
              className="button-primary"
              disabled={locked || !allowed || (!admin && !staffCanReverse) || !business?.isActive || !selected || !state.reversal.reason.trim()}
              onClick={() => { void store.reverse() }}
            >
              Confirmar reversa completa
            </button>
          </div>
        </section>
      )}

      <PurchaseInbox disabled={!allowed || locked} onApproved={()=>{void refreshHistory()}}/>
      <RewardValidation disabled={!allowed || locked} onUsed={() => { void refreshHistory() }} />

      <section id="operational-history">
        <div className="section-heading">
          <h2>Historial operativo</h2>
          <button type="button" className="button-secondary" disabled={history.busy} onClick={() => { void history.refresh() }}>
            Actualizar historial
          </button>
        </div>
        <p className="muted">
          {admin ? `Movimientos autorizados de ${context.business.name}.` : 'Tus acreditaciones y las reversas de esos consumos.'}
        </p>
        {allowed ? (
          <>
            {history.error && (
              <AuthStatus error message="No pudimos actualizar el historial. Reintentá; las operaciones pendientes se conservan." />
            )}
            {history.busy && !history.data && <AuthStatus message="Cargando historial…" />}
            {history.data && (
              <LoyaltyHistory
                entries={history.entries}
                operator
                admin={admin}
                disabled={locked || !business?.isActive || !context.business.loyaltyEnabled}
                reverse={store.selectReversal}
                more={history.more}
              />
            )}
          </>
        ) : (
          <AuthStatus message="Historial pausado hasta comprobar permisos actuales." />
        )}
      </section>
    </div>
  )
}

