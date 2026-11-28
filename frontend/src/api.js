// All backend access lives here. Swap VITE_API_MODE to "live" once the gateway
// exposes the endpoints marked LIVE below (they are assumptions — the current
// gateway only serves /, /health/*, /metrics and /swagger/).
const BASE = import.meta.env.VITE_API_BASE ?? '/gw'
export const MODE = import.meta.env.VITE_API_MODE ?? 'mock'

export const money = (cents) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)

export const SHIPPING_FREE_OVER = 50000
export const PROMOS = { ORESTES10: 0.1 }
export function pricing(subtotal, promo = '') {
  const discount = Math.round(subtotal * (PROMOS[promo] ?? 0))
  const shipping = subtotal === 0 || subtotal >= SHIPPING_FREE_OVER ? 0 : 1500
  return { subtotal, discount, shipping, total: subtotal - discount + shipping }
}

const CATALOG = [
  { id: 1, name: '35mm f/1.4 Prime', category: 'Lenses', price_cents: 89900, hue: 265, blurb: 'Fast, sharp wide-normal for low light and street work.' },
  { id: 2, name: '85mm f/1.8 Portrait', category: 'Lenses', price_cents: 74900, hue: 330, blurb: 'Soft background falloff with crisp eyes.' },
  { id: 3, name: '24–70mm f/2.8 Zoom', category: 'Lenses', price_cents: 179900, hue: 200, blurb: 'The one-lens kit for events and travel.' },
  { id: 4, name: '100mm f/2.8 Macro', category: 'Lenses', price_cents: 64900, hue: 150, blurb: '1:1 magnification with a smooth focus ring.' },
  { id: 5, name: 'Mirrorless Body, 33MP', category: 'Bodies', price_cents: 219900, hue: 220, blurb: 'Stabilised sensor, dual card slots, 4K60 video.' },
  { id: 6, name: 'Circular Polariser 67mm', category: 'Filters', price_cents: 6900, hue: 180, blurb: 'Cuts glare and deepens skies. Slim frame.' },
  { id: 7, name: 'ND1000 Filter 67mm', category: 'Filters', price_cents: 8900, hue: 30, blurb: 'Ten stops for silky water and long exposures.' },
  { id: 8, name: 'Carbon Travel Tripod', category: 'Support', price_cents: 27900, hue: 95, blurb: '1.2 kg, folds to 40 cm, holds 10 kg.' },
]

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage unavailable */ } }

async function json(path, init) {
  const r = await fetch(BASE + path, { headers: { 'Content-Type': 'application/json' }, ...init })
  if (!r.ok) throw new Error(`${init?.method ?? 'GET'} ${path} failed (${r.status})`)
  return r.json()
}

export const api = {
  async products() {
    if (MODE === 'live') return json('/api/v1/products') // LIVE: [{id,name,category,price_cents,...}]
    return CATALOG
  },

  // Order shape mirrors migrations/001_init_schema.sql (orders.status, total_cents, created_at).
  async createOrder({ email, items, promo }) {
    const total_cents = pricing(items.reduce((s, i) => s + i.price_cents * i.qty, 0), promo).total
    if (MODE === 'live') {
      return json('/api/v1/orders', { method: 'POST', body: JSON.stringify({ email, promo, items: items.map(({ id, qty }) => ({ product_id: id, qty })) }) }) // LIVE
    }
    const orders = read('orestes_orders', [])
    const order = { id: (orders[0]?.id ?? 1000) + 1, email, status: 'pending', total_cents, created_at: new Date().toISOString(), items }
    write('orestes_orders', [order, ...orders])
    return order
  },

  async orders() {
    if (MODE === 'live') return json('/api/v1/orders') // LIVE
    return read('orestes_orders', [])
  },

  async cancelOrder(id) {
    if (MODE === 'live') return json(`/api/v1/orders/${id}/cancel`, { method: 'POST' }) // LIVE
    write('orestes_orders', read('orestes_orders', []).map((o) => o.id === id ? { ...o, status: 'cancelled' } : o))
  },

  // Real calls against the endpoints the gateway already has.
  async gateway() {
    const probe = async (path) => {
      const t = performance.now()
      try {
        const r = await fetch(BASE + path)
        const body = await r.text()
        return { ok: r.ok, status: r.status, ms: Math.round(performance.now() - t), body }
      } catch {
        return { ok: false, status: 0, ms: 0, body: '' }
      }
    }
    const [root, live, ready, metrics] = await Promise.all([probe('/'), probe('/health/live'), probe('/health/ready'), probe('/metrics')])
    const m = /^http_requests_total\s+(\d+)/m.exec(metrics.body)
    return { root, live, ready, metrics, requests: m ? Number(m[1]) : null }
  },
}
