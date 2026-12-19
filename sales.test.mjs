import test from 'node:test'
import assert from 'node:assert/strict'
import {salesSeries} from './scope.mjs'

test('sales count paid order totals once, including exchanges, excluding personal and reversed orders',()=>{
 const date='2026-01-02'
 const order={date,price:500,qty:4,mode:1,status:0}
 const rows=Array.from({length:15},(_,status)=>({...order,status}))
 rows.push({...order,mode:2},{...order,date:'2025-12-26'},{...order,date:'2026-01-03'})
 const week=salesSeries(rows,date,7)
 assert.equal(week.length,7)
 assert.deepEqual(week[0],{date:'2025-12-27',value:0,count:0})
 assert.deepEqual(week.at(-1),{date,value:3000,count:6})
 assert.equal(salesSeries(rows,date,30).reduce((n,d)=>n+d.value,0),3500)
})
test('monthly buckets handle short months and omit future sales',()=>{
 const rows=['2025-04-01','2026-02-28','2026-03-31'].map(date=>({date,status:3,mode:1,price:50}))
 const months=salesSeries(rows,'2026-03-30',12)
 assert.equal(months[0].date,'2025-04')
 assert.equal(months.at(-2).value,50)
 assert.equal(months.at(-1).value,0)
})
