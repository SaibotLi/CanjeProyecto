import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultRankingSettings,
  prizeForRank,
  formatRankingPeriod,
  pointsToPodium,
  rankMedal,
  readBusinessRanking,
  preferredRankingPeriod,
  validRankingSettings,
} from '../src/features/ranking/rankingModel.ts'
import { closeRankingPeriod } from '../src/features/ranking/rankingData.ts'
import { readFileSync } from 'node:fs'

const businessId = 'a11a0000-0000-4000-8000-000000000001'

test('Ranking dates use readable labels for monthly and weekly periods', () => {
  assert.equal(formatRankingPeriod('2026-12'), 'Diciembre de 2026')
  assert.equal(formatRankingPeriod('2027-01'), 'Enero de 2027')
  assert.equal(formatRankingPeriod('2026-W04'), 'Semana 4 de 2026')
})

test('Default ranking prizes match monthly 250/150/75 and smaller weekly awards', () => {
  assert.equal(validRankingSettings(defaultRankingSettings), true)
  assert.equal(defaultRankingSettings.weekly_enabled, false)
  assert.equal(prizeForRank(defaultRankingSettings, 'monthly', 1), 250)
  assert.equal(prizeForRank(defaultRankingSettings, 'monthly', 2), 150)
  assert.equal(prizeForRank(defaultRankingSettings, 'monthly', 3), 75)
  assert.equal(prizeForRank(defaultRankingSettings, 'weekly', 1), 150)
  assert.equal(prizeForRank(defaultRankingSettings, 'weekly', 2), 75)
  assert.equal(prizeForRank(defaultRankingSettings, 'weekly', 3), 40)
  assert.equal(rankMedal(1), String.fromCodePoint(0x1F947))
  assert.equal(rankMedal(2), String.fromCodePoint(0x1F948))
  assert.equal(rankMedal(3), String.fromCodePoint(0x1F949))
  assert.equal(rankMedal(4), '#4')
})

test('Ranking settings reject negative or out-of-range prizes', () => {
  assert.equal(validRankingSettings({ ...defaultRankingSettings, monthly_top1_points: -1 }), false)
  assert.equal(validRankingSettings({ ...defaultRankingSettings, weekly_top1_points: 25000 }), false)
})

test('readBusinessRanking enforces business scoping and validates entries', () => {
  const payload = readBusinessRanking({
    business_id: businessId,
    enabled: true,
    is_admin: false,
    settings: defaultRankingSettings,
    current: {
      period_kind: 'monthly',
      period_key: '2026-11',
      period_label: 'Mes actual (2026-11)',
      entries: [
        { rank: 1, label: 'TobiL', points: '1450', visits: 6, is_self: true },
        { rank: 2, label: 'M. G.', points: '900', visits: 4, is_self: false },
      ],
      self_entry: { rank: 1, label: 'TobiL', points: '1450', visits: 6, is_self: true },
    },
  }, businessId)

  assert.equal(payload.current?.entries[0].is_self, true)
  assert.equal(payload.current?.entries[1].label, 'M. G.')
  assert.throws(() => readBusinessRanking({ business_id: 'other', enabled: true, is_admin: false, settings: defaultRankingSettings }, businessId))
})

const adminPayload = {
  business_id: businessId, enabled: true, is_admin: true, settings: defaultRankingSettings,
  current: { period_kind: 'weekly', period_key: '2026-W48', period_label: 'Semana actual', entries: [], self_entry: null },
  previous: { period_kind: 'weekly', period_key: '2026-W47', period_label: 'Semana anterior', entries: [], self_entry: null },
  previous_awards: [], previous_closed: true, newly_awarded: 0,
}

test('Disabled period selects the other enabled period; both disabled remain explicit', () => {
  assert.equal(preferredRankingPeriod({ ...defaultRankingSettings, monthly_enabled: false, weekly_enabled: true }, 'monthly'), 'weekly')
  assert.equal(preferredRankingPeriod({ ...defaultRankingSettings, monthly_enabled: false, weekly_enabled: false }, 'monthly'), 'monthly')
})

test('Ranking rejects mismatched periods, invalid payout records and admin-only information for customers', () => {
  assert.equal(readBusinessRanking(adminPayload, businessId, 'weekly').previous_closed, true)
  assert.throws(() => readBusinessRanking(adminPayload, businessId, 'monthly'))
  assert.throws(() => readBusinessRanking({ ...adminPayload, is_admin: false }, businessId, 'weekly'))
  assert.throws(() => readBusinessRanking({ ...adminPayload, previous_awards: [{ rank: 4, points_awarded: '1', created_at: '2026-11-25T00:00:00Z' }] }, businessId, 'weekly'))
  assert.throws(() => readBusinessRanking({ ...adminPayload, newly_awarded: 4 }, businessId, 'weekly'))
})

test('Closing requires the exact verified period; lost or invalid responses do not become success', async () => {
  const calls = []
  const client = { rpc(name, args) { calls.push([name, args]); return { abortSignal: async () => ({ data: adminPayload, error: null }) } } }
  assert.equal((await closeRankingPeriod(client, businessId, 'weekly', '2026-W47')).previous_closed, true)
  assert.deepEqual(calls, [['close_ranking_period', { business_id: businessId, period_kind: 'weekly', expected_period_key: '2026-W47' }]])
  await assert.rejects(closeRankingPeriod(client, businessId, 'weekly', '2026-W46'), /verificar el cierre/)
  const uncertain = { rpc: () => ({ abortSignal: async () => ({ data: null, error: { code: 'network' } }) }) }
  await assert.rejects(closeRankingPeriod(uncertain, businessId, 'weekly', '2026-W47'), /Actualizá el ranking/)
})

test('Release migration keeps the payout ledger closed and period-bound', () => {
  const sql = readFileSync(new URL('../../../supabase/migrations/20261128210000_ranking_release_gate.sql', import.meta.url), 'utf8')
  assert.match(sql, /a\.period_kind = p_period and a\.period_key = prev_key/)
  assert.match(sql, /primary key \(business_id, period_kind, period_key\)/i)
  assert.match(sql, /alter table public\.ranking_period_closures enable row level security/i)
  assert.match(sql, /revoke all on public\.ranking_period_closures from public, anon, authenticated, service_role/i)
  assert.match(sql, /private\.reward_user\(\)/)
  assert.match(sql, /private\.loyalty_operator\(p_business, true, true\)/)
  assert.match(sql, /where business_id = p_business for update/)
  assert.match(sql, /p_expected_key <> p_key/)
  assert.match(sql, /if private\.ranking_period_closed\(p_business, p_period, p_key\)/)
  assert.match(sql, /ranking_update_required/)
  assert.doesNotMatch(sql, /grant\s+(?:select|insert|update|delete)\s+on\s+public\./i)
})

test('Redemption ranking uses the same delivery-based aggregation for snapshot and payout', () => {
  const sql = readFileSync(new URL('../../../supabase/migrations/20261129050000_ranking_redemptions.sql', import.meta.url), 'utf8')
  assert.match(sql, /sum\(r\.points_cost\)/)
  assert.match(sql, /join public\.reward_redemption_uses/)
  assert.match(sql, /u\.created_at >=/)
  assert.match(sql, /private\.ranking_redemption_rows\(p_business, p_tz, start_local, end_local\)/)
  assert.match(sql, /private\.ranking_redemption_rows\(p_business, b\.timezone, start_local, end_local\)/)
  assert.doesNotMatch(sql, /grant\s+(?:insert|update|delete)\s+on\s+public\.(?:reward_redemptions|point_transactions|ranking_period_awards)/i)
  assert.match(sql, /ranking_avatar_visible boolean not null default false/)
  assert.match(sql, /grant execute on function private\.ranking_avatar_path\(uuid\), public\.ranking_avatar_path\(uuid\) to service_role/)
})
test('Podium gap requires beating third place including ties and supports unranked customers', () => {
  const entries = [{ rank: 1, points: '100' }, { rank: 2, points: '90' }, { rank: 3, points: '80' }]
  assert.equal(pointsToPodium({ entries, self_entry: null }), '81')
  assert.equal(pointsToPodium({ entries, self_entry: { rank: 4, points: '80' } }), '1')
  assert.equal(pointsToPodium({ entries, self_entry: entries[1] }), '0')
  assert.equal(pointsToPodium({ entries: entries.slice(0, 2), self_entry: null }), null)
})
test('Crowned podium keeps identity, rank, score and configurable prizes in separate layout cells', async () => {
  const React = await import('react')
  const {renderToStaticMarkup} = await import('react-dom/server')
  const {PodiumEntry} = await import('../src/pages/RankingPage.tsx')
  for (const [rank, frame] of [[1, 'streak_4_weeks'], [2, 'rank_diamond'], [3, 'three_visits']]) {
    const entry = { rank, frame, label: 'Cliente de prueba', points: '4200', title: 'rank_gold', visits: 2, is_self: rank === 1 }
    const html = renderToStaticMarkup(React.createElement(PodiumEntry, {entry, prize: [1000, 500, 250][rank - 1], avatar: React.createElement('span', {className: 'user-avatar'})}))
    assert.match(html, new RegExp('ranking-place-' + rank))
    assert.match(html, new RegExp('reward-frame-' + frame))
    assert.match(html, /ranking-podium-identity[\s\S]*ranking-podium-result[\s\S]*ranking-podium-score[\s\S]*ranking-podium-prize/)
    assert.match(html, /PTS usados/)
    assert.match(html, new RegExp('/ranking/medal-' + rank + '\\.webp'))
    assert.match(html, /Premio/)
    assert.match(html, /ranking-podium-prize[\s\S]*points-badge points-badge-large[\s\S]*\+[^<]+ PTS/)
  }
  const css = readFileSync(new URL('../src/features/ranking/ranking.css', import.meta.url), 'utf8')
  assert.match(css, /\.ranking-podium-board\s*\{/)
  assert.match(css, /\.ranking-crown\s*\{/)
  assert.match(css, /@media\s*\(max-width: 650px\)/)
  assert.match(css, /\.ranking-podium-place\s*\{\s*grid-template-columns:minmax\(0,1fr\)/)
})

test('Ranking crown and medals are native transparent WebP resources at their original crop dimensions', () => {
  for (const [name, width, height] of [['crown',184,146], ['medal-1',108,130], ['medal-2',108,132], ['medal-3',108,130]]) {
    const bytes = readFileSync(new URL('../public/ranking/' + name + '.webp', import.meta.url))
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L')
    assert.equal(bytes[20], 0x2f)
    const header = bytes.readUInt32LE(21)
    assert.equal((header & 0x3fff) + 1, width)
    assert.equal(((header >>> 14) & 0x3fff) + 1, height)
    assert.equal((header >>> 28) & 1, 1)
    assert.ok(bytes.length < 50000)
  }
})
test('Weekly ranking is opt-in, falls back to monthly, and preserves already closed awards', () => {
  assert.equal(preferredRankingPeriod(defaultRankingSettings, 'weekly'), 'monthly')
  assert.equal(preferredRankingPeriod({...defaultRankingSettings, weekly_enabled:true}, 'weekly'), 'weekly')
  const sql=readFileSync(new URL('../../../supabase/migrations/20261129080000_monthly_ranking_weekly_opt_in.sql',import.meta.url),'utf8')
  assert.match(sql,/weekly_enabled set default false/)
  assert.match(sql,/select id, false, 250,150,75/)
  assert.match(sql,/where slug='valhalla-space'/)
  assert.match(sql,/s\.weekly_enabled := false/)
  assert.doesNotMatch(sql,/\b(?:update|delete from) public\.ranking_period_awards\b/i)
})

test('Historical pending months are admin-only, monthly, and valid', () => {
  const payload = { business_id: businessId, enabled: true, is_admin: true, settings: defaultRankingSettings, pending_months: ['2026-08','2026-09'] }
  assert.deepEqual(readBusinessRanking(payload, businessId, 'monthly').pending_months, ['2026-08','2026-09'])
  assert.throws(() => readBusinessRanking({...payload,is_admin:false}, businessId, 'monthly'))
  assert.throws(() => readBusinessRanking(payload, businessId, 'weekly'))
  assert.throws(() => readBusinessRanking({...payload,pending_months:['2026-99']}, businessId, 'monthly'))
  assert.throws(() => readBusinessRanking({...payload,pending_months:['2026-08','2026-08']}, businessId, 'monthly'))
})
