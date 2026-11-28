import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, money, MODE } from './api.js'

function useHash() {
  const [h, setH] = useState(location.hash.slice(1) || 'shop')
  useEffect(() => {
    const f = () => setH(location.hash.slice(1) || 'shop')
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return h
}

function useCart() {
  const [lines, setLines] = useState(() => { try { return JSON.parse(localStorage.getItem('cl_cart')) ?? [] } catch { return [] } })
  useEffect(() => { try { localStorage.setItem('cl_cart', JSON.stringify(lines)) } catch { /* ignore */ } }, [lines])
  const add = useCallback((p) => setLines((l) => l.some((x) => x.id === p.id) ? l.map((x) => x.id === p.id ? { ...x, qty: x.qty + 1 } : x) : [...l, { ...p, qty: 1 }]), [])
  const setQty = useCallback((id, qty) => setLines((l) => qty < 1 ? l.filter((x) => x.id !== id) : l.map((x) => x.id === id ? { ...x, qty } : x)), [])
  const clear = useCallback(() => setLines([]), [])
  const count = lines.reduce((s, l) => s + l.qty, 0)
  const total = lines.reduce((s, l) => s + l.qty * l.price_cents, 0)
  return { lines, add, setQty, clear, count, total }
}

// Product art is drawn, not fetched: a coated-glass lens in the product's hue.
function Lens({ hue, className }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill={`hsl(${hue} 18% 16%)`} />
      <circle cx="50" cy="50" r="37" fill="none" stroke={`hsl(${hue} 75% 62%)`} strokeWidth="1.5" />
      <circle cx="50" cy="50" r="30" fill={`hsl(${hue} 40% 9%)`} />
      <circle cx="50" cy="50" r="20" fill="none" stroke={`hsl(${(hue + 60) % 360} 70% 55%)`} strokeWidth="1" opacity=".8" />
      <circle cx="50" cy="50" r="11" fill={`hsl(${hue} 80% 45%)`} opacity=".55" />
      <ellipse cx="40" cy="38" rx="7" ry="4" fill="#fff" opacity=".35" transform="rotate(-35 40 38)" />
    </svg>
  )
}

function Aperture() {
  const [open, setOpen] = useState(false)
  const blades = [0, 60, 120, 180, 240, 300]
  return (
    <button className="aperture" onClick={() => setOpen((o) => !o)} aria-label="Toggle aperture" aria-pressed={open}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="96" fill="var(--ink)" />
        {blades.map((a) => (
          <path key={a} d="M100 100 L100 4 A96 96 0 0 1 183 52 Z" fill={`hsl(${265 + a / 6} 45% ${open ? 24 : 30}%)`} stroke="var(--fog)" strokeWidth=".6"
            style={{ transformOrigin: '100px 100px', transform: `rotate(${a + (open ? 22 : 0)}deg)`, transition: 'transform .6s cubic-bezier(.3,.7,.2,1)' }} />
        ))}
        <circle cx="100" cy="100" r={open ? 54 : 18} fill="hsl(265 70% 60%)" opacity=".85" style={{ transition: 'r .6s cubic-bezier(.3,.7,.2,1)' }} />
      </svg>
    </button>
  )
}

function Shop({ cart }) {
  const [products, setProducts] = useState(null)
  const [error, setError] = useState('')
  const [cat, setCat] = useState('All')
  useEffect(() => { api.products().then(setProducts).catch((e) => setError(e.message)) }, [])
  const cats = useMemo(() => ['All', ...new Set((products ?? []).map((p) => p.category))], [products])
  const shown = (products ?? []).filter((p) => cat === 'All' || p.category === cat)
  return (
    <>
      <section className="hero">
        <div>
          <h1>Glass worth looking through.</h1>
          <p>Lenses, bodies and filters for people who shoot more than they scroll. Tap the aperture.</p>
        </div>
        <Aperture />
      </section>
      <div className="chips" role="group" aria-label="Filter by category">
        {cats.map((c) => <button key={c} className={c === cat ? 'chip on' : 'chip'} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      {error && <p className="note err">Couldn’t load products: {error}. Check that the gateway is running, or set VITE_API_MODE=mock.</p>}
      {!products && !error && <p className="note">Loading products…</p>}
      <div className="grid">
        {shown.map((p) => (
          <article key={p.id} className="card">
            <Lens hue={p.hue ?? 220} className="art" />
            <div className="meta"><span>{p.category}</span><strong>{money(p.price_cents)}</strong></div>
            <h3>{p.name}</h3>
            <p>{p.blurb}</p>
            <button className="btn" onClick={() => cart.add(p)}>Add to cart</button>
          </article>
        ))}
      </div>
    </>
  )
}

function Orders() {
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { api.orders().then(setOrders).catch((e) => setError(e.message)) }, [])
  if (error) return <p className="note err">Couldn’t load orders: {error}</p>
  if (!orders) return <p className="note">Loading orders…</p>
  if (!orders.length) return <div className="empty"><h2>No orders yet</h2><p>Orders you place show up here.</p><a className="btn" href="#shop">Browse the shop</a></div>
  return (
    <>
      <h2>Your orders</h2>
      <ul className="orders">
        {orders.map((o) => (
          <li key={o.id}>
            <div><strong>Order #{o.id}</strong><span>{new Date(o.created_at).toLocaleString()}</span></div>
            <span className={`pill ${o.status}`}>{o.status}</span>
            <strong>{money(o.total_cents)}</strong>
          </li>
        ))}
      </ul>
    </>
  )
}

function Status() {
  const [s, setS] = useState(null)
  useEffect(() => {
    let live = true
    const tick = () => api.gateway().then((r) => live && setS(r))
    tick()
    const t = setInterval(tick, 5000)
    return () => { live = false; clearInterval(t) }
  }, [])
  const rows = s && [
    ['Liveness', '/health/live', s.live], ['Readiness', '/health/ready', s.ready],
    ['Gateway root', '/', s.root], ['Metrics', '/metrics', s.metrics],
  ]
  const down = s && rows.every(([, , r]) => !r.ok)
  return (
    <>
      <h2>Gateway status</h2>
      <p className="note">Live checks against the Go API gateway, refreshed every 5 seconds.</p>
      {down && <p className="note err">The gateway didn’t respond. Start it with <code>docker compose up --build</code> or <code>go run ./cmd/api-gateway</code>, then reload.</p>}
      {!s && <p className="note">Checking…</p>}
      {s && (
        <ul className="orders">
          {rows.map(([label, path, r]) => (
            <li key={path}>
              <div><strong>{label}</strong><span>{path}</span></div>
              <span className={`pill ${r.ok ? 'ok' : 'bad'}`}>{r.ok ? `${r.status} · ${r.ms} ms` : 'unreachable'}</span>
              <span className="body">{r.ok && path !== '/metrics' ? r.body : ''}</span>
            </li>
          ))}
          <li><div><strong>Requests served</strong><span>http_requests_total</span></div><span /><strong>{s.requests ?? '—'}</strong></li>
        </ul>
      )}
    </>
  )
}

function CartDrawer({ cart, open, onClose }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)
  const close = () => { setDone(null); setError(''); onClose() }
  const checkout = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try { setDone(await api.createOrder({ email, items: cart.lines })); cart.clear() }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  if (!open) return null
  return (
    <div className="scrim" onClick={close}>
      <aside className="drawer" role="dialog" aria-label="Cart" onClick={(e) => e.stopPropagation()}>
        <header><h2>{done ? 'Order placed' : 'Your cart'}</h2><button className="x" onClick={close} aria-label="Close cart">✕</button></header>
        {done ? (
          <div className="empty"><p>Order #{done.id} for {money(done.total_cents)} is {done.status}.</p><a className="btn" href="#orders" onClick={close}>View orders</a></div>
        ) : !cart.lines.length ? (
          <div className="empty"><p>Your cart is empty.</p><a className="btn" href="#shop" onClick={close}>Browse the shop</a></div>
        ) : (
          <form onSubmit={checkout}>
            <ul className="lines">
              {cart.lines.map((l) => (
                <li key={l.id}>
                  <Lens hue={l.hue ?? 220} className="thumb" />
                  <div><strong>{l.name}</strong><span>{money(l.price_cents)}</span></div>
                  <div className="qty">
                    <button type="button" onClick={() => cart.setQty(l.id, l.qty - 1)} aria-label={`Remove one ${l.name}`}>−</button>
                    <span>{l.qty}</span>
                    <button type="button" onClick={() => cart.setQty(l.id, l.qty + 1)} aria-label={`Add one ${l.name}`}>+</button>
                  </div>
                </li>
              ))}
            </ul>
            <footer>
              <label>Email for order updates<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
              {error && <p className="note err">{error}</p>}
              <button className="btn" disabled={busy}>{busy ? 'Placing order…' : `Place order · ${money(cart.total)}`}</button>
            </footer>
          </form>
        )}
      </aside>
    </div>
  )
}

export default function App() {
  const page = useHash()
  const cart = useCart()
  const [open, setOpen] = useState(false)
  return (
    <>
      <header className="top">
        <a className="logo" href="#shop">CloudLens</a>
        <nav>
          {[['shop', 'Shop'], ['orders', 'Orders'], ['status', 'Status']].map(([k, l]) => <a key={k} href={`#${k}`} aria-current={page === k ? 'page' : undefined}>{l}</a>)}
        </nav>
        <button className="cartbtn" onClick={() => setOpen(true)}>Cart <b>{cart.count}</b></button>
      </header>
      <main>
        {page === 'orders' ? <Orders /> : page === 'status' ? <Status /> : <Shop cart={cart} />}
      </main>
      {MODE === 'mock' && <p className="foot">Demo data: products and orders are stored in this browser. Set VITE_API_MODE=live to use the gateway.</p>}
      <CartDrawer cart={cart} open={open} onClose={() => setOpen(false)} />
    </>
  )
}
