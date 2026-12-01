import { useEffect, useRef, useState, type ReactNode } from 'react'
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
  pointsToPodium,
  preferredRankingPeriod,
  rankingPeriodEnabled,
  type RankingEntry,
  type BusinessRankingPayload,
  type RankingPeriodKind,
} from '../features/ranking/rankingModel'
import { ProfileFrameCard } from '../features/achievements/ProfileFrameCard'
import { achievements, isAchievementId } from '../features/achievements/achievementModel'
import { AvatarImage } from '../features/auth/UserAvatar'
import type { AppClient } from '../features/auth/authData'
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
  const avatarReferences = JSON.stringify((data?.current?.entries ?? []).slice(0, 3).flatMap(entry => entry.avatar_url ? [entry.avatar_url] : []))
  const avatars = useRankingAvatars(client, business.id, period, avatarReferences, requestKey)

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
          ? `Se acreditaron puntos a ${count} ${count === 1 ? 'ganador' : 'ganadores'} del cierre.`
          : period === 'monthly' ? 'Cierre mensual confirmado. Los marcos de los ganadores quedan registrados aunque no haya premios en puntos.' : 'El período está cerrado. No se acreditaron premios adicionales.',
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
        <PageHeading eyebrow={business.name} title="Ranking de puntos" description="Cargando tabla de posiciones." />
        <AuthStatus message="Consultando posiciones del período." />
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
  if (snap && snap.metric !== 'redeemed_points') return <section className="auth-panel"><h1>Ranking en actualización</h1><p>El ranking por canjes estará disponible cuando se actualice el servidor.</p></section>
  const podiumGap = snap ? pointsToPodium(snap) : null
  const settings = data.settings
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
        description="Competí con los puntos usados en premios confirmados. Tu saldo permanece privado."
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
        <div className="ranking-prize-chips">
          {[1, 2, 3].map(rank => <span key={rank} className={`ranking-prize-chip ranking-place-${rank}`}>
            <RankingMedal rank={rank} />
            <span>Top {rank}: {prizeForRank(settings, period, rank) > 0 ? `${formatPoints(String(prizeForRank(settings, period, rank)))} PTS` : 'Reconocimiento'}</span>
          </span>)}
        </div>
      </section>

      {period === 'monthly' && <p className="context-note">Los tres primeros del mes desbloquean un marco exclusivo y un título al confirmar el cierre oficial.</p>}
      <section className="ranking-self-card" aria-label="Tu marca actual">
        <div>
          <strong>{snap?.self_entry ? '#' + snap.self_entry.rank : 'Sin posición todavía'}</strong>
          <div>Tu marca: {formatPoints(snap?.self_entry?.points ?? '0')} PTS usados</div>
        </div>
        <p>{snap?.self_entry && snap.self_entry.rank <= 3 ? '¡Estás en el Top 3!' :
          podiumGap !== null ? 'Te faltan ' + formatPoints(podiumGap) + ' PTS para superar el tercer puesto.' :
          'Hay lugar en el podio: confirmá tu primer canje.'}</p>
      </section>
      {!!snap?.entries.length && <section className="ranking-podium-board" aria-labelledby="ranking-podium-title">
        <img className="ranking-crown" src="/ranking/crown.webp" width={184} height={146} alt="" aria-hidden="true" onError={e=>{e.currentTarget.hidden=true}} />
        <header className="ranking-podium-heading">
          <span className="eyebrow">LOS MEJORES DEL PERIODO</span>
          <h2 id="ranking-podium-title">Podio de campeones</h2>
        </header>
        <ol className="ranking-podium" aria-label="Podio">
          {snap.entries.slice(0, 3).map(entry => <PodiumEntry key={entry.rank} entry={entry}
            prize={prizeForRank(settings, period, entry.rank)} monthly={period === 'monthly'}
            avatar={<AvatarImage src={entry.avatar_url ? avatars.images[entry.avatar_url] || null : null} onError={() => { if (entry.avatar_url) avatars.remove(entry.avatar_url) }} />} />)}
        </ol>
      </section>}
      {snap && snap.entries.length > 3 ? (
        <ol className="ranking-list" start={4} aria-label="Puestos 4 a 10 del período">
          {snap.entries.slice(3).map(entry => {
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
                  <RankingMedal rank={entry.rank} />
                </span>
                <div className="ranking-player">
                  <span className="ranking-player-name">
                    <span>{entry.label}</span>
                  </span>
                  <span className="ranking-player-meta">
                    {entry.visits} {entry.visits === 1 ? 'canje' : 'canjes'}
                    {prize > 0 ? ` · Premio Top ${entry.rank}: +${formatPoints(String(prize))} PTS` : ''}
                  </span>
                </div>
                <div className="ranking-score">
                  <PointsBadge>{formatPoints(entry.points)} PTS usados</PointsBadge>
                  
                </div>
              </li>
            )
          })}
        </ol>
      ) : !snap?.entries.length ? (
        <section className="admin-card">
          <p className="muted">Aún no hay canjes confirmados en este período.</p>
        </section>
      ) : null}

      <p className="context-note">
        ¿Querés cambiar tu apodo o mostrar solo iniciales? Configuralo en{' '}
        <Link className="text-link" to={businessPath(business.slug, 'profile')}>Mi perfil</Link>.
      </p>

      {data.is_admin && data.previous && (
        <section className="ranking-admin-closure">
          <h2>Administración · Cierre pendiente ({data.previous.period_label})</h2>
          {!!data.pending_months?.length && <p className="muted">Meses pendientes (del más antiguo al más reciente): {data.pending_months.join(' · ')}</p>}
          {data.previous_closed === true ? (
            <>
              {!!data.pending_months?.length && <button className="button-secondary" type="button" onClick={retryLoad}>Revisar siguiente mes pendiente</button>}
              <AuthStatus message="Cierre definitivo. Los premios acreditados se conservan en el historial, incluso si hay ajustes posteriores." />
              {data.previous_awards?.length ? <ul className="ranking-list" aria-label="Premios acreditados del cierre">
                {data.previous_awards.map(award => <li key={award.rank} className="ranking-row">
                  <span className="ranking-rank-badge"><RankingMedal rank={award.rank} /></span>
                  <span>Premio acreditado · Puesto {award.rank}</span>
                  <PointsBadge>+{formatPoints(award.points_awarded)} PTS</PointsBadge>
                </li>)}
              </ul> : <p className="muted">No se emitieron puntos por este cierre.</p>}
            </>
          ) : data.previous.entries.length === 0 ? (
            <p className="muted">No hubo canjes en el período anterior cerrado.</p>
          ) : (
            <>
              <ol className="ranking-list">
                {data.previous.entries.slice(0, 3).map(entry => {
                  const awarded = data.previous_awards?.find(a => a.rank === entry.rank)
                  return (
                    <li key={`prev:${entry.rank}`} className="ranking-row">
                      <span className="ranking-rank-badge"><RankingMedal rank={entry.rank} /></span>
                      <div className="ranking-player">
                        <span className="ranking-player-name">{entry.label}</span>
                        <span className="ranking-player-meta">
                          {awarded
                            ? `Premiado con +${formatPoints(awarded.points_awarded)} PTS`
                            : `Premio configurado: +${formatPoints(String(prizeForRank(settings, period, entry.rank)))} PTS`}
                        </span>
                      </div>
                      <PointsBadge>{formatPoints(entry.points)} PTS usados</PointsBadge>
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
                  {awardBusy ? 'Confirmando.' : confirmationPending ? `Confirmar cierre ${data.previous.period_key}` : 'Revisar cierre y acreditar premios'}
                </button>
                {confirmationPending && <><p className="muted">El cierre usa los canjes confirmados al confirmar. Los premios no pueden volver a emitirse ni modificarse; tu propia posición no recibe puntos.</p><button type="button" className="button-secondary" disabled={awardBusy} onClick={() => setConfirmationKey('')}>Cancelar</button></>}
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

function useRankingAvatars(client: AppClient, businessId: string, period: RankingPeriodKind, references: string, requestKey: string) {
  const key = JSON.stringify([businessId, period, references, requestKey])
  const [result, setResult] = useState<{key: string; images: Record<string, string>} | null>(null)
  useEffect(() => {
    const refs = JSON.parse(references) as string[]
    if (!refs.length) return
    let active = true
    const urls: string[] = []
    void Promise.resolve().then(async () => {
      if (!active) return
      const {data, error} = await client.functions.invoke<{images: Record<string, string>}>('ranking-avatar', {body: {business_id: businessId, period_kind: period, avatar_refs: refs}})
      if (!active || error || !data?.images) return
      const images: Record<string, string> = {}
      for (const ref of refs) {
        const encoded = data.images[ref]
        if (typeof encoded !== 'string' || encoded.length > 2800000) continue
        try {
          const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0))
          const url = URL.createObjectURL(new Blob([bytes], {type: 'image/webp'}))
          urls.push(url)
          images[ref] = url
        } catch { /* Fall back to the default avatar. */ }
      }
      setResult({key, images})
    }).catch(() => {})
    return () => { active = false; urls.forEach(url => URL.revokeObjectURL(url)) }
  }, [client, businessId, period, references, key])
  return {
    images: result?.key === key ? result.images : {},
    remove: (ref: string) => setResult(current => current?.key === key ? {...current, images: {...current.images, [ref]: ''}} : current),
  }
}
function RankingMedal({rank}: {rank: number}) {
  const [failed,setFailed]=useState<number|null>(null)
  return rank <= 3 && rank >= 1 && failed!==rank
    ? <img className={`ranking-medal ranking-medal-${rank}`} src={`/ranking/medal-${rank}.webp`} width={108} height={rank === 2 ? 132 : 130} alt={`Puesto ${rank}`} onError={()=>setFailed(rank)} />
    : <span>#{rank}</span>
}

export function PodiumEntry({entry, prize, avatar, monthly = false}: {entry: RankingEntry; prize: number; avatar: ReactNode; monthly?: boolean}) {
  return <li className={`ranking-podium-place ranking-place-${entry.rank}${entry.is_self ? ' ranking-podium-self' : ''}`}>
    <div className="ranking-podium-identity">
      <ProfileFrameCard compact frame={isAchievementId(entry.frame) ? entry.frame : null}
        avatar={avatar} name={entry.label} title={achievements.find(a => a.id === entry.title)?.title ?? 'Socio'} />
    </div>
    <div className="ranking-podium-result">
      <div className="ranking-podium-score">
        <RankingMedal rank={entry.rank} />
        <div className="ranking-podium-score-copy">
          <span className="ranking-podium-rank">Puesto #{entry.rank}</span>
          <PointsBadge>{formatPoints(entry.points)} PTS usados</PointsBadge>
        </div>
      </div>
      <div className="ranking-podium-prize">
        <span className="ranking-podium-prize-label">Premio</span>
        {prize > 0 ? <PointsBadge large>+{formatPoints(String(prize))} PTS</PointsBadge> : <strong>Reconocimiento</strong>}
        {monthly && <small className="ranking-collectible-label">Marco exclusivo + título</small>}
      </div>
    </div>
  </li>
}