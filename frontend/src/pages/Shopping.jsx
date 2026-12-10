import { useCallback, useEffect, useRef, useState } from 'react';
import { Pencil, ReceiptText, ShoppingBasket, Trash2, Wallet, X } from 'lucide-react';
import { Topbar } from '../components/Layout';
import { Avatar, ErrorBox, Loader, useApi, useToast } from '../components/ui';
import { del, patch, post } from '../lib/api';
import { dayTitle, firstName, money, startOfDay, startOfWeek, time, timeAgo } from '../lib/format';
import { locale, t } from '../lib/i18n';
import '../styles/tasks.css';
import '../styles/shopping.css';

// One tap adds these; the ones already on the list are hidden
const QUICK = ['Milk', 'Bread', 'Eggs', 'Fruit', 'Vegetables', 'Coffee', 'Toilet paper', 'Washing powder'];

/** "1 250,50" / "1250.5" / "" → number, null (empty) or NaN (not a price) */
function parsePrice(v) {
  const s = String(v ?? '').replace(/[\s ₸]/g, '').replace(',', '.');
  if (!s) return null;
  return /^\d+(\.\d{0,2})?$/.test(s) ? Number(s) : NaN;
}

/** Where the current budget period starts: Monday or the 1st of the month */
function periodStart(period) {
  if (period === 'week') return startOfWeek();
  const d = startOfDay();
  d.setDate(1);
  return d;
}

/** The family's shared shopping list: anyone adds, anyone ticks off what they bought and what it cost. */
export default function Shopping() {
  const { data, error, loading, reload, setData } = useApi('/shopping');
  const [form, setForm] = useState({ title: '', note: '', price: '' });
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showBought, setShowBought] = useState(true);
  const [toast, showToast] = useToast();
  const titleRef = useRef(null);

  // Someone else may have shopped meanwhile: refresh when coming back to the tab
  useEffect(() => {
    const onFocus = () => reload();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [reload]);

  const run = useCallback(async (fn) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err);
      reload();
    }
  }, [reload]);

  const formPrice = parsePrice(form.price);
  const priceInvalid = Number.isNaN(formPrice);

  async function add(title, note = '', price = null) {
    const clean = title.trim();
    if (!clean) return;
    setBusy(true);
    await run(async () => {
      const r = await post('/shopping', { title: clean, ...(note.trim() ? { note: note.trim() } : {}), ...(price != null ? { price } : {}) });
      setData((d) => ({ ...d, items: r.duplicate ? d.items.map((i) => (i.id === r.item.id ? r.item : i)) : [r.item, ...d.items] }));
      if (r.duplicate) showToast(t('“{title}” is already on the list', { title: r.item.title }));
    });
    setBusy(false);
  }

  async function submit(e) {
    e.preventDefault();
    if (priceInvalid) return;
    await add(form.title, form.note, formPrice);
    setForm({ title: '', note: '', price: '' });
    titleRef.current?.focus();
  }

  const toggle = (item) => run(async () => {
    // show it moving straight away; the server answer fills in who bought it and when
    setData((d) => moveItem(d, { ...item, done: !item.done, doneAt: item.done ? null : new Date().toISOString() }));
    const r = await patch(`/shopping/${item.id}`, { done: !item.done });
    setData((d) => moveItem(d, r.item));
  });

  const setPrice = (item, price) => run(async () => {
    setData((d) => moveItem(d, { ...item, price }));
    const r = await patch(`/shopping/${item.id}`, { price });
    setData((d) => moveItem(d, r.item));
  });

  const remove = (item) => run(async () => {
    setData((d) => ({
      ...d,
      items: d.items.filter((i) => i.id !== item.id),
      bought: d.bought.filter((i) => i.id !== item.id),
      spent: (d.spent || []).filter((s) => s.id !== item.id),
    }));
    await del(`/shopping/${item.id}`);
  });

  const clearBought = () => run(async () => {
    const r = await post('/shopping/clear-bought');
    setData((d) => ({ ...d, bought: [] }));
    showToast(t('Bought items cleared: {n}', { n: r.removed }));
  });

  const saveBudget = (budget) => run(async () => {
    const r = await patch('/shopping/budget', budget);
    setData((d) => ({ ...d, budget: r.budget }));
    showToast(r.budget.amount == null ? t('Budget removed') : t('Budget saved'));
  });

  const items = data?.items || [];
  const bought = data?.bought || [];
  const onList = new Set(items.map((i) => i.title.toLowerCase()));
  const quick = QUICK.map((q) => t(q)).filter((q) => !onList.has(q.toLowerCase()));
  const days = groupByDay(bought);

  return (
    <>
      <Topbar crumb="Shopping" />

      <div className="tasks-toolbar">
        <h1>{t('Shopping list')}</h1>
        {data && <span className="shop-count">{items.length ? t('To buy: {n}', { n: items.length }) : t('All bought')}</span>}
      </div>

      {data && <BudgetCard budget={data.budget || { amount: null, period: 'month' }} spent={data.spent || []} bought={bought} onSave={saveBudget} />}

      <section className="dash-panel shop-panel">
        <form className="shop-add" onSubmit={submit}>
          <div className="task-field shop-add-title">
            <label htmlFor="shop-title" className="hs-visually-hidden">{t('Item')}</label>
            <input id="shop-title" ref={titleRef} type="text" placeholder={t('Add an item, e.g. Oat milk')} maxLength={80} autoComplete="off"
              value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="task-field shop-add-note">
            <label htmlFor="shop-note" className="hs-visually-hidden">{t('Amount or note')}</label>
            <input id="shop-note" type="text" placeholder={t('Amount (optional)')} maxLength={40} autoComplete="off"
              value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          <div className={`task-field shop-add-price ${priceInvalid ? 'invalid' : ''}`}>
            <label htmlFor="shop-price" className="hs-visually-hidden">{t('Price')}</label>
            <input id="shop-price" type="text" inputMode="decimal" placeholder={t('Price, ₸')} maxLength={14} autoComplete="off"
              aria-invalid={priceInvalid || undefined} title={priceInvalid ? t('Enter a price in numbers, e.g. 1250') : undefined}
              value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </div>
          <button type="submit" className="dash-button" disabled={busy || !form.title.trim() || priceInvalid}>{t('Add')}</button>
        </form>

        {quick.length > 0 && (
          <div className="shop-quick" aria-label={t('Quick add')}>
            {quick.map((q) => (
              <button key={q} type="button" className="shop-chip" onClick={() => add(q)} disabled={busy}>+ {q}</button>
            ))}
          </div>
        )}

        <ErrorBox error={error || actionError} />
        {loading && !data && <Loader />}

        {data && items.length === 0 && (
          <div className="shop-empty">
            <ShoppingBasket size={28} strokeWidth={1.5} />
            <p><strong>{t('Nothing to buy right now.')}</strong>{' '}{t('Add what runs out, and whoever goes shopping next will see it.')}</p>
          </div>
        )}

        <ul className="shop-list">
          {items.map((i) => (
            <ShopItem key={i.id} item={i} onToggle={toggle} onRemove={remove} onPrice={setPrice} />
          ))}
        </ul>
      </section>

      {bought.length > 0 && (
        <section className="dash-panel shop-panel shop-bought">
          <div className="shop-bought-head">
            <button type="button" className="shop-bought-toggle" aria-expanded={showBought} onClick={() => setShowBought((s) => !s)}>{t('Bought')}{' '}<span>{bought.length}</span>
            </button>
            <button type="button" className="shop-clear" onClick={clearBought} title={t('Hides them from the list; their prices stay in the budget')}>
              <Trash2 size={14} />{' '}{t('Clear bought')}
            </button>
          </div>
          {showBought && days.map((day) => <Receipt key={day.key} day={day} onToggle={toggle} onRemove={remove} onPrice={setPrice} />)}
        </section>
      )}
      {toast}
    </>
  );
}

/** One shopping day, shown like a receipt: what was bought, for how much, and the total. */
function Receipt({ day, onToggle, onRemove, onPrice }) {
  const priced = day.items.filter((i) => i.price != null);
  const total = priced.reduce((s, i) => s + i.price, 0);
  const unpriced = day.items.length - priced.length;
  return (
    <article className="shop-receipt" aria-label={t('Receipt for {day}', { day: dayTitle(day.date) })}>
      <header className="shop-receipt-head">
        <ReceiptText size={16} />
        <strong>{dayTitle(day.date)}</strong>
        <span>{t('{n} items', { n: day.items.length })}</span>
      </header>
      <ul className="shop-list">
        {day.items.map((i) => (
          <ShopItem key={i.id} item={i} onToggle={onToggle} onRemove={onRemove} onPrice={onPrice} />
        ))}
      </ul>
      <footer className="shop-receipt-total">
        <span>{t('Total')}</span>
        <i aria-hidden="true" />
        <strong>{money(total)}</strong>
      </footer>
      {unpriced > 0 && <p className="shop-receipt-hint">{t('No price yet: {n}. Add it to count it in the total.', { n: unpriced })}</p>}
    </article>
  );
}

/** Money set aside for groceries for a week or a month, minus what the bought items cost. */
function BudgetCard({ budget, spent, bought, onSave }) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState('');
  const [period, setPeriod] = useState(budget.period);
  const start = periodStart(budget.period);
  const used = spent.filter((s) => new Date(s.doneAt) >= start).reduce((s, x) => s + x.price, 0);
  const unpriced = bought.filter((i) => i.price == null && new Date(i.doneAt) >= start).length;
  const has = budget.amount != null;
  const left = has ? budget.amount - used : 0;
  const share = has && budget.amount > 0 ? Math.min(1, used / budget.amount) : used > 0 ? 1 : 0;
  const tone = !has ? '' : left < 0 ? 'over' : share >= 0.85 ? 'low' : 'ok';
  const value = parsePrice(amount);
  const invalid = Number.isNaN(value) || value == null;
  const since = start.toLocaleDateString(locale(), { day: 'numeric', month: 'long' });

  function open() {
    setAmount(has ? String(budget.amount) : '');
    setPeriod(budget.period);
    setEditing(true);
  }

  async function submit(e) {
    e.preventDefault();
    if (invalid) return;
    await onSave({ amount: value, period });
    setEditing(false);
  }

  if (editing) {
    return (
      <section className="dash-panel shop-budget editing">
        <form className="shop-budget-form" onSubmit={submit}>
          <div className="shop-budget-title"><Wallet size={18} /><strong>{t('Grocery budget')}</strong></div>
          <div className="shop-budget-fields">
            <div className="task-field">
              <label htmlFor="budget-amount">{t('How much is set aside, ₸')}</label>
              {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
              <input id="budget-amount" type="text" inputMode="decimal" autoFocus autoComplete="off" maxLength={14} placeholder="50 000"
                value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={(amount !== '' && invalid) || undefined} />
            </div>
            <div className="shop-period" role="radiogroup" aria-label={t('For')}>
              {['week', 'month'].map((p) => (
                <button key={p} type="button" role="radio" aria-checked={period === p} className={period === p ? 'active' : ''} onClick={() => setPeriod(p)}>
                  {p === 'week' ? t('A week') : t('A month')}
                </button>
              ))}
            </div>
          </div>
          <div className="shop-budget-actions">
            {has && <button type="button" className="shop-budget-remove" onClick={async () => { await onSave({ amount: null }); setEditing(false); }}>{t('Remove budget')}</button>}
            <button type="button" className="shop-budget-cancel" onClick={() => setEditing(false)}>{t('Cancel')}</button>
            <button type="submit" className="dash-button" disabled={invalid}>{t('Save')}</button>
          </div>
        </form>
      </section>
    );
  }

  if (!has) {
    return (
      <section className="dash-panel shop-budget empty">
        <Wallet size={22} strokeWidth={1.6} />
        <p>
          <strong>{t('How much is set aside for groceries?')}</strong>{' '}
          {t('Set a budget, and the prices of what you buy are taken off it.')}
          {used > 0 && <> {t('Spent since {date}: {sum}.', { date: since, sum: money(used) })}</>}
        </p>
        <button type="button" className="dash-button" onClick={open}>{t('Set a budget')}</button>
      </section>
    );
  }

  return (
    <section className={`dash-panel shop-budget ${tone}`}>
      <div className="shop-budget-top">
        <div className="shop-budget-title">
          <Wallet size={18} />
          <strong>{t('Grocery budget')}</strong>
          <span>{budget.period === 'week' ? t('for the week') : t('for the month')}</span>
        </div>
        <button type="button" className="shop-budget-edit" onClick={open} aria-label={t('Change budget')} title={t('Change budget')}><Pencil size={15} /></button>
      </div>
      <div className="shop-budget-numbers">
        <div>
          <span>{left < 0 ? t('Over budget') : t('Left')}</span>
          <strong>{money(Math.abs(left))}</strong>
        </div>
        <div className="shop-budget-of">
          <span>{t('Spent')}</span>
          <strong>{money(used)} <small>/ {money(budget.amount)}</small></strong>
        </div>
      </div>
      <div className="shop-budget-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-label={t('Budget used')}>
        <span style={{ width: `${share * 100}%` }} />
      </div>
      <p className="shop-budget-note">
        {t('Since {date}', { date: since })}
        {unpriced > 0 && <> · {t('{n} bought without a price', { n: unpriced })}</>}
      </p>
    </section>
  );
}

/** Price of one item: type it in, it saves when you leave the field or press Enter. */
function PriceField({ item, onPrice }) {
  const shown = item.price == null ? '' : (Number.isInteger(item.price) ? String(item.price) : item.price.toFixed(2)).replace('.', ',');
  const [value, setValue] = useState(shown);
  const parsed = parsePrice(value);
  const invalid = Number.isNaN(parsed);
  useEffect(() => setValue(shown), [shown]);

  function save() {
    if (invalid) { setValue(shown); return; }
    if (parsed !== (item.price ?? null)) onPrice(item, parsed);
  }

  return (
    <label className={`shop-price ${item.price != null ? 'has' : ''} ${invalid ? 'invalid' : ''} ${item.done && item.price == null ? 'ask' : ''}`}>
      <span className="hs-visually-hidden">{t('Price of {title}', { title: item.title })}</span>
      <input type="text" inputMode="decimal" maxLength={14} placeholder={t('Price')} autoComplete="off" value={value}
        onChange={(e) => setValue(e.target.value)} onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { setValue(shown); e.currentTarget.blur(); } }} />
      <span aria-hidden="true">₸</span>
    </label>
  );
}

function ShopItem({ item, onToggle, onRemove, onPrice }) {
  const who = item.done ? item.doneBy : item.addedBy;
  return (
    <li className={`shop-item ${item.done ? 'done' : ''}`}>
      <label className="shop-item-main">
        <input type="checkbox" checked={item.done} onChange={() => onToggle(item)}
          aria-label={item.done ? t('Put {title} back on the list', { title: item.title }) : t('Mark {title} as bought', { title: item.title })} />
        <span className="shop-item-title">{item.title}</span>
        {item.note && <span className="shop-item-note">{item.note}</span>}
      </label>
      {who && (
        <span className="shop-item-who" title={item.done ? t('Bought by {name}', { name: who.name }) : t('Added by {name}', { name: who.name })}>
          <Avatar name={who.name} color={who.avatarColor} src={who.avatarUrl} size={22} />
          <span>{item.done ? `${t('{name} bought it', { name: firstName(who.name) })} · ${time(item.doneAt)}` : `${firstName(who.name)} · ${timeAgo(item.createdAt)}`}</span>
        </span>
      )}
      <PriceField item={item} onPrice={onPrice} />
      <button type="button" className="shop-remove" aria-label={t('Remove {title}', { title: item.title })} title={t('Remove')} onClick={() => onRemove(item)}>
        <X size={16} />
      </button>
    </li>
  );
}

/** Bought items by the local day they were bought, newest day first */
function groupByDay(items) {
  const map = new Map();
  for (const i of items) {
    const date = startOfDay(i.doneAt || i.createdAt);
    const key = date.toISOString();
    if (!map.has(key)) map.set(key, { key, date, items: [] });
    map.get(key).items.push(i);
  }
  return [...map.values()].sort((a, b) => b.date - a.date);
}

/** Put an item in the right list (to buy / bought), newest first, and keep the budget sums in step. */
function moveItem(d, item) {
  const items = d.items.filter((i) => i.id !== item.id);
  const bought = d.bought.filter((i) => i.id !== item.id);
  const spent = (d.spent || []).filter((s) => s.id !== item.id);
  if (item.done && item.price > 0) spent.unshift({ id: item.id, price: item.price, doneAt: item.doneAt });
  const sort = (list) => list.sort((a, b) => new Date(b.doneAt) - new Date(a.doneAt));
  return item.done
    ? { ...d, items, bought: sort([item, ...bought]), spent }
    : { ...d, items: [item, ...items].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)), bought, spent };
}
