import type {RewardOffer} from './rewardData'
export function nextReward(offers:RewardOffer[],balance:bigint){
 return offers.filter(o=>o.enabled&&BigInt(o.points_cost)>balance).sort((a,b)=>BigInt(a.points_cost)<BigInt(b.points_cost)?-1:BigInt(a.points_cost)>BigInt(b.points_cost)?1:0)[0]
}


export function rewardProgress(cost:bigint,balance:bigint,estimate:bigint=0n){
 const projected=balance+(estimate>0n?estimate:0n)
 const missing=cost>projected?cost-projected:0n
 const percent=cost<=0n?100:Number((projected<=0n?0n:projected>=cost?cost:projected)*100n/cost)
 return {missing,percent}
}
