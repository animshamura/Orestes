import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, money, pricing, PROMOS, SHIPPING_FREE_OVER, MODE } from './api.js'

function useHash() {
  const [h, setH] = useState(location.hash.slice(1) || 'shop')
  useEffect(() => {
    const f = () => setH(location.hash.slice(1) || 'shop')
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return h
}

function useStored(key, init) {
  const [v, setV] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) ?? init } catch { return init } })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* ignore */ } }, [key, v])
  return [v, setV]
}

function useCart() {
  const [lines, setLines] = useState(() => { try { return JSON.parse(localStorage.getItem('orestes_cart')) ?? [] } catch { return [] } })
  useEffect(() => { try { localStorage.setItem('orestes_cart', JSON.stringify(lines)) } catch { /* ignore */ } }, [lines])
  const add = useCallback((p, n = 1) => setLines((l) => l.some((x) => x.id === p.id) ? l.map((x) => x.id === p.id ? { ...x, qty: x.qty + n } : x) : [...l, { ...p, qty: n }]), [])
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

// Real product photo from /public/products/<id>.webp (or p.image); falls back to the drawn lens.
function ProductImage({ p, className, alt = '' }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <Lens hue={p.hue ?? 220} className={className} />
  return (
    <img
      src={p.image ?? `/products/${p.id}.webp`}
      alt={alt}
      loading="lazy"
      className={`${className} photo`}
      onError={() => setFailed(true)}
    />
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

function Shop({ onAdd, wish, onOpen }) {
  const [products, setProducts] = useState(null)
  const [error, setError] = useState('')
  const [cat, setCat] = useState('All')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('featured')
  useEffect(() => { api.products().then(setProducts).catch((e) => setError(e.message)) }, [])
  const cats = useMemo(() => ['All', ...new Set((products ?? []).map((p) => p.category)), 'Saved'], [products])
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    const list = (products ?? []).filter((p) =>
      (cat === 'All' || (cat === 'Saved' ? wish.has(p.id) : p.category === cat)) && (!t || `${p.name} ${p.blurb}`.toLowerCase().includes(t)))
    if (sort === 'low') list.sort((a, b) => a.price_cents - b.price_cents)
    if (sort === 'high') list.sort((a, b) => b.price_cents - a.price_cents)
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name))
    return list
  }, [products, cat, q, sort, wish])
  return (
    <>
      <section className="hero">
        <div>
          <h1>Glass worth looking through.</h1>
          <p>Lenses, bodies and filters for people who shoot more than they scroll. Tap the aperture.</p>
        </div>
        <Aperture />
      </section>
      <div className="toolbar">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" aria-label="Search products" />
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort products">
          <option value="featured">Featured</option><option value="low">Price: low to high</option>
          <option value="high">Price: high to low</option><option value="name">Name A–Z</option>
        </select>
      </div>
      <div className="chips" role="group" aria-label="Filter by category">
        {cats.map((c) => <button key={c} className={c === cat ? 'chip on' : 'chip'} onClick={() => setCat(c)}>{c === 'Saved' ? `♥ Saved` : c}</button>)}
      </div>
      {error && <p className="note err">Couldn’t load products: {error}. Check that the gateway is running, or set VITE_API_MODE=mock.</p>}
      {!products && !error && <p className="note">Loading products…</p>}
      {products && !shown.length && <p className="note">{cat === 'Saved' && !q ? 'Nothing saved yet. Tap the heart on a product.' : 'No products match your search.'}</p>}
      <div className="grid">
        {shown.map((p) => (
          <article key={p.id} className="card">
            <button className={wish.has(p.id) ? 'heart on' : 'heart'} onClick={() => wish.toggle(p.id)} aria-pressed={wish.has(p.id)} aria-label={`Save ${p.name}`}>♥</button>
            <button className="artbtn" onClick={() => onOpen(p)} aria-label={`View ${p.name}`}><ProductImage p={p} className="art" /></button>
            <div className="meta"><span>{p.category}</span><strong>{money(p.price_cents)}</strong></div>
            <h3><button className="link" onClick={() => onOpen(p)}>{p.name}</button></h3>
            <p>{p.blurb}</p>
            <button className="btn" onClick={() => onAdd(p)}>Add to cart</button>
          </article>
        ))}
      </div>
    </>
  )
}

function ProductModal({ p, onClose, onAdd, wish }) {
  const [qty, setQty] = useState(1)
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="scrim center" onClick={onClose}>
      <section className="modal" role="dialog" aria-label={p.name} onClick={(e) => e.stopPropagation()}>
        <button className="x" onClick={onClose} aria-label="Close">✕</button>
        <ProductImage p={p} className="big" alt={p.name} />
        <div className="info">
          <span className="tag">{p.category}</span>
          <h2>{p.name}</h2>
          <p>{p.blurb}</p>
          <strong className="price">{money(p.price_cents)}</strong>
          <div className="row">
            <div className="qty">
              <button onClick={() => setQty((n) => Math.max(1, n - 1))} aria-label="Decrease quantity">−</button>
              <span>{qty}</span>
              <button onClick={() => setQty((n) => n + 1)} aria-label="Increase quantity">+</button>
            </div>
            <button className="btn" onClick={() => { onAdd(p, qty); onClose() }}>Add to cart</button>
            <button className={wish.has(p.id) ? 'heart inline on' : 'heart inline'} onClick={() => wish.toggle(p.id)} aria-pressed={wish.has(p.id)} aria-label="Save for later">♥</button>
          </div>
        </div>
      </section>
    </div>
  )
}

function Orders() {
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => api.orders().then(setOrders).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  const cancel = async (id) => { try { await api.cancelOrder(id); load() } catch (e) { setError(e.message) } }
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
            {o.items?.length > 0 && (
              <details className="items">
                <summary>{o.items.reduce((s, i) => s + i.qty, 0)} items</summary>
                <ul>{o.items.map((i) => <li key={i.id}><span>{i.qty} × {i.name}</span><span>{money(i.qty * i.price_cents)}</span></li>)}</ul>
              </details>
            )}
            {o.status === 'pending' && <button className="link danger" onClick={() => cancel(o.id)}>Cancel order</button>}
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

function AuthModal({ onClose, onDone }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try { onDone(await (mode === 'login' ? api.login : api.register)(email, password)) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return (
    <div className="scrim center" onClick={onClose}>
      <section className="modal auth" role="dialog" aria-label="Account" onClick={(e) => e.stopPropagation()}>
        <button className="x" onClick={onClose} aria-label="Close">✕</button>
        <form onSubmit={submit}>
          <h2>{mode === 'login' ? 'Sign in' : 'Create account'}</h2>
          <label>Email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>Password<input type="password" required minLength={8} maxLength={72} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {error && <p className="note err">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
          <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>
            {mode === 'login' ? 'Need an account? Create one' : 'Have an account? Sign in'}
          </button>
        </form>
      </section>
    </div>
  )
}

function CartDrawer({ cart, open, onClose, user, onAuth }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)
  const [code, setCode] = useState('')
  const [promo, setPromo] = useState('')
  const [promoMsg, setPromoMsg] = useState('')
  const price = pricing(cart.total, promo)
  const close = () => { setDone(null); setError(''); onClose() }
  const applyCode = () => {
    const c = code.trim().toUpperCase()
    if (c in PROMOS) { setPromo(c); setPromoMsg(`${c} applied`) } else { setPromo(''); setPromoMsg('That code isn’t valid') }
  }
  const checkout = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try { setDone(await api.createOrder({ email, items: cart.lines, promo })); cart.clear(); setPromo(''); setCode(''); setPromoMsg('') }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  if (!open) return null
  const toFree = SHIPPING_FREE_OVER - cart.total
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
            <div className="ship">
              <p>{toFree > 0 ? `Add ${money(toFree)} more for free shipping` : 'You’ve unlocked free shipping'}</p>
              <div className="bar"><i style={{ width: `${Math.min(100, (cart.total / SHIPPING_FREE_OVER) * 100)}%` }} /></div>
            </div>
            <ul className="lines">
              {cart.lines.map((l) => (
                <li key={l.id}>
                  <ProductImage p={l} className="thumb" />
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
              <div className="promo">
                <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Promo code (try ORESTES10)" aria-label="Promo code" />
                <button type="button" className="btn ghost" onClick={applyCode}>Apply</button>
              </div>
              {promoMsg && <p className={`note ${promo ? '' : 'err'}`}>{promoMsg}</p>}
              <dl className="sum">
                <dt>Subtotal</dt><dd>{money(price.subtotal)}</dd>
                {price.discount > 0 && <><dt>Discount</dt><dd>−{money(price.discount)}</dd></>}
                <dt>Shipping</dt><dd>{price.shipping ? money(price.shipping) : 'Free'}</dd>
                <dt>Total</dt><dd><strong>{money(price.total)}</strong></dd>
              </dl>
              {MODE !== 'live' && <label>Email for order updates<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>}
              {error && <p className="note err">{error}</p>}
              {MODE === 'live' && !user
                ? <button type="button" className="btn" onClick={onAuth}>Sign in to place order</button>
                : <button className="btn" disabled={busy}>{busy ? 'Placing order…' : `Place order · ${money(price.total)}`}</button>}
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
  const [view, setView] = useState(null)
  const [toast, setToast] = useState('')
  const [user, setUser] = useState(() => api.user())
  const [authOpen, setAuthOpen] = useState(false)
  const [saved, setSaved] = useStored('orestes_saved', [])
  const [dark, setDark] = useStored('orestes_dark', matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2200)
    return () => clearTimeout(t)
  }, [toast])
  const wish = { has: (id) => saved.includes(id), toggle: (id) => setSaved((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) }
  const onAdd = (p, n = 1) => { cart.add(p, n); setToast(`${n > 1 ? `${n} × ` : ''}${p.name} added to cart`) }
  const closeView = useCallback(() => setView(null), [])
  return (
    <>
      <header className="top">
        <a className="logo" href="#shop">Orestes</a>
        <nav>
          {[['shop', 'Shop'], ['orders', 'Orders'], ['status', 'Status']].map(([k, l]) => <a key={k} href={`#${k}`} aria-current={page === k ? 'page' : undefined}>{l}</a>)}
        </nav>
        <button className="iconbtn" onClick={() => setDark((d) => !d)} aria-label="Toggle dark mode">{dark ? '☀' : '☾'}</button>
        {MODE === 'live' && (user
          ? <button className="iconbtn wide" onClick={() => { api.logout(); setUser(null) }} title="Sign out">{user.email.split('@')[0]} · Sign out</button>
          : <button className="iconbtn wide" onClick={() => setAuthOpen(true)}>Sign in</button>)}
        <button className="cartbtn" onClick={() => setOpen(true)}>Cart <b>{cart.count}</b></button>
      </header>
      <main>
        {page === 'orders' ? <Orders /> : page === 'status' ? <Status /> : <Shop onAdd={onAdd} wish={wish} onOpen={setView} />}
      </main>
      {MODE === 'mock' && <p className="foot">Demo data: products and orders are stored in this browser. Set VITE_API_MODE=live to use the gateway.</p>}
      {view && <ProductModal p={view} onClose={closeView} onAdd={onAdd} wish={wish} />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onDone={(u) => { setUser(u); setAuthOpen(false) }} />}
      <CartDrawer cart={cart} open={open} onClose={() => setOpen(false)} user={user} onAuth={() => { setOpen(false); setAuthOpen(true) }} />
      <div className="toast" role="status" data-show={!!toast}>{toast}</div>
    </>
  )
}