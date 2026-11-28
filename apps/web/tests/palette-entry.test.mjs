import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {MenuSection} from '../src/features/menu/components/MenuSection.tsx'

test('palette entry appears once across sections, including multiple featured products', () => {
  const items = [
    {id:'first', categoryId:'a', name:'Primera', isFeatured:true, isAvailable:true, price:1000},
    {id:'second', categoryId:'a', name:'Segunda', isFeatured:true, isAvailable:true, price:2000},
    {id:'third', categoryId:'b', name:'Tercera', isFeatured:false, isAvailable:true, price:3000},
  ]
  const render = onEditPalette => ['a','b'].map(id => renderToStaticMarkup(React.createElement(MenuSection, {
    category:{id,slug:id,name:id}, items:items.filter(item=>item.categoryId===id), currencyPerPoint:1000,
    paletteItemId:'first', onEditPalette,
  }))).join('')
  assert.equal((render(()=>{}).match(/Editar apariencia/g)??[]).length,1)
  assert.equal((render(undefined).match(/Editar apariencia/g)??[]).length,0)
})
