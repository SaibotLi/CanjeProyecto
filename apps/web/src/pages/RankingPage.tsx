import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthRequired } from '../features/auth/AuthRequired'
import { useAuth } from '../features/auth/authContext'
import { AuthStatus } from '../features/auth/components/AuthStatus'
import { PageHeading } from '../components/PageHeading'
import { PointsBadge } from '../components/PointsBadge'
import { useBusiness } from '../features/business/businessContext'
import { businessPath } from '../features/business/businessRoutes'
import { formatPoints } from '../features/loyalty/loyaltyData'
import { closeRankingPeriod, readBusinessRanking } from '../features/ranking/rankingData'
import {
  prizeForRank,
  preferredRankingPeriod,
  rankingPeriodEnabled,
  rankMedal,
  type BusinessRankingPayload,
  type RankingPeriodKind,
} from '../features/ranking/rankingModel'
import '../features/ranking/ranking.css'

export function RankingPage() {
  const auth = useAuth()
  const { business } = useBusiness()
  if (!business.loyaltyEnabled) {
    return (
      <section className="auth-panel">
        <h1>Ranking no disponible</h1>
        <p>Este comercio solo utiliza carta digital sin programa de puntos.</p>
        <Link className="button-primary" to={businessPath(business.slug)}>Volver a la carta</Link>
      </section>
    )
  }
  return (
    <AuthRequired>
      {auth.session ? <RankingBoard key={`${auth.session.user.id}:${business.id}`} /> : null}
    </AuthRequired>
  )
}

function RankingBoard() {
  const auth = useAuth()
  const client = auth.store.getClient()
  const { business } = useBusiness()
  const [period, setPeriod] = useState<RankingPeriodKind>('monthly')
  const [reloadTick, setReloadTick] = useState(0)
  const [result, setResult] = useState<{ key: string; data?: BusinessRankingPayload; error?: string } | null>(null)
  const requestKey = `${period}:${auth.revision}:${reloadTick}`
  const data = result?.key === requestKey ? result.data : undefined
  const error = result?.key === requestKey ? result.error : undefined
  const loading = result?.key !== requestKey
  const [awardBusy, setAwardBusy] = useState(false)
  const [awardMessage, setAwardMessage] = useState('')
  const [awardError, setAwardError] = useState(false)
  const [confirmationKey, setConfirmationKey] = useState('')
  const awardLock = useRef(false)

  useEffect(() => {
    let active = true
    void readBusinessRanking(client, business.id, period)
      .then(next => {
        if (!active) return
        const preferred = preferredRankingPeriod(next.settings, period)
        if ((next.enabled || next.is_admin) && preferred !== period) {
          setPeriod(preferred)
          return
        }
        setResult({ key: requestKey, data: next })
      })
      .catch(cause => {
        if (!active) return
        setResult({ key: requestKey, error: cause instanceof Error ? cause.message : 'No pudimos cargar el ranking.' })
      })
    return () => { active = false }
  }, [client, business.id, period, requestKey])

  const switchPeriod = (next: RankingPeriodKind) => {
    if (next === period || awardLock.current) return
    setAwardMessage('')
    setConfirmationKey('')
    setPeriod(next)
  }

  const retryLoad = () => {
    setConfirmationKey('')
    setReloadTick(t => t + 1)
  }

  async function handleAwardPrevious() {
    const previousKey = data?.previous?.period_key
    if (awardLock.current || !data?.is_admin || !data.enabled || data.previous_closed !== false || !previousKey || !rankingPeriodEnabled(data.settings, period)) return
    if (confirmationKey !== `${requestKey}:${previousKey}`) {
      setConfirmationKey(`${requestKey}:${previousKey}`)
      return
    }
    awardLock.current = true
    setAwardBusy(true)
    setAwardMessage('')
    setAwardError(false)
    try {
      const updated = await closeRankingPeriod(client, business.id, period, previousKey)
      setResult(previous => previous?.key === requestKey ? { key: requestKey, data: updated } : previous)
      const count = updated.newly_awarded ?? 0
      setAwardMessage(
        count > 0
          ? `Se acreditaron premios a ${count} ${count === 1 ? 'ganador' : 'ganadores'} del cierre.`
          : 'El período está cerrado. No se acreditaron premios adicionales.',
      )
    } catch (cause) {
      setAwardError(true)
      setAwardMessage(cause instanceof Error ? cause.message : 'No pudimos confirmar el cierre.')
      // A lost response may have committed. Read the real closure before retrying.
      setReloadTick(t => t + 1)
    } finally {
      awardLock.current = false
      setConfirmationKey('')
      setAwardBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="ranking-workspace">
        <PageHeading eyebrow={business.name} title="Ranking de puntos" description="Cargando tabla de posiciones…" />
        <AuthStatus message="Consultando posiciones del período…" />
      </div>
    )
  }

  if (error) {
    return (
      <section className="auth-panel">
        <AuthStatus error message={error} />
        <button type="button" className="button-secondary" onClick={retryLoad}>Reintentar</button>
      </section>
    )
  }

  if (!data || (!data.enabled && !data.is_admin)) {
    return (
      <section className="auth-panel">
        <h1>Ranking desactivado</h1>
        <p className="muted">Este comercio optó por no mostrar un ranking público de puntos.</p>
        <Link className="button-primary" to={businessPath(business.slug, 'points')}>Volver a mis puntos</Link>
      </section>
    )
  }

  const snap = data.current
  const settings = data.settings
  const note = period === 'weekly' ? settings.weekly_prize_note : settings.monthly_prize_note
  const top1 = prizeForRank(settings, period, 1)
  const top2 = prizeForRank(settings, period, 2)
  const top3 = prizeForRank(settings, period, 3)
  const confirmationPending = confirmationKey === `${requestKey}:${data.previous?.period_key}`

  if (!rankingPeriodEnabled(settings, period)) {
    return <section className="auth-panel">
      <h1>Ranking sin períodos activos</h1>
      <p className="muted">El comercio todavía no habilitó un ranking semanal o mensual.</p>
      <Link className="button-primary" to={businessPath(business.slug, data.is_admin ? 'admin/settings' : 'points')}>{data.is_admin ? 'Configurar ranking' : 'Volver a mis puntos'}</Link>
    </section>
  }

  return (
    <div className="ranking-workspace">
      <PageHeading
        eyebrow={business.name}
        title="Ranking de puntos"
        description="Solo cuentan los puntos ganados por consumos reales confirmados. Tu nombre se protege con nickname o iniciales."
      />

      {!data.enabled && data.is_admin && (
        <AuthStatus message="El ranking está desactivado para clientes. Solo vos lo ves como Admin; podés activarlo en Mi comercio." />
      )}

      <div className="ranking-tabs" role="tablist" aria-label="Período del ranking">
        {settings.monthly_enabled && (
          <button
            type="button"
            role="tab"
            disabled={awardBusy}
            aria-selected={period === 'monthly'}
            className={`ranking-tab${period === 'monthly' ? ' is-active' : ''}`}
            onClick={() => switchPeriod('monthly')}
          >
            Ranking mensual
          </button>
        )}
        {settings.weekly_enabled && (
          <button
            type="button"
            role="tab"
            disabled={awardBusy}
            aria-selected={period === 'weekly'}
            className={`ranking-tab${period === 'weekly' ? ' is-active' : ''}`}
            onClick={() => switchPeriod('weekly')}
          >
            Ranking semanal
          </button>
        )}
      </div>

      <section className="ranking-prize-banner" aria-label="Premios del período">
        <h2>{snap?.period_label ?? (period === 'weekly' ? 'Ranking semanal' : 'Ranking mensual')}</h2>
        {note ? <p className="muted" style={{ margin: 0 }}>{note}</p> : null}
        <div className="ranking-prize-chips">
          <span className="ranking-prize-chip">🥇 Top 1: {top1 > 0 ? `${formatPoints(String(top1))} PTS` : 'Reconocimiento'}</span>
          <span className="ranking-prize-chip">🥈 Top 2: {top2 > 0 ? `${formatPoints(String(top2))} PTS` : 'Reconocimiento'}</span>
          <span className="ranking-prize-chip">🥉 Top 3: {top3 > 0 ? `${formatPoints(String(top3))} PTS` : 'Reconocimiento'}</span>
        </div>
      </section>

      {snap?.self_entry ? (
        <div className="ranking-self-card" role="status">
          <div>
            <div className="muted" style={{ fontSize: '.78rem' }}>Tu posición actual</div>
            <strong>{rankMedal(snap.self_entry.rank)} · {snap.self_entry.label}</strong>
          </div>
          <PointsBadge>{formatPoints(snap.self_entry.points)} PTS</PointsBadge>
        </div>
      ) : (
        <p className="muted">Todavía no registrás puntos por compras confirmadas en este período.</p>
      )}

      {snap && snap.entries.length > 0 ? (
        <ol className="ranking-list" aria-label="Top 10 del período">
          {snap.entries.map(entry => {
            const prize = prizeForRank(settings, period, entry.rank)
            return (
              <li
                key={`${entry.rank}:${entry.label}`}
                className={[
                  'ranking-row',
                  entry.rank === 1 ? 'ranking-row-top1' : '',
                  entry.is_self ? 'ranking-row-self' : '',
                ].filter(Boolean).join(' ')}
              >
                <span className="ranking-rank-badge" aria-label={`Puesto ${entry.rank}`}>
                  {rankMedal(entry.rank)}
                </span>
                <div className="ranking-player">
                  <span className="ranking-player-name">
                    <span>{entry.label}</span>
                    {entry.is_self && <span className="ranking-self-tag">Vos</span>}
                  </span>
                  <span className="ranking-player-meta">
                    {entry.visits} {entry.visits === 1 ? 'visita' : 'visitas'}
                    {prize > 0 ? ` · Premio Top ${entry.rank}: +${formatPoints(String(prize))} PTS` : ''}
                  </span>
                </div>
                <div className="ranking-score">
                  <PointsBadge>{formatPoints(entry.points)} PTS</PointsBadge>
                  <small>en compras</small>
                </div>
              </li>
            )
          })}
        </ol>
      ) : (
        <section className="admin-card">
          <p className="muted">Aún no hay consumos registrados en este período.</p>
        </section>
      )}

      <p className="context-note">
        ¿Querés cambiar tu apodo o mostrar solo iniciales? Configuralo en{' '}
        <Link className="text-link" to={businessPath(business.slug, 'profile')}>Mi perfil</Link>.
      </p>

      {data.is_admin && data.previous && (
        <section className="ranking-admin-closure">
          <h2>Administración · Cierre anterior ({data.previous.period_label})</h2>
          {data.previous_closed === true ? (
            <>
              <AuthStatus message="Cierre definitivo. Los premios acreditados se conservan en el historial, incluso si hay ajustes posteriores." />
              {data.previous_awards?.length ? <ul className="ranking-list" aria-label="Premios acreditados del cierre">
                {data.previous_awards.map(award => <li key={award.rank} className="ranking-row">
                  <span className="ranking-rank-badge">{rankMedal(award.rank)}</span>
                  <span>Premio acreditado · Puesto {award.rank}</span>
                  <PointsBadge>+{formatPoints(award.points_awarded)} PTS</PointsBadge>
                </li>)}
              </ul> : <p className="muted">No se emitieron puntos por este cierre.</p>}
            </>
          ) : data.previous.entries.length === 0 ? (
            <p className="muted">No hubo consumos en el período anterior cerrado.</p>
          ) : (
            <>
              <ol className="ranking-list">
                {data.previous.entries.slice(0, 3).map(entry => {
                  const awarded = data.previous_awards?.find(a => a.rank === entry.rank)
                  return (
                    <li key={`prev:${entry.rank}`} className="ranking-row">
                      <span className="ranking-rank-badge">{rankMedal(entry.rank)}</span>
                      <div className="ranking-player">
                        <span className="ranking-player-name">{entry.label}</span>
                        <span className="ranking-player-meta">
                          {awarded
                            ? `Premiado con +${formatPoints(awarded.points_awarded)} PTS`
                            : `Premio configurado: +${formatPoints(String(prizeForRank(settings, period, entry.rank)))} PTS`}
                        </span>
                      </div>
                      <PointsBadge>{formatPoints(entry.points)} PTS</PointsBadge>
                    </li>
                  )
                })}
              </ol>
              <div>
                <button
                  type="button"
                  className="button-primary"
                  disabled={awardBusy || !data.enabled || data.previous_closed !== false}
                  onClick={() => { void handleAwardPrevious() }}
                >
                  {awardBusy ? 'Confirmando…' : confirmationPending ? `Confirmar cierre ${data.previous.period_key}` : 'Revisar cierre y acreditar premios'}
                </button>
                {confirmationPending && <><p className="muted">El cierre usa las compras válidas al confirmar. Los premios no pueden volver a emitirse ni modificarse; tu propia posición no recibe puntos.</p><button type="button" className="button-secondary" disabled={awardBusy} onClick={() => setConfirmationKey('')}>Cancelar</button></>}
                {data.previous_closed === undefined && <p className="muted">La acreditación del cierre estará disponible después de actualizar el servidor.</p>}
              </div>
            </>
          )}
          {awardMessage && <AuthStatus error={awardError} message={awardMessage} />}
        </section>
      )}
    </div>
  )
}
