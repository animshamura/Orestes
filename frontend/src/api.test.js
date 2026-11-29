import { describe, expect, it } from 'vitest'
import { money, pricing, SHIPPING_FREE_OVER } from './api.js'

describe('pricing', () => {
  it('charges nothing for an empty cart', () => {
    expect(pricing(0)).toEqual({ subtotal: 0, discount: 0, shipping: 0, total: 0 })
  })
  it('adds shipping under the free-shipping threshold', () => {
    expect(pricing(10000)).toEqual({ subtotal: 10000, discount: 0, shipping: 1500, total: 11500 })
  })
  it('ships free at the threshold', () => {
    expect(pricing(SHIPPING_FREE_OVER).shipping).toBe(0)
  })
  it('applies the ORESTES10 promo', () => {
    expect(pricing(100000, 'ORESTES10')).toEqual({ subtotal: 100000, discount: 10000, shipping: 0, total: 90000 })
  })
  it('ignores unknown promo codes', () => {
    expect(pricing(100000, 'NOPE').discount).toBe(0)
  })
})

describe('money', () => {
  it('formats cents as dollars', () => {
    expect(money(89900)).toBe('$899.00')
  })
})
