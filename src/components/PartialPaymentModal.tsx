// src/components/PartialPaymentModal.tsx - COMPLETO
import { useState, useEffect, useRef, useMemo } from 'react';
import { X, DollarSign, Wallet, CreditCard, Landmark, Banknote, Receipt, Check, AlertCircle, Calculator, User, Hash, Smartphone, Calendar, Clock, Printer, Eraser } from 'lucide-react';
import { orderPaymentAPI } from '@/api/client';
import { formatCurrency, formatDateTime } from '@/utils/permissions';

type Props = {
  order: any;
  onClose: () => void;
  onPaid: (res: any) => void | Promise<void>;
  onGoToCaja?: (pending: any) => void;
};

const METHODS = [
  { id: 'efectivo', label: 'Efectivo', icon: Banknote, desc: 'Pago en caja' },
  { id: 'tarjeta', label: 'Tarjeta', icon: CreditCard, desc: 'Débito / Crédito' },
  { id: 'transferencia', label: 'Transferencia', icon: Landmark, desc: 'SPEI / Transfer' },
] as const;

export default function PartialPaymentModal({ order, onClose, onPaid, onGoToCaja }: Props) {
  const total = Number(order?.total || 0);
  const anticipo = Number(order?.advance_payment || 0);
  const resto = Math.max(0, total - anticipo);

  const [amount, setAmount] = useState('');
  const [payment_method, setPaymentMethod] = useState<string>('efectivo');
  const [note, setNote] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cashRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAmount('');
    setPaymentMethod('efectivo');
    setNote('');
    setCashReceived('');
    setError('');
    setSuccess(false);
    setShowConfirm(false);
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [order?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
      if (e.key === 'Enter' && !showConfirm && !loading) handleNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const parsed = useMemo(() => Number(amount) || 0, [amount]);
  const cash = useMemo(() => Number(cashReceived) || 0, [cashReceived]);
  const newResto = useMemo(() => Math.max(0, resto - parsed), [resto, parsed]);
  const newPagado = useMemo(() => anticipo + parsed, [anticipo, parsed]);
  const change = useMemo(() => (payment_method === 'efectivo' && cash > 0 ? Math.max(0, cash - parsed) : 0), [payment_method, cash, parsed]);
  const progress = total > 0 ? Math.min(100, (newPagado / total) * 100) : 0;
  const isFull = parsed > 0 && newResto === 0;
  const isValid = parsed > 0 && parsed <= resto && !loading;

  const setQuick = (v: number) => {
    setAmount(String(Math.min(v, resto)));
    setError('');
    setShowConfirm(false);
  };

  const setFull = () => {
    setAmount(String(resto));
    setError('');
    setShowConfirm(false);
  };

  const clearAll = () => {
    setAmount('');
    setNote('');
    setCashReceived('');
    setError('');
    setShowConfirm(false);
    inputRef.current?.focus();
  };

  const handleNext = () => {
    setError('');
    if (parsed <= 0) { setError('Escribe un monto mayor a $0'); return; }
    if (parsed > resto) { setError(`El abono no puede ser mayor al resto ${formatCurrency(resto)}`); return; }
    if (payment_method === 'efectivo' && cash > 0 && cash < parsed) { setError(`El efectivo recibido (${formatCurrency(cash)}) es menor al abono (${formatCurrency(parsed)})`); return; }
    setShowConfirm(true);
  };

  // CAMBIO - Ya NO cobra aquí, lo manda a Caja con el monto cargado
  const submit = async () => {
    setError('');
    if (parsed <= 0) { setError('Escribe un monto mayor a $0'); return; }
    if (parsed > resto) { setError(`El abono no puede ser mayor al resto ${formatCurrency(resto)}`); return; }
    if (payment_method === 'efectivo' && cash > 0 && cash < parsed) { setError('El efectivo recibido es menor al abono'); return; }

    const pending = {
      folio: order.folio,
      orderId: order.id,
      customer: order.customer_name,
      device: `${order.device_brand} ${order.device_model || ''}`.trim(),
      amount: parsed,
      method: payment_method,
      payment_method,
      note: note.trim() || undefined,
      cash_received: payment_method === 'efectivo' && cash > 0 ? cash : undefined,
      change: payment_method === 'efectivo' && cash > 0 ? change : 0,
      type: 'abono',
    };

    // Si el padre le pasó onGoToCaja, usamos el flujo nuevo (Caja)
    if (onGoToCaja) {
      localStorage.setItem('pendingAbono', JSON.stringify(pending));
      onGoToCaja(pending);
      onClose();
      return;
    }

    // Fallback: si no hay onGoToCaja, cobra como antes para no romper nada
    setLoading(true);
    try {
      const payload: any = { amount: parsed, payment_method, note: note.trim() || undefined };
      if (payment_method === 'efectivo' && cash > 0) { payload.cash_received = cash; payload.change = change; }
      const res = await orderPaymentAPI.create(order.id, payload);
      const data = (res as any)?.data || res;
      setSuccess(true);
      await onPaid(data);
      setTimeout(() => { onClose(); }, 250);
    } catch (err: any) {
      setError(err.response?.data?.error || err.response?.data?.message || 'Error al registrar el abono');
      setShowConfirm(false);
    } finally { setLoading(false); }
  };

  const handlePrint = () => window.print();

  if (success) {
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
        <div className="w-full max-w-md bg-white rounded-xl shadow-xl p-6 text-center" onClick={(e) => e.stopPropagation()}>
          <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3"><Check className="w-8 h-8 text-green-600" /></div>
          <h3 className="font-bold text-lg">Abono registrado</h3>
          <p className="text-sm text-gray-500 mt-1">{formatCurrency(parsed)} a {order?.folio} · {order?.customer_name}</p>
          <p className="text-sm mt-3">Nuevo resto: <b className="text-orange-600">{formatCurrency(newResto)}</b></p>
          {change > 0 && <p className="text-sm mt-1">Cambio: <b>{formatCurrency(change)}</b></p>}
          <button onClick={onClose} className="mt-5 w-full py-2.5 rounded-lg bg-gray-900 text-white font-bold">Cerrar</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-md bg-white rounded-xl shadow-xl overflow-hidden max-h- flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center"><DollarSign className="w-5 h-5 text-green-600" /></div>
            <div>
              <h3 className="font-bold text-base leading-tight">Abonar a {order?.folio}</h3>
              <p className="text-xs text-gray-500 flex items-center gap-1"><User className="w-3 h-3" /> {order?.customer_name} · {order?.device_brand} {order?.device_model}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="bg-gray-50 border rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span className="flex items-center gap-1"><Hash className="w-3 h-3" /> {order?.folio}</span>
              <span className="flex items-center gap-1"><Smartphone className="w-3 h-3" /> {order?.customer_phone || 'Sin teléfono'}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-white border rounded-lg p-2">
                <p className="text- text-blue-600 font-semibold uppercase">Pagado</p>
                <p className="font-bold text-blue-700">{formatCurrency(anticipo)}</p>
              </div>
              <div className="bg-white border rounded-lg p-2">
                <p className="text- text-orange-600 font-semibold uppercase">Resta</p>
                <p className="font-bold text-orange-700">{formatCurrency(resto)}</p>
              </div>
              <div className="bg-white border rounded-lg p-2">
                <p className="text- text-gray-500 font-semibold uppercase">Total</p>
                <p className="font-bold">{formatCurrency(total)}</p>
              </div>
            </div>
            <div>
              <div className="flex justify-between text- font-semibold text-gray-500"><span>Progreso de pago</span><span>{progress.toFixed(0)}%</span></div>
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden mt-1"><div className="h-full bg-green-500 transition-all" style={{ width: `${progress}%` }} /></div>
            </div>
            <p className="text- text-gray-500 flex items-center gap-1"><Calendar className="w-3 h-3" /> {order?.promised_at ? `Prometida: ${formatDateTime(order.promised_at)}` : 'Sin fecha prometida'} · <Clock className="w-3 h-3" /> {order?.created_at ? formatDateTime(order.created_at) : ''}</p>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold flex items-center gap-1"><Calculator className="w-4 h-4" /> Monto del abono</label>
              <button type="button" onClick={clearAll} className="text-xs font-semibold text-gray-500 hover:text-red-600 flex items-center gap-1"><Eraser className="w-3 h-3" /> Limpiar</button>
            </div>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-gray-500 text-lg">$</span>
              <input
                ref={inputRef}
                type="number"
                min="0"
                step="0.01"
                max={resto}
                value={amount}
                onChange={(e) => { setAmount(e.target.value); setError(''); setShowConfirm(false); }}
                placeholder="0.00"
                className="w-full border rounded-lg pl-7 pr-3 py-3 text-xl font-bold outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>
            <div className="flex gap-2 mt-2">
              {[10, 20, 50, 100].map((v) => (
                <button key={v} type="button" onClick={() => setQuick(v)} className="flex-1 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm font-semibold">${v}</button>
              ))}
              <button type="button" onClick={setFull} className="flex-1 py-1.5 rounded-lg bg-green-100 hover:bg-green-200 text-sm font-bold text-green-700">Todo ({formatCurrency(resto)})</button>
            </div>
            <p className="text-xs text-gray-500 mt-1">Puedes abonar cualquier cantidad hasta {formatCurrency(resto)}. Ej: $5, $2.50, etc.</p>
          </div>

          <div>
            <label className="text-sm font-semibold flex items-center gap-1"><Wallet className="w-4 h-4" /> Método de pago</label>
            <div className="grid grid-cols-3 gap-2 mt-1">
              {METHODS.map((m) => {
                const Icon = m.icon;
                const active = payment_method === m.id;
                return (
                  <button key={m.id} type="button" onClick={() => { setPaymentMethod(m.id); setShowConfirm(false); }} className={`border rounded-lg p-2.5 text-left transition ${active ? 'border-green-500 bg-green-50 ring-1 ring-green-500' : 'border-gray-200 hover:bg-gray-50'}`}>
                    <Icon className={`w-5 h-5 ${active ? 'text-green-600' : 'text-gray-500'}`} />
                    <p className="text-sm font-bold mt-1">{m.label}</p>
                    <p className="text- text-gray-500">{m.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {payment_method === 'efectivo' && (
            <div>
              <label className="text-sm font-semibold">Efectivo recibido (opcional, para cambio)</label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-gray-500">$</span>
                <input ref={cashRef} type="number" min="0" step="0.01" value={cashReceived} onChange={(e) => { setCashReceived(e.target.value); setShowConfirm(false); }} placeholder={parsed > 0 ? String(parsed) : '0.00'} className="w-full border rounded-lg pl-7 pr-3 py-2.5 font-bold outline-none focus:ring-2 focus:ring-green-500" />
              </div>
              {cash > 0 && (
                <p className="text-xs mt-1 font-semibold">Cambio: <span className={change >= 0 ? 'text-green-600' : 'text-red-600'}>{formatCurrency(change)}</span> {cash < parsed ? '· Falta efectivo' : ''}</p>
              )}
            </div>
          )}

          <div>
            <label className="text-sm font-semibold flex items-center gap-1"><Receipt className="w-4 h-4" /> Nota (opcional)</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: Abono 1, anticipo, pago parcial..." maxLength={100} className="w-full border rounded-lg px-3 py-2.5 mt-1 text-sm" />
          </div>

          {parsed > 0 && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 space-y-1 text-sm">
              <div className="flex justify-between"><span>Abono:</span><b className="text-green-700">{formatCurrency(parsed)}</b></div>
              <div className="flex justify-between"><span>Nuevo pagado:</span><b>{formatCurrency(newPagado)}</b></div>
              <div className="flex justify-between"><span>Después del abono restarán:</span><b className={newResto === 0 ? 'text-green-700' : 'text-orange-700'}>{formatCurrency(newResto)}</b></div>
              {change > 0 && <div className="flex justify-between"><span>Cambio a entregar:</span><b>{formatCurrency(change)}</b></div>}
              {isFull && <p className="text-xs font-bold text-green-700">✅ Con este abono la orden quedará pagada por completo.</p>}
            </div>
          )}

          {showConfirm && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-sm">
              <p className="font-bold flex items-center gap-1"><AlertCircle className="w-4 h-4" /> Cobrar en caja</p>
              <p className="mt-1">Se mandará a Caja <b>{formatCurrency(parsed)}</b> en <b>{payment_method}</b> para <b>{order?.folio}</b>. Ahí lo cobras y quedarán <b>{formatCurrency(newResto)}</b> por pagar.</p>
            </div>
          )}

          {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2 flex items-start gap-2"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}</p>}
        </div>

        <div className="border-t p-4 shrink-0 bg-white">
          <div className="flex gap-2">
            <button onClick={onClose} disabled={loading} className="flex-1 py-2.5 rounded-lg bg-gray-100 font-semibold hover:bg-gray-200 disabled:opacity-50">Cancelar</button>
            <button onClick={handlePrint} type="button" title="Imprimir" className="px-3 py-2.5 rounded-lg bg-gray-100 hover:bg-gray-200"><Printer className="w-4 h-4" /></button>
            {!showConfirm ? (
              <button onClick={handleNext} disabled={!isValid} className="flex-[2] py-2.5 rounded-lg bg-green-600 text-white font-bold hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2">
                <DollarSign className="w-4 h-4" /> {parsed > 0 ? `Continuar · ${formatCurrency(parsed)}` : 'Escribe el monto'}
              </button>
            ) : (
              <button onClick={submit} disabled={loading} className="flex-[2] py-2.5 rounded-lg bg-green-600 text-white font-bold hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2">
                <Wallet className="w-4 h-4" /> {loading ? 'Guardando...' : `Cobrar en caja ${formatCurrency(parsed)}`}
              </button>
            )}
          </div>
          <p className="text- text-center text-gray-400 mt-2">Enter = continuar · Esc = cerrar · El abono se registra hasta que cobres en Caja.</p>
        </div>
      </div>
    </div>
  );
}