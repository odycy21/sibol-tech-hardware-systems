"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, configured } from "@/lib/supabase";
import { brand } from "@/brand.config";

type P = { id: string; name: string; category: string; unit: string; price: number; stock: number; reorder_level: number };
type M = { id: string; created_at: string; type: string; qty: number; note: string | null; unit_price: number | null; products: { name: string; unit: string } | null };

const money = (n: number) => brand.currency + Number(n).toLocaleString(brand.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const when = (t: string) => new Date(t).toLocaleString(brand.locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const TABS = [["home", "Today", "📊"], ["sell", "Sell", "🛒"], ["prod", "Products", "📦"], ["in", "Stock in", "➕"], ["log", "History", "🕘"]] as const;
type Tab = (typeof TABS)[number][0];

// ---- Sales chart (daily / weekly / monthly) ----
const N = { day: 14, week: 8, month: 12 } as const;
type Range = keyof typeof N;
type Point = { key: string; label: string; total: number };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function buckets(r: Range) {
  const out: { key: string; label: string }[] = [];
  const now = new Date();
  for (let i = N[r] - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (r === "day") d.setDate(d.getDate() - i);
    if (r === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * i); // weeks start Monday
    if (r === "month") { d.setDate(1); d.setMonth(d.getMonth() - i); }
    const label = r === "day" ? String(d.getDate()) : d.toLocaleDateString(brand.locale, r === "month" ? { month: "short" } : { month: "short", day: "numeric" });
    out.push({ key: ymd(d), label });
  }
  return out;
}

function SalesChart({ range, setRange, data }: { range: Range; setRange: (r: Range) => void; data: Point[] }) {
  const max = Math.max(1, ...data.map(d => d.total));
  const sum = data.reduce((a, d) => a + d.total, 0);
  const best = data.reduce((a, d) => (d.total > a.total ? d : a), data[0] || { key: "", label: "-", total: 0 });
  const names = { day: "Daily", week: "Weekly", month: "Monthly" } as const;
  return (
    <div className="card pad">
      <div className="seg" role="group" aria-label="Chart period">
        {(Object.keys(N) as Range[]).map(r => (
          <button key={r} className={r === range ? "on" : ""} aria-pressed={r === range} onClick={() => setRange(r)}>{names[r]}</button>
        ))}
      </div>
      <p className="chart-sum">Total: <b>{money(sum)}</b>{sum > 0 && <> · Best: <b>{best.label}</b> ({money(best.total)})</>}</p>
      <div className="bars" role="img" aria-label={`${names[range]} sales. Total ${money(sum)}`}>
        {data.map(d => (
          <div className="bar" key={d.key} title={`${d.label}: ${money(d.total)}`}>
            <div className="fill"><i style={{ height: `${(d.total / max) * 100}%` }} /></div>
            <small>{d.label}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

function Header({ onMenu, open }: { onMenu?: () => void; open?: boolean }) {
  return (
    <header>
      {onMenu && (
        <button className="menu-btn" onClick={onMenu} aria-label={open ? "Hide menu" : "Show menu"} aria-expanded={!!open} aria-controls="sidebar">
          <span aria-hidden="true">{open ? "✕" : "☰"}</span>
        </button>
      )}
      <img src={brand.logo} alt="" />
      <div className="ttl"><h1>{brand.name}</h1><p>{brand.tagline}</p></div>
    </header>
  );
}

function Status({ p }: { p: P }) {
  if (p.stock <= 0) return <span className="tag out">Out of stock</span>;
  if (p.stock <= p.reorder_level) return <span className="tag low">Low</span>;
  return <span className="tag ok">OK</span>;
}

function Login() {
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    if (error) setErr(error.message); setBusy(false);
  }
  return (
    <form className="login card pad" onSubmit={submit}>
      <h2 style={{ marginTop: 0 }}>Sign in</h2>
      <label htmlFor="em">Email</label><input id="em" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
      <label htmlFor="pw">Password</label><input id="pw" type="password" value={pw} onChange={e => setPw(e.target.value)} required />
      {err && <p style={{ color: "var(--out)" }}>{err}</p>}
      <button className="wide" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

function Main({ onOut }: { onOut: () => void }) {
  const [tab, setTab] = useState<Tab>("home");
  const [open, setOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1024);
  const isWide = () => window.innerWidth >= 1024;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !isWide()) setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const [prods, setProds] = useState<P[]>([]); const [moves, setMoves] = useState<M[]>([]);
  const [msg, setMsg] = useState(""); const [q, setQ] = useState(""); const [cart, setCart] = useState<Record<string, number>>({});
  const [nf, setNf] = useState({ name: "", category: "", unit: "pc", price: "", stock: "", reorder_level: String(brand.defaultMinStock) });
  const [inf, setInf] = useState({ id: "", qty: "", note: "" });
  const [edit, setEdit] = useState<{ id: string; price: string; re: string } | null>(null);
  const [range, setRange] = useState<Range>("day");
  const [series, setSeries] = useState<Point[]>([]);
  const [inq, setInq] = useState("");
  const qtyRef = useRef<HTMLInputElement>(null);
  const pickItem = (id: string) => { setInf(f => ({ ...f, id })); setTimeout(() => qtyRef.current?.focus(), 50); };

  const toast = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2600); };
  const load = useCallback(async () => {
    const a = await supabase.from("products").select("*").order("name");
    const b = await supabase.from("movements").select("*, products(name,unit)").order("created_at", { ascending: false }).limit(300);
    if (a.error || b.error) { toast((a.error || b.error)!.message); return; }
    setProds(a.data as P[]); setMoves(b.data as unknown as M[]);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let live = true;
    supabase.rpc("sales_by_period", { p: range, n: N[range] }).then(({ data, error }) => {
      if (!live) return;
      if (error) { toast(error.message); return; }
      const got = new Map((data as { bucket: string; total: number }[]).map(r => [r.bucket, Number(r.total)]));
      setSeries(buckets(range).map(b => ({ ...b, total: got.get(b.key) || 0 })));
    });
    return () => { live = false; };
  }, [range, moves[0]?.id]);

  const find = (s: string) => prods.filter(p => !s || (p.name + p.category).toLowerCase().includes(s.toLowerCase()));
  const low = prods.filter(p => p.stock <= p.reorder_level);
  const day = new Date().toDateString();
  const todays = moves.filter(m => m.type === "sale" && new Date(m.created_at).toDateString() === day);
  const sales = todays.reduce((a, m) => a - m.qty * (m.unit_price || 0), 0);
  const value = prods.reduce((a, p) => a + p.stock * p.price, 0);
  const ids = Object.keys(cart);
  const sel = prods.find(p => p.id === inf.id);
  const cartTotal = ids.reduce((a, id) => a + (prods.find(p => p.id === id)?.price || 0) * cart[id], 0);

  const add = (p: P) => { const c = (cart[p.id] || 0) + 1; if (c > p.stock) return toast(`Only ${p.stock} ${p.unit} in stock`); setCart({ ...cart, [p.id]: c }); };
  const dec = (id: string) => { const c = { ...cart }; c[id]--; if (c[id] <= 0) delete c[id]; setCart(c); };

  async function sell() {
    const { error } = await supabase.rpc("record_sale", { items: ids.map(id => ({ product_id: id, qty: cart[id] })) });
    if (error) return toast(error.message);
    toast("Sale recorded: " + money(cartTotal)); setCart({}); load();
  }
  async function addProd() {
    if (!nf.name.trim()) return toast("Enter the item name first");
    const { error } = await supabase.from("products").insert({ name: nf.name.trim(), category: nf.category.trim() || "General", unit: nf.unit.trim() || "pc", price: +nf.price || 0, stock: +nf.stock || 0, reorder_level: +nf.reorder_level || 0 });
    if (error) return toast(error.message);
    setNf({ ...nf, name: "", category: "", price: "", stock: "" }); toast("Product saved"); load();
  }
  async function saveEdit() {
    if (!edit) return;
    const { error } = await supabase.from("products").update({ price: +edit.price || 0, reorder_level: +edit.re || 0 }).eq("id", edit.id);
    if (error) return toast(error.message);
    setEdit(null); toast("Product updated"); load();
  }
  async function del(p: P) {
    if (!window.confirm(`Delete ${p.name}? Its history will be deleted too.`)) return;
    const { error } = await supabase.from("products").delete().eq("id", p.id);
    if (error) return toast(error.message); load();
  }
  async function stockIn() {
    if (!inf.id || !(+inf.qty > 0)) return toast("Choose an item and enter how many were received");
    const { error } = await supabase.rpc("stock_in", { pid: inf.id, amount: +inf.qty, note: inf.note || null });
    if (error) return toast(error.message);
    setInf({ id: "", qty: "", note: "" }); setInq(""); toast("Stock updated"); load();
  }

  return (
    <>
      <Header onMenu={() => setOpen(o => !o)} open={open} />
      <aside id="sidebar" className={"side" + (open ? " open" : "")} aria-label="Main menu" aria-hidden={!open}>
        <nav>{TABS.map(([k, label, icon]) => (
          <button key={k} tabIndex={open ? 0 : -1} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined}
            onClick={() => { setTab(k); setQ(""); if (!isWide()) setOpen(false); }}><span aria-hidden="true">{icon}</span>{label}</button>
        ))}</nav>
        <button className="alt out-btn" tabIndex={open ? 0 : -1} onClick={onOut}>Sign out</button>
      </aside>
      <div className={"scrim" + (open ? " show" : "")} onClick={() => setOpen(false)} aria-hidden="true" />
      <div className={"content" + (open ? " shifted" : "")}>
      <main>
        {tab === "home" && (<>
          <div className="grid">
            <div className="stat hot"><div className="num">{money(sales)}</div><span>Sales today</span></div>
            <div className="stat"><div className="num">{todays.length}</div><span>Items sold today</span></div>
            <div className="stat"><div className="num">{low.length}</div><span>Items to reorder</span></div>
            <div className="stat"><div className="num">{money(value)}</div><span>Stock value</span></div>
          </div>
          <h2>Sales</h2>
          <SalesChart range={range} setRange={setRange} data={series} />
          <h2>Running low</h2>
          <div className="card">{low.length ? low.map(p => (
            <div className="row" key={p.id}><div className="l"><b>{p.name}</b><small>{p.stock} {p.unit} left</small></div><Status p={p} /></div>
          )) : <div className="empty">Everything is well stocked.</div>}</div>
        </>)}

        {tab === "sell" && (<>
          <h2 style={{ marginTop: 0 }}>New sale</h2>
          <input placeholder="Search item to sell" aria-label="Search item" value={q} onChange={e => setQ(e.target.value)} />
          <div className="card" style={{ marginTop: 10 }}>{find(q).slice(0, q ? 20 : 8).map(p => (
            <div className="row" key={p.id}><div className="l"><b>{p.name}</b><small>{money(p.price)} per {p.unit} · {p.stock} in stock</small></div>
              <button className="sm" disabled={p.stock <= 0} onClick={() => add(p)}>Add</button></div>
          ))}</div>
          <h2>Current sale</h2>
          <div className="card">{ids.length ? (<>
            {ids.map(id => { const p = prods.find(x => x.id === id)!; return (
              <div className="row" key={id}><div className="l"><b>{p.name}</b><small>{money(p.price * cart[id])}</small></div>
                <div className="qty"><button className="alt sm" onClick={() => dec(id)} aria-label="Less">−</button><b>{cart[id]}</b><button className="alt sm" onClick={() => add(p)} aria-label="More">+</button></div></div>); })}
            <div className="total"><span>Total</span><span className="num">{money(cartTotal)}</span></div>
            <div className="pad" style={{ paddingTop: 0 }}><button className="wide" style={{ marginTop: 0 }} onClick={sell}>Complete sale</button></div>
          </>) : <div className="empty">Tap Add on an item to start a sale.</div>}</div>
        </>)}

        {tab === "prod" && (<>
          <h2 style={{ marginTop: 0 }}>Products</h2>
          <input placeholder="Search products" aria-label="Search products" value={q} onChange={e => setQ(e.target.value)} />
          <div className="card" style={{ marginTop: 10 }}>{find(q).map(p => (
            <div key={p.id}>
              <div className="row"><div className="l"><b>{p.name}</b><small>{p.category} · {money(p.price)} per {p.unit} · {p.stock} in stock</small></div><Status p={p} />
                <button className="alt sm" onClick={() => setEdit({ id: p.id, price: String(p.price), re: String(p.reorder_level) })}>Edit</button>
                <button className="alt sm" onClick={() => del(p)}>Delete</button></div>
              {edit?.id === p.id && (<div className="pad" style={{ borderBottom: "1px solid var(--line)" }}><div className="f2">
                <div><label>Price</label><input type="number" value={edit.price} onChange={e => setEdit({ ...edit, price: e.target.value })} /></div>
                <div><label>Warn at or below</label><input type="number" value={edit.re} onChange={e => setEdit({ ...edit, re: e.target.value })} /></div></div>
                <button className="sm" style={{ marginTop: 10 }} onClick={saveEdit}>Save changes</button></div>)}
            </div>
          ))}{!prods.length && <div className="empty">No products yet. Add your first item below.</div>}</div>
          <h2>Add a product</h2>
          <div className="card pad">
            <label>Item name</label><input value={nf.name} onChange={e => setNf({ ...nf, name: e.target.value })} />
            <div className="f2"><div><label>Category</label><input value={nf.category} onChange={e => setNf({ ...nf, category: e.target.value })} /></div>
              <div><label>Unit</label><input value={nf.unit} onChange={e => setNf({ ...nf, unit: e.target.value })} /></div>
              <div><label>Price</label><input type="number" value={nf.price} onChange={e => setNf({ ...nf, price: e.target.value })} /></div>
              <div><label>Stock now</label><input type="number" value={nf.stock} onChange={e => setNf({ ...nf, stock: e.target.value })} /></div></div>
            <label>Warn me when stock is at or below</label><input type="number" value={nf.reorder_level} onChange={e => setNf({ ...nf, reorder_level: e.target.value })} />
            <button className="wide" onClick={addProd}>Save product</button>
          </div>
        </>)}

        {tab === "in" && (<>
          <h2 style={{ marginTop: 0 }}>Needs restocking{low.length ? ` (${low.length})` : ""}</h2>
          <div className="card scroll">{low.length ? [...low].sort((a, b) => a.stock - b.stock).map(p => (
            <div className={"row " + (p.stock <= 0 ? "is-out" : "is-low") + (inf.id === p.id ? " sel" : "")} key={p.id}>
              <div className="l"><b>{p.name}</b><small>{p.stock} {p.unit} left · minimum {p.reorder_level}</small></div>
              <Status p={p} />
              <button className="sm" onClick={() => pickItem(p.id)}>Restock</button>
            </div>
          )) : <div className="empty">Nothing is running low.</div>}</div>

          <h2>Find an item</h2>
          <input type="search" placeholder="Search item to restock" aria-label="Search item to restock" value={inq} onChange={e => setInq(e.target.value)} autoComplete="off" />
          <div className="card" style={{ marginTop: 10 }}>{find(inq).slice(0, inq ? 20 : 8).map(p => (
            <div className={"row" + (inf.id === p.id ? " sel" : "")} key={p.id}>
              <div className="l"><b>{p.name}</b><small>{p.category} · {p.stock} {p.unit} in stock</small></div>
              <button className="sm" onClick={() => pickItem(p.id)}>{inf.id === p.id ? "Selected" : "Select"}</button>
            </div>
          ))}{!find(inq).length && <div className="empty">No matching item. Check the spelling.</div>}</div>

          <h2>Restock</h2>
          <div className="card pad">
            {sel ? <><b>{sel.name}</b><div className="muted">Now {sel.stock} {sel.unit} · minimum {sel.reorder_level}</div></> : <span className="muted">Select an item above to restock it.</span>}
            <div className="f2"><div><label htmlFor="in-q">Quantity received</label><input id="in-q" ref={qtyRef} type="number" inputMode="decimal" min="0" value={inf.qty} onChange={e => setInf({ ...inf, qty: e.target.value })} /></div>
              <div><label htmlFor="in-s">Supplier (optional)</label><input id="in-s" value={inf.note} onChange={e => setInf({ ...inf, note: e.target.value })} /></div></div>
            <button className="wide" disabled={!sel} onClick={stockIn}>Add to stock</button>
          </div>
        </>)}

        {tab === "log" && (<>
          <h2 style={{ marginTop: 0 }}>History</h2>
          <div className="card">{moves.length ? moves.map(m => (
            <div className="row" key={m.id}><div className="l"><b>{m.type === "sale" ? "Sold" : m.type === "in" ? "Stock in" : "Adjusted"} · {m.products?.name ?? "Deleted item"}</b>
              <small>{m.qty > 0 ? "+" : ""}{m.qty} {m.products?.unit}{m.type === "sale" ? " · " + money(-m.qty * (m.unit_price || 0)) : ""}{m.note ? " · " + m.note : ""}</small></div><small>{when(m.created_at)}</small></div>
          )) : <div className="empty">Nothing recorded yet.</div>}</div>
        </>)}
      </main>
      </div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </>
  );
}

export default function App() {
  const [ready, setReady] = useState(false); const [signed, setSigned] = useState(false);
  useEffect(() => {
    if (!configured) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSigned(!!data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSigned(!!s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!ready) return null;
  if (!configured) return (<><Header /><main><div className="card pad"><h2 style={{ marginTop: 0 }}>Setup needed</h2>
    <p>Copy <code>.env.example</code> to <code>.env.local</code> and add your Supabase URL and anon key, then restart. See README.md.</p></div></main></>);
  if (!signed) return (<><Header /><Login /></>);
  return <Main onOut={() => supabase.auth.signOut()} />;
}
