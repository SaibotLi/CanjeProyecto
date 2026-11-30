import type {RewardOffer} from './rewardData'
export function nextReward(offers:RewardOffer[],balance:bigint){
 return offers.filter(o=>o.enabled&&BigInt(o.points_cost)>balance).sort((a,b)=>BigInt(a.points_cost)<BigInt(b.points_cost)?-1:BigInt(a.points_cost)>BigInt(b.points_cost)?1:0)[0]
}

