import { useRef, useState, type FormEvent } from 'react';
import { api, type Category } from './api';

export function localToday() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

type FormProps = { token: string; onDone: () => void | Promise<void> };
const message = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível salvar. Tente novamente.';

export function TransactionForm({ token, categories, onDone }: FormProps & { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState('');
  const [type, setType] = useState<Category['type']>('expense');
  const [categoryId, setCategoryId] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    saving.current = true;
    setBusy(true); setError('');
    try {
      await api('/transactions', token, { method: 'POST', body: JSON.stringify({
        description: data.description, amount: data.amount, type, categoryId, occurredAt: data.occurredAt,
      }) });
      form.reset(); setCategoryId(''); setOpen(false);
      await onDone();
    } catch (err) { setError(message(err)); }
    finally { saving.current = false; setBusy(false); }
  }

  if (!open) return <button className="add" disabled={busy} onClick={() => { setError(''); setOpen(true); }}>+ Lançamento</button>;
  return <form className="inline-form" aria-label="Novo lançamento" onSubmit={submit} aria-busy={busy}>
    <label>Descrição<input name="description" required maxLength={140} disabled={busy} /></label>
    <label>Valor<input name="amount" type="number" step="0.01" min="0.01" max="9999999999.99" required disabled={busy} /></label>
    <label>Tipo<select value={type} disabled={busy} onChange={event => { setType(event.target.value as Category['type']); setCategoryId(''); }}><option value="expense">Despesa</option><option value="income">Receita</option></select></label>
    <label>Categoria<select value={categoryId} disabled={busy} onChange={event => setCategoryId(event.target.value)}><option value="">Sem categoria</option>{categories.filter(category => category.type === type).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
    <label>Data<input name="occurredAt" type="date" defaultValue={localToday()} required disabled={busy} /></label>
    {error && <p role="alert" className="alert form-message">{error}</p>}
    <div className="form-actions"><button disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button><button type="button" className="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button></div>
  </form>;
}

export function GoalForm({ token, onDone }: FormProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    saving.current = true;
    setBusy(true); setError('');
    try {
      await api('/goals', token, { method: 'POST', body: JSON.stringify({ name: data.name, targetAmount: data.targetAmount, deadline: data.deadline }) });
      setOpen(false); await onDone();
    } catch (err) { setError(message(err)); }
    finally { saving.current = false; setBusy(false); }
  }

  if (!open) return <button className="add" disabled={busy} onClick={() => { setError(''); setOpen(true); }}>+ Meta</button>;
  return <form className="inline-form goal-form" aria-label="Nova meta" onSubmit={submit} aria-busy={busy}>
    <label>Nome da meta<input name="name" required maxLength={100} disabled={busy} /></label>
    <label>Valor desejado<input name="targetAmount" type="number" step="0.01" min="0.01" max="9999999999.99" required disabled={busy} /></label>
    <label>Prazo (opcional)<input name="deadline" type="date" disabled={busy} /></label>
    {error && <p role="alert" className="alert form-message">{error}</p>}
    <div className="form-actions"><button disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button><button type="button" className="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button></div>
  </form>;
}
