import test from 'node:test'
import assert from 'node:assert/strict'
import {readMetricsResponse, loadBusinessMetrics, percent, variation, summarizeMetrics} from '../src/features/metrics/metricsData.ts'
import {businessDestination} from '../src/features/business/businessRoutes.ts'

import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {LoyaltyDashboard} from '../src/pages/BusinessMetricsPage.tsx'
import {metricsFixture as fixture} from './metrics-fixture.mjs'

test('dashboard maps consistent scoped real aggregates and refuses mismatched scope or period',()=>{
  const raw=fixture()
  assert.deepEqual(readMetricsResponse(raw,'business-a',7),raw)
  assert.throws(()=>readMetricsResponse(raw,'business-b',7))
  assert.throws(()=>readMetricsResponse(raw,'business-a',30))
  assert.throws(()=>readMetricsResponse({...raw,start_date:'2026-11-24'},'business-a',7))
  assert.equal(businessDestination('/valhalla-space/admin/metrics'),'/valhalla-space/admin/metrics')
})
test('catalog-only plan returns no economic numbers or fabricated zeros',()=>{
  const raw={...fixture(),loyalty_enabled:false,loyalty:null}
  assert.equal(readMetricsResponse(raw,'business-a',7).loyalty,null)
  assert.throws(()=>readMetricsResponse({...raw,loyalty:fixture().loyalty},'business-a',7))
  assert.doesNotMatch(summarizeMetrics(raw),/Puntos por compras/)
})
test('invalid and inconsistent metrics are rejected instead of silently plotted',()=>{
  for(const mutate of [
    r=>{r.loyalty.kpis.revenue=-1},
    r=>{r.loyalty.kpis.purchase_points=NaN},
    r=>{r.loyalty.kpis.delivered_from_requests=2},
    r=>{r.loyalty.recurrence=[2,1,0]},
    r=>{r.loyalty.daily[1].date='2026-11-23'},
    r=>{r.loyalty.heatmap[0].credits=1},
    r=>{r.loyalty.qr.claimed=4},
    r=>{r.catalog.available=10}
  ]) {
    const raw=fixture();mutate(raw)
    assert.throws(()=>readMetricsResponse(raw,'business-a',7))
  }
})
test('ratios have no fictitious denominator, support redemption from previous points, and compare safely',()=>{
  assert.equal(percent(0,0),null)
  assert.equal(percent(5,4),125)
  assert.equal(variation(10,0),null)
  assert.equal(variation(10,5),100)
  assert.equal(variation(5,10),-50)
  assert.match(summarizeMetrics(fixture()),/Clientes únicos: 2/)
})
test('RPC adapter requests only a commerce and allowed period, validates grants server-side and propagates failure',async()=>{
  const calls=[]
  const client={rpc(name,args){calls.push([name,args]);return {abortSignal:async()=>({data:fixture(),error:null})}}}
  await loadBusinessMetrics(client,'business-a',7)
  assert.deepEqual(calls,[['business_metrics',{target_business:'business-a',period_days:7}]])
  await assert.rejects(loadBusinessMetrics(client,'business-a',8))
  assert.equal(calls.length,1)
  await assert.rejects(loadBusinessMetrics({rpc:()=>({abortSignal:async()=>({error:{code:'PT403'},data:null})})},'business-a',7))
})

test('SVG dashboard renders actual data and accessible labels without invalid chart geometry',()=>{
  const m=fixture()
  const html=renderToStaticMarkup(React.createElement(LoyaltyDashboard,{data:m.loyalty,currency:m.currency}))
  assert.match(html,/Facturación registrada/)
  assert.match(html,/role="img"/)
  assert.match(html,/Acreditaciones por día local y franja de tres horas/)
  assert.match(html,/Premios con más movimiento/)
  assert.match(html,/Conversión del QR de compra/)
  assert.doesNotMatch(html,/NaN|Infinity|undefined/)
})

test('Purchase reconciliation accepts missing legacy data, validates totals and keeps decisions',async()=>{
 const {readPurchaseAudit}=await import('../src/features/metrics/metricsData.ts')
 const decisions=[{id:'p',decided_by_name:'Operador',status:'approved',decided_at:'2026-12-01T00:00:00Z'}]
 const row={operator_name:'Operador',qr_revenue:1200.50,qr_credits:2,request_revenue:300.25,request_credits:1,total_revenue:1500.75}
 assert.deepEqual(readPurchaseAudit({decisions,alerts:[]}),{decisions})
 assert.deepEqual(readPurchaseAudit({decisions,reconciliation:[]}),{decisions,reconciliation:[]})
 const data={decisions,reconciliation:[row]}
 assert.deepEqual(readPurchaseAudit(data),data)
 assert.deepEqual(readPurchaseAudit({decisions,reconciliation:[{...row,total_revenue:1600}]}).reconciliation[0].total_revenue,1600)
 for(const invalid of [{...row,qr_credits:1.5},{...row,request_revenue:-1},{...row,total_revenue:1500},{...row,operator_name:''}])
  assert.throws(()=>readPurchaseAudit({decisions,reconciliation:[invalid]}))
 const raw=fixture();raw.loyalty.purchase_audit=data
 const parsed=readMetricsResponse(raw,'business-a',7)
 assert.deepEqual(parsed.loyalty.purchase_audit,data)
 const html=renderToStaticMarkup(React.createElement(LoyaltyDashboard,{data:parsed.loyalty,currency:parsed.currency}))
 assert.match(html,/Conciliación por operador/)
 assert.match(html,/QR presencial/)
 assert.match(html,/Solicitudes remotas/)
 assert.match(html,/Total acreditado/)
 assert.match(html,/Historial de decisiones/)
 assert.match(html,/Operador/)
 assert.doesNotMatch(html,/Concentración de puntos|Volumen inusual|Sin señales/)
})