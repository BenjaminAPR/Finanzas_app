'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon, Meter, Sheet } from '@/components/ui';
import { clp } from '@/lib/format';
import { giftSummary, type Gift } from '@/lib/gifts';
import { supabase } from '@/lib/supabase';

const digits = (s: string) => s.replace(/\D/g, '');
const money = (s: string) => (s ? clp(Number(s)) : '');

async function fetchGifts() {
  const [gifts, budget] = await Promise.all([
    supabase.from('gifts').select('id, person, gift, amount, bought, created_at'),
    supabase.from('gift_budgets').select('amount').maybeSingle(),
  ]);
  if (gifts.error || budget.error) return null;
  return { gifts: gifts.data as Gift[], budget: Number(budget.data?.amount ?? 0) };
}

function BudgetForm({ budget, onSaved, onClose }: { budget: number; onSaved: () => Promise<void>; onClose: () => void }) {
  const [amount, setAmount] = useState(budget ? String(Math.round(budget)) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const { data: { user } } = await supabase.auth.getUser();
    const { error: saveError } = user
      ? await supabase.from('gift_budgets').upsert({ user_id: user.id, amount: Number(amount) }, { onConflict: 'user_id' })
      : { error: true };
    if (saveError) { setSaving(false); setError('No se pudo guardar.'); return; }
    await onSaved();
    onClose();
  }

  return (
    <Sheet title="Presupuesto para regalos" onClose={onClose}>
      <form className="form-stack" onSubmit={e => void submit(e)}>
        <label className="input-label" htmlFor="gb-amount">Cuánto quieres gastar en total</label>
        <input id="gb-amount" className="amount-input" inputMode="numeric" autoFocus placeholder="$0" value={money(amount)} onChange={e => setAmount(digits(e.target.value))} />
        {error && <div className="notice danger" role="alert">{error}</div>}
        <button className="btn-primary btn-block" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
      </form>
    </Sheet>
  );
}

function GiftForm({ gift, startBought, suggested, onSaved, onClose }: {
  gift: Gift;
  startBought: boolean;
  suggested: number | null;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [person, setPerson] = useState(gift.person);
  const [what, setWhat] = useState(gift.gift ?? '');
  const [amount, setAmount] = useState(gift.amount === null ? '' : String(Math.round(Number(gift.amount))));
  const [bought, setBought] = useState(startBought);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!person.trim()) { setError('Escribe para quién es.'); return; }
    if (bought && !amount) { setError('Escribe cuánto te salió.'); return; }
    setSaving(true);
    setError(null);
    const { error: saveError } = await supabase.from('gifts')
      .update({ person: person.trim(), gift: what.trim() || null, amount: amount ? Number(amount) : null, bought })
      .eq('id', gift.id);
    if (saveError) { setSaving(false); setError('No se pudo guardar.'); return; }
    await onSaved();
    onClose();
  }

  async function remove() {
    if (!window.confirm(`¿Quitar a ${gift.person} de la lista?`)) return;
    const { error: deleteError } = await supabase.from('gifts').delete().eq('id', gift.id);
    if (deleteError) { setError('No se pudo quitar.'); return; }
    await onSaved();
    onClose();
  }

  return (
    <Sheet title={`Regalo para ${gift.person}`} onClose={onClose}>
      <form className="form-stack" onSubmit={e => void submit(e)}>
        <div className="segmented" role="group" aria-label="Estado del regalo">
          <button type="button" className={bought ? '' : 'active'} aria-pressed={!bought} onClick={() => setBought(false)}>Pendiente</button>
          <button type="button" className={bought ? 'active' : ''} aria-pressed={bought} onClick={() => setBought(true)}>Comprado</button>
        </div>
        <label className="input-label" htmlFor="g-amount">{bought ? 'Cuánto te salió' : 'Cuánto piensas gastar (opcional)'}</label>
        <input id="g-amount" className="amount-input" inputMode="numeric" autoFocus placeholder="$0" value={money(amount)} onChange={e => setAmount(digits(e.target.value))} />
        {suggested !== null && <p className="text-muted">Te alcanza para {clp(suggested)} en este regalo.</p>}
        <div className="input-group">
          <label className="input-label" htmlFor="g-what">Qué es (opcional)</label>
          <input id="g-what" className="input-field" value={what} onChange={e => setWhat(e.target.value)} placeholder="Ej. Un libro" />
        </div>
        <div className="input-group">
          <label className="input-label" htmlFor="g-person">Para quién</label>
          <input id="g-person" className="input-field" value={person} onChange={e => setPerson(e.target.value)} />
        </div>
        {error && <div className="notice danger" role="alert">{error}</div>}
        <button className="btn-primary btn-block" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="btn-danger btn-block" onClick={() => void remove()}>Quitar de la lista</button>
      </form>
    </Sheet>
  );
}

export default function GiftsPage() {
  const [state, setState] = useState<{ gifts: Gift[]; budget: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState(false);
  const [editing, setEditing] = useState<{ gift: Gift; bought: boolean } | null>(null);
  const [editingBudget, setEditingBudget] = useState(false);

  const load = useCallback(async () => {
    const next = await fetchGifts();
    setFailed(!next);
    if (next) setState(next);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchGifts().then(next => {
      if (!active) return;
      setFailed(!next);
      if (next) setState(next);
    });
    return () => { active = false; };
  }, []);

  const closeGift = useCallback(() => setEditing(null), []);
  const closeBudget = useCallback(() => setEditingBudget(false), []);

  async function add(e: FormEvent) {
    e.preventDefault();
    const person = name.trim();
    if (!person || adding) return;
    setAdding(true);
    const { error } = await supabase.from('gifts').insert({ person });
    setAddError(!!error);
    if (!error) { setName(''); await load(); }
    setAdding(false);
  }

  if (!state) {
    return failed ? (
      <div className="page">
        <div className="notice danger" role="alert"><Icon name="alert" size={18} /><div>No se pudo cargar tu lista de regalos.</div></div>
        <button className="btn-secondary" onClick={() => void load()}>Reintentar</button>
      </div>
    ) : (
      <div className="skeleton" aria-label="Cargando"><div style={{ height: 190 }} /><div style={{ height: 240 }} /></div>
    );
  }

  const { gifts, budget } = state;
  const s = giftSummary(gifts, budget);
  const over = s.left < 0;
  const overPlanned = !over && s.left < s.reserved;
  // Para un pendiente: lo que queda después de apartar lo pensado para los demás.
  const suggestedFor = (g: Gift) => {
    if (g.bought || !budget) return null;
    if (g.amount === null) return s.perGift;
    return Math.max(0, Math.floor((s.left - s.reserved + Number(g.amount)) / (s.open + 1)));
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">Regalos</h1>
        {budget > 0 && <button className="btn-secondary btn-small" onClick={() => setEditingBudget(true)}>Cambiar presupuesto</button>}
      </div>

      {failed && <div className="notice danger" role="alert"><Icon name="alert" size={18} /><span>No se pudo actualizar la lista. Puede que veas datos anteriores.</span></div>}

      {budget > 0 ? (
        <section className={`card hero ${over ? 'short' : ''}`} aria-label="Presupuesto de regalos">
          <div className="hero-label">{over ? 'Te pasaste del presupuesto por' : 'Te quedan para regalos'}</div>
          <div className="hero-value">{clp(Math.abs(s.left))}</div>
          <div className="hero-sub">
            {s.pending.length === 0
              ? gifts.length ? 'Ya tienes todos los regalos' : 'Agrega a quién le vas a regalar'
              : s.perGift === 0
                ? `No queda presupuesto para ${s.open === 1 ? 'el que falta' : `los ${s.open} que faltan`}`
                : s.perGift !== null
                ? `Hasta ${clp(s.perGift)} para ${s.open === 1 ? 'el que falta' : `cada uno de los ${s.open} que faltan`}${s.reserved > 0 ? ' por definir' : ''}`
                : `${clp(s.reserved)} ya pensados para los que faltan`}
          </div>
          <Meter value={s.spent} max={budget} />
          <div className="hero-foot"><span>{clp(s.spent)} gastados de {clp(budget)}</span><span>{s.bought.length} de {gifts.length} listos</span></div>
        </section>
      ) : (
        <section className="card">
          <h2 className="h3">Llevas {clp(s.spent)} en regalos</h2>
          <p className="text-muted" style={{ margin: '0.3rem 0 0.9rem' }}>Pon un presupuesto para ver cuánto te alcanza por regalo.</p>
          <button className="btn-primary" onClick={() => setEditingBudget(true)}>Poner presupuesto</button>
        </section>
      )}

      {budget > 0 && overPlanned && (
        <div className="notice"><Icon name="alert" size={18} /><span>Lo que piensas gastar supera lo que queda por {clp(s.reserved - s.left)}.</span></div>
      )}

      <section className="card">
        <div className="card-head"><h2 className="h3">Por regalar</h2><span className="text-muted">{s.pending.length}</span></div>
        <form className="gift-add" onSubmit={e => void add(e)}>
          <input className="input-field" aria-label="Nombre de la persona" placeholder="Nombre" value={name} onChange={e => setName(e.target.value)} />
          <button className="btn-primary" disabled={adding || !name.trim()}><Icon name="plus" size={18} />Agregar</button>
        </form>
        {addError && <div className="notice danger" role="alert" style={{ marginTop: '0.6rem' }}>No se pudo agregar. Inténtalo de nuevo.</div>}
        <div className="list">
          {s.pending.map(g => (
            <div key={g.id} className="row">
              <button className="gift-open" onClick={() => setEditing({ gift: g, bought: false })}>
                <span className="row-main">
                  <span className="row-title" style={{ display: 'block' }}>{g.person}</span>
                  <span className="row-sub" style={{ display: 'block' }}>{g.gift ?? 'Sin regalo elegido'}</span>
                </span>
                {(g.amount !== null || (budget > 0 && s.perGift !== null)) && (
                  <span className="row-end">{clp(Number(g.amount ?? s.perGift))}<small>{g.amount !== null ? 'pensado' : 'te alcanza'}</small></span>
                )}
              </button>
              <button className="btn-secondary btn-small" onClick={() => setEditing({ gift: g, bought: true })} aria-label={`Marcar comprado el regalo de ${g.person}`}><Icon name="check" size={15} />Listo</button>
            </div>
          ))}
        </div>
      </section>

      {s.bought.length > 0 && (
        <section className="card">
          <div className="card-head"><h2 className="h3">Comprados</h2><span className="num">{clp(s.spent)}</span></div>
          <div className="list">
            {s.bought.map(g => (
              <button key={g.id} className="row" onClick={() => setEditing({ gift: g, bought: true })}>
                <span className="row-main">
                  <span className="row-title" style={{ display: 'block' }}>{g.person}</span>
                  <span className="row-sub" style={{ display: 'block' }}>{g.gift ?? 'Sin detalle'}</span>
                </span>
                <span className="row-end">{clp(Number(g.amount))}{budget > 0 && <small>{Math.round((Number(g.amount) / budget) * 100)}% del total</small>}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {editing && <GiftForm gift={editing.gift} startBought={editing.bought} suggested={suggestedFor(editing.gift)} onSaved={load} onClose={closeGift} />}
      {editingBudget && <BudgetForm budget={budget} onSaved={load} onClose={closeBudget} />}
    </div>
  );
}
