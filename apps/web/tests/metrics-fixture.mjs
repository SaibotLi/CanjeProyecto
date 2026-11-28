// Synthetic chart data, shared by the response and visual tests. Not used by production.
export const metricsFixture = () => ({
  business_id:'business-a',loyalty_enabled:true,period_days:7,currency:'ARS',timezone:'America/Argentina/Cordoba',
  start_date:'2026-11-23',end_date:'2026-11-29',
  catalog:{categories:2,active:4,available:3,sold_out:1,featured:1,hidden:2},
  loyalty:{
    kpis:{revenue:3000,ticket:1000,credits:3,clients:2,repeat_clients:1,purchase_points:30,achievement_points:25,achievement_claims:1,ranking_points:0,points_spent:40,points_delivered:40,requested:1,delivered_from_requests:1,pending_from_requests:0,deliveries:1,pending_total:0},
    previous:{revenue:1000,ticket:1000,credits:1,clients:1,repeat_clients:0},recurrence:[1,1,0],
    daily:Array.from({length:7},(_,i)=>({date:`2026-11-${23+i}`,credits:i===0?2:i===1?1:0,revenue:i===0?2000:i===1?1000:0})),
    weekdays:[2,1,0,0,0,0,0],
    heatmap:Array.from({length:56},(_,i)=>({day:Math.floor(i/8)+1,hour:i%8*3,credits:i===6?2:i===14?1:0})),
    rewards:[{name:'Premio',requested:1,delivered:1}],operators:[{name:'Barra',credits:3,deliveries:1}],
    qr:{generated:3,claimed:1,cancelled:1,expired:1}
  }
})
