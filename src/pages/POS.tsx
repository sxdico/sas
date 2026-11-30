import { useState, useMemo, useCallback, useEffect } from 'react';
import { productAPI, saleAPI, orderAPI, cashAPI, orderPaymentAPI } from '@/api/client'
import { formatCurrency } from '@/utils/permissions';
import type { Product, Category, Customer, SaleItem, PaymentMethod } from '@/types';
import {
  Search, ShoppingCart, Plus, Minus, Trash2, X, User,
  CreditCard, Banknote, Smartphone, Check, AlertTriangle,
  Package, Lock, Unlock, DollarSign
} from 'lucide-react';

interface POSProps {
  onSaleComplete: (saleData: SaleItem[], total: number, method: PaymentMethod, customerName: string | null) => void;
  onNavigate?: (page: string) => void;
}

interface PendingAnticipo {
  folio: string;
  orderId?: string;
  customer: string;
  device?: string;
  amount: string | number;
  method?: string;
  type?: 'anticipo' | 'liquidacion';
}

interface PendingAbono {
  folio: string;
  orderId?: string;
  customer: string;
  device?: string;
  amount: string | number;
  method?: string;
  payment_method?: string;
  note?: string;
  cash_received?: number;
  change?: number;
  type?: 'abono';
}

export default function POS({ onSaleComplete, onNavigate }: POSProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [customers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  const [cashSession, setCashSession] = useState<any>(null);
  const [cashSummary, setCashSummary] = useState<any>(null);
  const [showOpenCash, setShowOpenCash] = useState(false);
  const [openingAmount, setOpeningAmount] = useState('500');

  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [cashReceived, setCashReceived] = useState('');
  const [saleCompleteMsg, setSaleCompleteMsg] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [pendingOrderInfo, setPendingOrderInfo] = useState<PendingAnticipo | null>(null);
  const [pendingAbonoInfo, setPendingAbonoInfo] = useState<PendingAbono | null>(null);

  const goToCorte = () => {
    if (onNavigate) {
      onNavigate('cortedecaja');
    }
  };

  const loadCash = async () => {
    try {
      const res = await cashAPI.current();
      setCashSession(res.data.session);
      setCashSummary(res.data.summary || null);
    } catch (e) {
      console.error('Error caja', e);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [prodsRes, catsRes] = await Promise.all([
        productAPI.list(),
        productAPI.categories(),
      ]);
      setProducts(prodsRes.data.products || prodsRes.data || []);
      setCategories(catsRes.data.categories || catsRes.data || []);
      await loadCash();
    } catch (e: any) {
      console.error('Error cargando POS', e.response?.data || e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const visibleProducts = useMemo(() => products.filter((p: any) => p.sku!== 'ANTICIPO' &&!p.name.toLowerCase().includes('anticipo')), [products]);

  const filteredProducts = useMemo(() => {
    let list = visibleProducts;
    if (activeCategory!== 'all') list = list.filter((p) => p.category_id === activeCategory);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.barcode && String(p.barcode).includes(q))
      );
    }
    return list;
  }, [visibleProducts, activeCategory, search]);

  const favoriteProducts = useMemo(() => visibleProducts.filter((p: any) => p.favorite), [visibleProducts]);

  // ANTICIPO / LIQUIDACION - igual que antes
  useEffect(() => {
    if (loading) return;
    const pendingRaw = localStorage.getItem('pendingAnticipo');
    if (!pendingRaw) return;
    try {
      const pending: PendingAnticipo = JSON.parse(pendingRaw);
      setPendingOrderInfo(pending);
      setPendingAbonoInfo(null);
      const anticipoProduct = products.find((p: any) => p.sku === 'ANTICIPO');
      const prodId = anticipoProduct?.id || `ANTICIPO-${pending.folio}`;
      const isLiquidacion = pending.type === 'liquidacion';
      const customItem: SaleItem = {
        product_id: prodId,
        name: `${isLiquidacion ? 'Liquidación' : 'Anticipo'} Orden ${pending.folio} - ${pending.customer}${pending.device? ` - ${pending.device}` : ''}`,
        price: parseFloat(String(pending.amount)),
        quantity: 1,
        discount: 0,
      };
      setCart([customItem]);
      setPaymentMethod((pending.method as PaymentMethod) || 'efectivo');
      setCashReceived(String(pending.amount));
      setShowCheckout(true);
      localStorage.removeItem('pendingAnticipo');
    } catch {}
  }, [products, loading]);

  // ABONO - NUEVO, es lo que te faltaba
  const loadPendingAbono = useCallback(() => {
    const raw = localStorage.getItem('pendingAbono');
    if (!raw) return;
    try {
      const pending: PendingAbono = JSON.parse(raw);
      setPendingAbonoInfo(pending);
      setPendingOrderInfo(null);
      setCart([{
        product_id: `ABONO-${pending.folio}`,
        name: `Abono Orden ${pending.folio} - ${pending.customer}${pending.device ? ` - ${pending.device}` : ''}`,
        price: Number(pending.amount),
        quantity: 1,
        discount: 0,
      }]);
      setPaymentMethod((pending.method as PaymentMethod) || (pending.payment_method as PaymentMethod) || 'efectivo');
      setCashReceived(String(pending.cash_received || pending.amount));
      setShowCheckout(true);
      localStorage.removeItem('pendingAbono');
    } catch {}
  }, []);

  useEffect(() => {
    if (loading) return;
    loadPendingAbono();
  }, [products, loading, loadPendingAbono]);

  // Por si el POS ya estaba montado cuando le diste Abonar
  useEffect(() => {
    const onFocus = () => loadPendingAbono();
    const onAbonoEvent = () => { setTimeout(loadPendingAbono, 100); };
    window.addEventListener('focus', onFocus);
    window.addEventListener('abono-en-caja' as any, onAbonoEvent);
    const interval = setInterval(loadPendingAbono, 800);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('abono-en-caja' as any, onAbonoEvent);
      clearInterval(interval);
    };
  }, [loadPendingAbono]);

  const subtotal = useMemo(() => cart.reduce((s, i) => s + i.price * i.quantity, 0), [cart]);
  const totalDiscount = useMemo(() => cart.reduce((s, i) => s + i.discount, 0), [cart]);
  const total = subtotal - totalDiscount;
  const change = paymentMethod === 'efectivo'? Math.max(0, (parseFloat(cashReceived) || 0) - total) : 0;
  const canCheckout = cart.length > 0 && (paymentMethod!== 'efectivo' || (parseFloat(cashReceived) || 0) >= total) && !!cashSession;

  const addToCart = useCallback((product: Product) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((i) => i.product_id === product.id? {...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { product_id: product.id, name: product.name, price: product.sale_price, quantity: 1, discount: 0 }];
    });
  }, []);

  const updateQty = (id: string, delta: number) => {
    setCart((prev) => {
      const product = products.find((p) => p.id === id);
      return prev.map((i) => {
        if (i.product_id!== id) return i;
        const newQty = i.quantity + delta;
        if (newQty <= 0) return null as any;
        if (product && newQty > product.stock &&!String(id).startsWith('ANTICIPO') && !String(id).startsWith('ABONO')) return i;
        return {...i, quantity: newQty };
      }).filter(Boolean) as SaleItem[];
    });
  };

  const removeFromCart = (id: string) => setCart((prev) => prev.filter((i) => i.product_id!== id));
  const clearCart = () => { setCart([]); setSelectedCustomer(null); setPendingOrderInfo(null); setPendingAbonoInfo(null); };

  const handleOpenCash = async () => {
    try {
      await cashAPI.open(parseFloat(openingAmount) || 0);
      setShowOpenCash(false);
      await loadCash();
    } catch (e: any) { alert(e.response?.data?.error || 'Error abriendo caja'); }
  };

  const completeSale = async () => {
    if (!cashSession) { alert('Debes abrir caja primero'); return; }
    setProcessing(true);
    setSaleError(null);
    try {
      const isAnticipoSale = cart.some(i => String(i.product_id).startsWith('ANTICIPO') || i.name.toLowerCase().includes('anticipo orden') || i.name.toLowerCase().includes('liquidación orden'));
      const isAbonoSale = !!pendingAbonoInfo || cart.some(i => String(i.product_id).startsWith('ABONO') || i.name.toLowerCase().includes('abono orden'));
      await saleAPI.create({
        items: cart.map((i) => ({
          product_id: (isAnticipoSale || isAbonoSale)? undefined : i.product_id,
          name: i.name,
          price: i.price,
          quantity: i.quantity,
          discount: i.discount,
        })),
        payment_method: paymentMethod,
        cash_received: paymentMethod === 'efectivo'? parseFloat(cashReceived) || 0 : 0,
        customer_id: selectedCustomer?.id || undefined,
        discount: totalDiscount,
      });
      if (pendingOrderInfo?.orderId && pendingOrderInfo?.type === 'liquidacion') {
        try { await orderAPI.markPaid(pendingOrderInfo.orderId); } catch (e) { console.error(e); }
      }
      // ABONO: registra en historial de pagos de la orden para que salga en OrderDetailModal
      if (isAbonoSale && pendingAbonoInfo?.orderId) {
        try {
          await orderPaymentAPI.create(pendingAbonoInfo.orderId, {
            amount: Number(pendingAbonoInfo.amount),
            payment_method: paymentMethod,
            note: pendingAbonoInfo.note || 'Abono en caja',
            cash_received: paymentMethod === 'efectivo' ? (parseFloat(cashReceived) || 0) : undefined,
            change: paymentMethod === 'efectivo' ? change : 0,
          });
        } catch (e) { console.error('Error registrando abono en historial', e); }
      }
      if (!isAnticipoSale && !isAbonoSale) {
        setProducts((prev) => prev.map((p) => {
          const cartItem = cart.find((i) => i.product_id === p.id);
          if (cartItem) return {...p, stock: Math.max(0, p.stock - cartItem.quantity) };
          return p;
        }));
      }
      onSaleComplete(cart, total, paymentMethod, selectedCustomer?.name?? null);
      setShowCheckout(false);
      clearCart();
      setCashReceived('');
      setPaymentMethod('efectivo');
      setPendingOrderInfo(null);
      setPendingAbonoInfo(null);
      setSaleCompleteMsg(true);
      setTimeout(() => setSaleCompleteMsg(false), 2500);
      await loadData();
    } catch (err: any) {
      setSaleError(err.response?.data?.error || 'Error al procesar venta');
    } finally {
      setProcessing(false);
    }
  };

  const paymentMethods: { method: PaymentMethod; label: string; icon: any }[] = [
    { method: 'efectivo', label: 'Efectivo', icon: Banknote },
    { method: 'tarjeta', label: 'Tarjeta', icon: CreditCard },
    { method: 'transferencia', label: 'Transferencia', icon: Smartphone },
    { method: 'credito', label: 'Crédito', icon: User },
  ];

  const isAnticipoInCart = cart.some(i => i.name.toLowerCase().includes('anticipo') || i.name.toLowerCase().includes('liquidación'));
  const isAbonoInCart = !!pendingAbonoInfo || cart.some(i => i.name.toLowerCase().includes('abono orden'));

  const expectedInCash = useMemo(() => {
    if (!cashSession) return 0;
    return parseFloat(cashSession.opening_amount) + parseFloat(cashSummary?.efectivo || 0) + parseFloat(cashSummary?.total_entradas || 0) - parseFloat(cashSummary?.total_salidas || 0);
  }, [cashSession, cashSummary]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full py-20">
        <div className="w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin mr-3" />
        Cargando...
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="bg-[#f8fafc] p-3">
        <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border flex-wrap justify-between ${cashSession ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
          {cashSession ? (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <Lock className="w-3.5 h-3.5 text-ink-400" />
                <span className="bg-green-600 text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1">● {cashSession.folio} ABIERTA</span>
                <span className="text-xs bg-white px-2 py-1 rounded border">Inicial: {formatCurrency(cashSession.opening_amount)}</span>
                <span className="text-xs bg-white px-2 py-1 rounded border">Ventas: {formatCurrency(cashSummary?.total || 0)} {cashSummary?.count || 0}</span>
                <span className="text-xs bg-emerald-600 text-white px-2 py-1 rounded font-bold">Efectivo: {formatCurrency(cashSummary?.efectivo || 0)}</span>
                {(cashSummary?.total_entradas || 0) > 0 && <span className="text-xs bg-emerald-600 text-white px-2 py-1 rounded">Entradas: +{formatCurrency(cashSummary?.total_entradas || 0)}</span>}
                {(cashSummary?.total_salidas || 0) > 0 && <span className="text-xs bg-red-600 text-white px-2 py-1 rounded">Salidas: -{formatCurrency(cashSummary?.total_salidas || 0)}</span>}
                <span className="text-xs bg-white px-2 py-1 rounded border font-bold">Esperado: {formatCurrency(expectedInCash)}</span>
              </div>
              <button onClick={goToCorte} className="bg-[#ea580c] hover:bg-[#c2410c] text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                <DollarSign className="w-3.5 h-3.5" /> Corte de caja
              </button>
            </>
          ) : (
            <>
              <span className="flex items-center gap-2 text-xs font-bold text-red-700"><Lock className="w-3.5 h-3.5" /> CAJA CERRADA - No puedes vender</span>
              <button onClick={() => setShowOpenCash(true)} className="bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1"><Unlock className="w-3.5 h-3.5" /> Abrir caja</button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-1 h-0">
        <div className="flex flex-col w-full md:w-[70%] bg-ink-50 border-r border-ink-200">
          <div className="p-4 bg-white border-b border-ink-200 space-y-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-ink-400" />
              <input className="input pl-11 text-base" placeholder="Buscar..." value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button onClick={() => setActiveCategory('all')} className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap ${activeCategory === 'all'? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-600'}`}>Todos</button>
              {categories.map((cat) => (
                <button key={cat.id} onClick={() => setActiveCategory(cat.id)} className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap ${activeCategory === cat.id? 'text-white' : 'bg-ink-100 text-ink-600'}`} style={activeCategory === cat.id? { backgroundColor: (cat as any).color } : {}}>{cat.name}</button>
              ))}
            </div>
          </div>
          {favoriteProducts.length > 0 && (
            <div className="px-4 py-2 bg-ink-100 border-b border-ink-200 flex items-center gap-2 overflow-x-auto">
              <span className="text-xs font-bold text-ink-500 shrink-0">RÁPIDAS:</span>
              {favoriteProducts.map((p) => (
                <button key={p.id} onClick={() => addToCart(p)} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border text-xs font-medium hover:border-primary-400">{p.name}</button>
              ))}
            </div>
          )}
          <div className="flex-1 overflow-auto p-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {filteredProducts.map((product) => {
                const outOfStock = product.stock <= 0;
                const lowStock = product.stock > 0 && product.stock <= product.min_stock;
                return (
                  <button key={product.id} onClick={() => addToCart(product)} disabled={outOfStock || !cashSession} className={`card p-3 text-left hover:shadow-md ${outOfStock || !cashSession? 'opacity-50' : ''}`}>
                    <div className="aspect-square rounded-lg bg-ink-100 flex items-center justify-center mb-2"><Package className="w-8 h-8 text-ink-300" /></div>
                    <p className="text-sm font-semibold line-clamp-2 mb-1">{product.name}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold text-primary-600">{formatCurrency(product.sale_price)}</span>
                      <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${outOfStock? 'bg-error-100 text-error-700' : lowStock? 'bg-warning-100 text-warning-700' : 'bg-ink-100'}`}>{outOfStock? 'Sin stock' : `${product.stock}pz`}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="hidden md:flex flex-col w-[30%] bg-white min-w-0">
          <div className="px-4 py-3 border-b flex items-center justify-between">
            <div className="flex items-center gap-2"><ShoppingCart className="w-5 h-5 text-primary-600" /><span className="font-bold">Ticket</span></div>
            {cart.length > 0 && <button onClick={clearCart} className="text-error-500 p-1.5"><Trash2 className="w-4 h-4" /></button>}
          </div>
          <div className="flex-1 overflow-auto">
            {cart.length === 0? (
              <div className="flex flex-col items-center justify-center h-full text-ink-300 px-6">
                <ShoppingCart className="w-16 h-16 mb-3" /><p className="text-sm text-ink-400 text-center">{!cashSession ? 'Abre caja para vender' : 'Agrega productos'}</p>
              </div>
            ) : (
              <div className="divide-y">
                {cart.map((item) => (
                  <div key={item.product_id} className="px-4 py-3 bg-green-50/50">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <p className="text-sm font-medium flex-1">{item.name}</p>
                      <button onClick={() => removeFromCart(item.product_id)}><X className="w-4 h-4" /></button>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <button onClick={() => updateQty(item.product_id, -1)} className="w-7 h-7 rounded-md bg-ink-100 flex items-center justify-center"><Minus className="w-3.5 h-3.5" /></button>
                        <span className="w-8 text-center text-sm font-bold">{item.quantity}</span>
                        <button onClick={() => updateQty(item.product_id, 1)} className="w-7 h-7 rounded-md bg-ink-100 flex items-center justify-center"><Plus className="w-3.5 h-3.5" /></button>
                      </div>
                      <span className="text-sm font-bold">{formatCurrency(item.price * item.quantity)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="border-t p-4 space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-sm text-ink-500"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
              {totalDiscount > 0 && <div className="flex justify-between text-sm text-success-600"><span>Descuentos</span><span>-{formatCurrency(totalDiscount)}</span></div>}
              <div className="flex justify-between items-baseline pt-1"><span className="text-sm font-semibold">Total</span><span className="text-3xl font-bold tabular-nums">{formatCurrency(total)}</span></div>
            </div>
            <button onClick={() => setShowCheckout(true)} disabled={cart.length === 0 || !cashSession} className="btn-primary w-full py-3 text-base"><CreditCard className="w-5 h-5" /> Cobrar {isAnticipoInCart ? (pendingOrderInfo?.type === 'liquidacion' ? 'Liquidación' : 'Anticipo') : isAbonoInCart ? 'Abono' : ''}</button>
            {!cashSession && <p className="text-xs text-red-600 text-center">Abre caja para cobrar</p>}
          </div>
        </div>
      </div>

      {showOpenCash && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="card w-full max-w-sm p-6">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2"><Unlock className="w-5 h-5 text-green-600" /> Abrir caja</h2>
            <label className="label">Monto inicial en caja $</label>
            <input type="number" className="input text-2xl font-bold mb-4" value={openingAmount} onChange={e => setOpeningAmount(e.target.value)} autoFocus />
            <div className="flex gap-3">
              <button onClick={() => setShowOpenCash(false)} className="btn-secondary flex-1">Cancelar</button>
              <button onClick={handleOpenCash} className="btn-primary flex-1 bg-green-600 hover:bg-green-700">Abrir caja</button>
            </div>
          </div>
        </div>
      )}

      {showCheckout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() =>!processing && setShowCheckout(false)}>
          <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5"><h2 className="text-xl font-bold">Cobrar {isAnticipoInCart ? (pendingOrderInfo?.type === 'liquidacion' ? 'Liquidación' : 'Anticipo') : isAbonoInCart ? 'Abono' : 'Venta'}</h2><button onClick={() => setShowCheckout(false)}><X className="w-5 h-5" /></button></div>
            <div className="bg-primary-50 rounded-xl p-4 mb-4 text-center"><p className="text-sm text-ink-500 mb-1">Total a cobrar</p><p className="text-4xl font-bold">{formatCurrency(total)}</p></div>
            <div className="grid grid-cols-4 gap-2 mb-4">
              {paymentMethods.map(({ method, label, icon: Icon }) => (
                <button key={method} onClick={() => setPaymentMethod(method)} className={`flex flex-col items-center gap-1 py-3 rounded-lg border-2 ${paymentMethod === method? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-ink-200 text-ink-500'}`}><Icon className="w-5 h-5" /><span className="text-xs font-semibold">{label}</span></button>
              ))}
            </div>
            {paymentMethod === 'efectivo' && (
              <div className="space-y-3 mb-4">
                <input type="number" className="input text-lg font-semibold" placeholder="0.00" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} autoFocus />
                {parseFloat(cashReceived) > 0 && <div className={`rounded-lg p-3 text-center ${change > 0? 'bg-success-50 text-success-700' : 'bg-error-50 text-error-700'}`}>{change > 0? <p className="text-lg font-bold">Cambio: {formatCurrency(change)}</p> : <p className="text-sm font-semibold flex items-center justify-center gap-1"><AlertTriangle className="w-4 h-4" /> Efectivo insuficiente</p>}</div>}
              </div>
            )}
            {saleError && <div className="bg-error-50 text-error-700 rounded-lg p-3 mb-4 text-sm flex items-center gap-2"><AlertTriangle className="w-4 h-4" />{saleError}</div>}
            <button onClick={completeSale} disabled={!canCheckout || processing} className="btn-primary w-full py-3 text-base">{processing? 'Procesando...' : <><Check className="w-5 h-5" /> Confirmar {formatCurrency(total)}</>}</button>
          </div>
        </div>
      )}

      {saleCompleteMsg && (
        <div className="fixed bottom-6 right-6 z-50">
          <div className="bg-success-600 text-white rounded-xl px-5 py-3 shadow-lg flex items-center gap-3"><Check className="w-6 h-6" /><div><p className="font-bold">¡Venta completada!</p><p className="text-sm text-success-100">Corte actualizado</p></div></div>
        </div>
      )}
    </div>
  );
}