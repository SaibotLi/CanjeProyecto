import type { RewardOffer, RewardType } from './rewardData'

export type FilterId = 'all' | 'available' | 'deals' | 'free' | 'vip'

export const filterGroups: {id: FilterId; label: string; types?: RewardType[]}[] = [
  {id: 'all', label: 'Todos'},
  {id: 'available', label: 'Puedo canjear'},
  {id: 'deals', label: 'Promos', types: ['points_and_cash', 'bogo', 'discount']},
  {id: 'free', label: 'Gratis', types: ['free_item']},
  {id: 'vip', label: 'Upgrades y VIP', types: ['upgrade', 'experience']},
]

export const canAffordReward = (offer: RewardOffer, balance: bigint) => offer.enabled && balance >= BigInt(offer.points_cost)

/** Only filters the confirmed catalog. This is never redemption authorization. */
export function filterRewardOffers(offers: readonly RewardOffer[], filter: FilterId, balance: bigint): RewardOffer[] {
  if (filter === 'available') return offers.filter(offer => canAffordReward(offer, balance))
  const types = filterGroups.find(group => group.id === filter)?.types
  return types ? offers.filter(offer => types.includes(offer.reward_type)) : [...offers]
}
