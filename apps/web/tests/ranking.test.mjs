import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultRankingSettings,
  prizeForRank,
  rankMedal,
  readBusinessRanking,
  validRankingSettings,
} from '../src/features/ranking/rankingModel.ts'

const businessId = 'a11a0000-0000-4000-8000-000000000001'

test('Default ranking prizes match monthly 1000/500/250 and smaller weekly awards', () => {
  assert.equal(validRankingSettings(defaultRankingSettings), true)
  assert.equal(prizeForRank(defaultRankingSettings, 'monthly', 1), 1000)
  assert.equal(prizeForRank(defaultRankingSettings, 'monthly', 2), 500)
  assert.equal(prizeForRank(defaultRankingSettings, 'monthly', 3), 250)
  assert.equal(prizeForRank(defaultRankingSettings, 'weekly', 1), 250)
  assert.equal(prizeForRank(defaultRankingSettings, 'weekly', 2), 120)
  assert.equal(prizeForRank(defaultRankingSettings, 'weekly', 3), 60)
  assert.equal(rankMedal(1), '🥇')
  assert.equal(rankMedal(2), '🥈')
  assert.equal(rankMedal(3), '🥉')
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
