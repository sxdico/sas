// src/components/OrderDetailModal.tsx - COMPLETO
import { useState, useEffect } from 'react';
import { evidenciaAPI, orderPaymentAPI, orderAPI } from '@/api/client'
import { ORDER_STATUS_CONFIG, formatCurrency, formatDateTime } from '@/utils/permissions';
import type { RepairOrder, OrderStatus } from '@/types';
import { getWarrantyInfo, getPagoInfo, getPromisedInfo } from '@/constants/RepairOrders';
import {
  X, Phone, Wrench, Package, FileText, Check, DollarSign, Shield, Lock, Calendar, Trash2, Wallet, ChevronRight, Camera, Upload, KeyRound, Eye, EyeOff, Ban, Hash, Smartphone, Clock, Plus, StickyNote, ClipboardList, Save, Send, History
} from 'lucide-react';
import PartialPaymentModal from '@/components/PartialPaymentModal';

export default function OrderDetailModal({ order, onClose, products, onAddPart, onRemovePart, onDelete, onPagarResto, onStatusChange, onRefresh, onAbonoEnCaja }: any) {
  const [activeTab, setActiveTab] = useState<'info' | 'diagnostic' | 'parts' | 'warranty' | 'evidencia'>('info');
  const [showPartPicker, setShowPartPicker] = useState(false);
  const [partQty, setPartQty] = useState(1);
  const [showLockCode, setShowLockCode] = useState(false);
  const [showAbono, setShowAbono] = useState(false);
  const [payments, setPayments] = useState<any[]>([]);
  const [localOrder, setLocalOrder] = useState<any>(order);

  const [showNotaModal, setShowNotaModal] = useState(false);
  const [showDiagModal, setShowDiagModal] = useState(false);
  const [notaDraft, setNotaDraft] = useState('');
  const [diagDraft, setDiagDraft] = useState('');
  const [savingNota, setSavingNota] = useState(false);
  const [savingDiag, setSavingDiag] = useState(false);

  useEffect(() => { setLocalOrder(order); }, [order]);

  const warrantyInfo = getWarrantyInfo(localOrder);
  const { total, anticipo, resto, pagado } = getPagoInfo(localOrder);
  const saldo = resto;
  const isNoWarranty = (localOrder as any).warranty_value === 0;

  const loadPayments = async () => {
    try {
      const res: any = await orderPaymentAPI.list(localOrder.id);
      const list = res?.data?.payments || res?.data || res?.payments || [];
      const arr = Array.isArray(list) ? list : [];
      setPayments(arr);
      return arr;
    } catch { setPayments([]); return []; }
  };

  useEffect(() => { loadPayments(); }, [localOrder.id]);

  const handlePaid = async () => {
    const arr = await loadPayments();
    if (arr.length > 0) {
      const last = arr[arr.length - 1];
      if (last && last.balance_after !== undefined && last.balance_after !== null) {
        const newAnticipo = Number(localOrder.total || 0) - Number(last.balance_after || 0);
        setLocalOrder((prev: any) => ({ ...prev, advance_payment: newAnticipo }));
      }
    }
    if (onRefresh) {
      const r: any = await onRefresh();
      if (r && (r.id || r.order)) setLocalOrder((prev: any) => ({ ...prev, ...(r.order || r) }));
    }
  };

  const handleStatusChange = (s: OrderStatus) => {
    setLocalOrder((prev: any) => ({ ...prev, status: s }));
    if (onStatusChange) onStatusChange(s);
  };

  const openNotaModal = () => { setNotaDraft(localOrder.private_notes || ''); setShowNotaModal(true); };
  const openDiagModal = () => { setDiagDraft(localOrder.diagnostic || ''); setShowDiagModal(true); };

  const handleSaveNota = async () => {
    setSavingNota(true);
    try {
      const res: any = await orderAPI.update(localOrder.id, { private_notes: notaDraft });
      const updated = res?.data?.order || res?.data || { ...localOrder, private_notes: notaDraft };
      setLocalOrder((prev: any) => ({ ...prev, ...updated, private_notes: notaDraft }));
      setShowNotaModal(false);
      if (onRefresh) {
        const fresh: any = await onRefresh();
        if (fresh && fresh.id) setLocalOrder((prev: any) => ({ ...prev, ...fresh }));
      }
    } catch (e: any) { alert(e.response?.data?.error || 'Error guardando nota privada'); }
    finally { setSavingNota(false); }
  };

  const handleSaveDiag = async () => {
    setSavingDiag(true);
    try {
      const res: any = await orderAPI.update(localOrder.id, { diagnostic: diagDraft });
      const updated = res?.data?.order || res?.data || { ...localOrder, diagnostic: diagDraft };
      setLocalOrder((prev: any) => ({ ...prev, ...updated, diagnostic: diagDraft }));
      setShowDiagModal(false);
      if (onRefresh) {
        const fresh: any = await onRefresh();
        if (fresh && fresh.id) setLocalOrder((prev: any) => ({ ...prev, ...fresh }));
      }
    } catch (e: any) { alert(e.response?.data?.error || 'Error guardando diagnóstico'); }
    finally { setSavingDiag(false); }
  };

  // FIX ABONO A CAJA - si el padre no pasa onAbonoEnCaja, no se pierde el abono
  const handleAbonoEnCaja = (pending: any) => {
    try { localStorage.setItem('pendingAbono', JSON.stringify(pending)); } catch {}
    setShowAbono(false);
    if (onAbonoEnCaja) {
      onClose();
      onAbonoEnCaja(pending);
    } else {
      // Fallback: avisa a cualquier padre que escuche y cierra el detalle
      window.dispatchEvent(new CustomEvent('abono-en-caja', { detail: pending }));
      onClose();
    }
  };

  const currentOrder = localOrder;

  const diagPlantillas = [
    'Pantalla dañada, requiere cambio de display.',
    'Batería inflada / no retiene carga, requiere cambio de batería.',
    'No enciende, posible falla en placa / centro de carga.',
    'Centro de carga dañado, requiere cambio de puerto.',
    'Falla de software, requiere formateo / reinstalación.',
    'Cámara / bocina / micrófono con falla, requiere revisión.',
    'Equipo mojado, requiere limpieza y revisión de placa.',
    'Sin falla detectada en revisión, equipo funciona correctamente.',
  ];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4" onClick={onClose}>
      <div className="min-h-full flex items-center justify-center">
      <div className="card w-full max-w-2xl max-h- my-auto flex flex-col overflow-hidden bg-white rounded-xl" onClick={(e) => e.stopPropagation()}>
        <div className="px-6 py-4 border-b flex items-center justify-between shrink-0 bg-white">
          <div>
            <div className="flex items-center gap-3">
              <span className="text-lg font-bold text-primary-600">{currentOrder.folio}</span>
              <span className={`badge ${ORDER_STATUS_CONFIG[currentOrder.status as OrderStatus].color}`}>{ORDER_STATUS_CONFIG[currentOrder.status as OrderStatus].label}</span>
              {pagado && <span className="text-xs bg-green-600 text-white px-2 py-0.5 rounded font-bold flex items-center gap-1"><Check className="w-3 h-3" />Pagado</span>}
              {isNoWarranty && <span className="text-xs bg-gray-200 text-gray-700 px-2 py-0.5 rounded font-bold flex items-center gap-1"><Ban className="w-3 h-3" />Sin garantía</span>}
            </div>
            <p className="text-sm text-ink-500">{currentOrder.customer_name} · {currentOrder.device_brand} {currentOrder.device_model} {(currentOrder as any).imei ? `· ${(currentOrder as any).imei}` : ''}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex gap-1 px-6 pt-2 border-b overflow-x-auto shrink-0 bg-white">
          {([
            { key: 'info', label: 'Info', icon: FileText },
            { key: 'diagnostic', label: 'Diagnóstico', icon: Wrench },
            { key: 'parts', label: 'Refacciones', icon: Package },
            { key: 'warranty', label: 'Garantía', icon: Shield },
            { key: 'evidencia', label: 'Evidencia', icon: Camera }
          ] as const).map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setActiveTab(key)} className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${activeTab === key? 'border-primary-600 text-primary-600' : 'border-transparent text-ink-500 hover:text-ink-700'}`}><Icon className="w-4 h-4" /> {label}</button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 min-h-0">
          {activeTab === 'info' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><p className="text-xs text-ink-400 uppercase font-semibold">Cliente</p><p className="text-sm font-medium">{currentOrder.customer_name}</p></div>
                <div><p className="text-xs text-ink-400 uppercase font-semibold">Teléfono</p><p className="text-sm font-medium flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {currentOrder.customer_phone || 'Sin teléfono'}</p></div>
                <div><p className="text-xs text-ink-400 uppercase font-semibold">Dispositivo</p><p className="text-sm font-medium">{currentOrder.device_type}</p></div>
                <div><p className="text-xs text-ink-400 uppercase font-semibold">Marca/Modelo</p><p className="text-sm font-medium">{currentOrder.device_brand} {currentOrder.device_model}</p></div>
                <div className="bg-gray-50 rounded-lg p-2 border"><p className="text-xs text-ink-400 uppercase font-semibold flex items-center gap-1"><Hash className="w-3 h-3"/> IMEI / Serie</p><p className="text-sm font-mono font-bold">{(currentOrder as any).imei || 'Sin IMEI'}</p></div>
                <div className="bg-gray-50 rounded-lg p-2 border"><p className="text-xs text-ink-400 uppercase font-semibold flex items-center gap-1"><Smartphone className="w-3 h-3"/> Color / Capacidad</p><p className="text-sm font-medium">{(currentOrder as any).device_color || 'No especificado'}</p></div>
                <div><p className="text-xs text-ink-400 uppercase font-semibold">Tipo de bloqueo</p><p className="text-sm font-medium flex items-center gap-1"><Lock className="w-3.5 h-3.5" /> {currentOrder.lock_type || 'Sin bloqueo'}</p></div>
                <div><p className="text-xs text-ink-400 uppercase font-semibold">Garantía</p><p className={`text-sm font-medium ${isNoWarranty ? 'text-gray-500 font-bold' : ''}`}>{isNoWarranty ? 'Sin garantía (0 días)' : `${currentOrder.warranty_value} ${currentOrder.warranty_unit}`}</p></div>
              </div>
              {currentOrder.promised_at && (() => { const p = getPromisedInfo(currentOrder); if (!p) return null; return (
                <div className={`rounded-lg p-3 border-2 ${p.overdue ? 'bg-red-50 border-red-400' : 'bg-purple-50 border-purple-200'}`}>
                  <p className={`text-xs uppercase font-bold flex items-center gap-1 ${p.overdue ? 'text-red-700' : 'text-purple-700'}`}><Calendar className="w-3.5 h-3.5"/> Fecha prometida</p>
                  <p className={`text-sm font-bold mt-1 ${p.overdue ? 'text-red-800' : 'text-purple-800'}`}>{formatDateTime(currentOrder.promised_at)} · {p.text}</p>
                  {p.overdue && <p className="text-xs text-red-600 mt-1 font-bold">⚠ Esta orden está atrasada, priorizar!</p>}
                </div>
              ); })()}
              {currentOrder.lock_code && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-center justify-between">
                  <div><p className="text-xs text-amber-700 uppercase font-semibold flex items-center gap-1"><KeyRound className="w-3.5 h-3.5"/> Código / Contraseña</p><p className="text-sm font-mono font-bold mt-1">{showLockCode ? currentOrder.lock_code : '••••••••'}</p></div>
                  <button onClick={() => setShowLockCode(!showLockCode)} className="p-2 rounded-lg bg-white border hover:bg-amber-100">{showLockCode ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}</button>
                </div>
              )}
              <div><p className="text-xs text-ink-400 uppercase font-semibold mb-1">Problema reportado</p><p className="text-sm bg-ink-50 rounded-lg p-3">{currentOrder.problem_description || 'Sin descripción'}</p></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-ink-50 rounded-lg p-3 text-center"><p className="text-xs text-ink-400">Refacciones</p><p className="text-lg font-bold">{formatCurrency(currentOrder.cost_parts || 0)}</p></div>
                <div className="bg-ink-50 rounded-lg p-3 text-center"><p className="text-xs text-ink-400">Mano obra</p><p className="text-lg font-bold">{formatCurrency(currentOrder.cost_labor || 0)}</p></div>
                <div className="bg-blue-50 rounded-lg p-3 text-center"><p className="text-xs text-blue-600">Anticipo / Pagado</p><p className="text-lg font-bold text-blue-700">{formatCurrency(anticipo)}</p></div>
                <div className="bg-primary-50 rounded-lg p-3 text-center"><p className="text-xs text-primary-600">Total</p><p className="text-lg font-bold text-primary-700">{formatCurrency(total)}</p></div>
              </div>
              {pagado ? (
                <div className="bg-green-600 text-white rounded-xl p-4 text-center font-bold flex items-center justify-center gap-2 text-lg"><Check className="w-6 h-6" /> Pagado completo ✅</div>
              ) : (
                <div className="bg-orange-50 border-2 border-orange-200 rounded-xl p-4 space-y-3">
                  <div className="text-center"><p className="text-xs text-orange-600 font-semibold uppercase">Resta por pagar</p><p className="text-3xl font-bold text-orange-700">{formatCurrency(saldo)}</p></div>
                  <div className="flex gap-2">
                    <button onClick={() => setShowAbono(true)} className="flex-1 bg-green-600 hover:bg-green-700 text-white py-3 rounded-lg text-base font-bold flex items-center justify-center gap-2"><DollarSign className="w-5 h-5" /> Abonar</button>
                    <button onClick={() => onPagarResto(currentOrder)} className="btn-primary flex-1 py-3 text-base flex items-center justify-center gap-2"><Wallet className="w-5 h-5" /> Pagar {formatCurrency(saldo)} en caja</button>
                  </div>
                  <p className="text-xs text-center text-orange-600">Abonar = pago parcial (ej: $5). Pagar en caja = liquidar todo el resto.</p>
                </div>
              )}
              {payments.length > 0 && (
                <div className="bg-white border rounded-xl p-4 space-y-2">
                  <h4 className="font-bold text-sm flex items-center gap-2"><DollarSign className="w-4 h-4 text-green-600" /> Historial de pagos</h4>
                  {payments.map((p: any) => (
                    <div key={p.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2 text-sm">
                      <div>
                        <p className="font-bold text-green-700">+ {formatCurrency(p.amount)} <span className="text-xs font-normal text-gray-500">• {p.payment_method}</span></p>
                        <p className="text-xs text-gray-500">{new Date(p.created_at).toLocaleString('es-MX')} {p.note ? `• ${p.note}` : ''}</p>
                      </div>
                      <span className="text-xs font-bold text-gray-600">Resta: {formatCurrency(p.balance_after)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'diagnostic' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button onClick={openDiagModal} className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl p-4 text-left transition-colors">
                  <div className="flex items-center gap-2 font-bold text-sm"><ClipboardList className="w-5 h-5" /> Diagnóstico del técnico</div>
                  <p className="text-xs text-blue-100 mt-1">Se usará para mensajes automáticos y rastreo del cliente.</p>
                  <p className="text-xs font-bold mt-2 bg-white/20 rounded-lg px-2 py-1 inline-block">{currentOrder.diagnostic ? '✏ Editar diagnóstico' : '+ Agregar diagnóstico'}</p>
                </button>
                <button onClick={openNotaModal} className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl p-4 text-left transition-colors">
                  <div className="flex items-center gap-2 font-bold text-sm"><StickyNote className="w-5 h-5" /> Notas privadas</div>
                  <p className="text-xs text-amber-100 mt-1">Solo interno. Nunca se muestra al cliente.</p>
                  <p className="text-xs font-bold mt-2 bg-black/20 rounded-lg px-2 py-1 inline-block">{currentOrder.private_notes ? '✏ Editar nota' : '+ Agregar nota'}</p>
                </button>
              </div>

              <div>
                <p className="text-xs text-ink-400 uppercase font-semibold mb-1 flex items-center gap-1"><ClipboardList className="w-3.5 h-3.5" /> Diagnóstico técnico <span className="normal-case font-normal text-blue-600">• visible para rastreo / mensajes</span></p>
                <p className="text-sm bg-blue-50 border border-blue-200 rounded-lg p-3 min-h-">{currentOrder.diagnostic || 'Sin diagnóstico aún. Pulsa "Agregar diagnóstico" arriba.'}</p>
              </div>
              <div>
                <p className="text-xs text-ink-400 uppercase font-semibold mb-1 flex items-center gap-1"><StickyNote className="w-3.5 h-3.5" /> Notas privadas <span className="normal-case font-normal text-amber-600">• solo taller, no se comparte</span></p>
                <p className="text-sm bg-amber-50 rounded-lg p-3 border border-amber-200 min-h-">{currentOrder.private_notes || 'Sin notas privadas. Pulsa "Agregar nota" arriba.'}</p>
              </div>

              <div className="bg-gray-50 border rounded-xl p-3 text-xs text-gray-500 flex gap-2">
                <History className="w-4 h-4 shrink-0" />
                <span>Cuando implementemos mensajes automáticos y rastreo, el sistema usará solo el <b className="text-gray-700">Diagnóstico del técnico</b> + estado. Las <b className="text-gray-700">Notas privadas</b> nunca saldrán del taller.</span>
              </div>
            </div>
          )}

          {activeTab === 'parts' && (
            <div className="space-y-4">
              <h4 className="font-bold text-sm flex items-center gap-2"><Package className="w-4 h-4" /> Refacciones usadas</h4>
              {(currentOrder.parts_used?.length > 0 || currentOrder.OrderParts?.length > 0) ? <div className="space-y-2">{(currentOrder.OrderParts || currentOrder.parts_used).map((part: any, i: number) => (<div key={part.id || i} className="flex items-center justify-between bg-ink-50 rounded-lg px-3 py-2.5 border"><div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{part.product_name}</p><p className="text-xs text-ink-500">{part.quantity} × {formatCurrency(part.unit_cost)} = {formatCurrency(part.unit_cost * part.quantity)}</p></div><div className="flex items-center gap-2 ml-3"><span className="text-sm font-bold">{formatCurrency(part.unit_cost * part.quantity)}</span><button onClick={() => onRemovePart(currentOrder.id, part.id)} className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 border border-red-200"><X className="w-4 h-4" /></button></div></div>))}</div> : <p className="text-sm text-ink-400 text-center py-8 bg-ink-50 rounded-lg">No se han usado refacciones</p>}
              <button onClick={() => setShowPartPicker(true)} className="btn-secondary w-full flex items-center justify-center gap-2"><Plus className="w-4 h-4" /> Agregar refacción</button>
            </div>
          )}
          {activeTab === 'warranty' && (
            <div className="space-y-4">
              <div className={`rounded-lg p-4 ${isNoWarranty ? 'bg-gray-100 border-2 border-gray-300' : 'bg-ink-50'}`}>
                <div className="flex items-center gap-2 mb-3">{isNoWarranty ? <Ban className="w-5 h-5 text-gray-500" /> : <Shield className="w-5 h-5 text-primary-600" />}<h3 className="font-bold">Garantía del servicio</h3></div>
                <div className="grid grid-cols-2 gap-4"><div><p className="text-xs text-ink-400 uppercase font-semibold">Período</p><p className={`text-lg font-bold ${isNoWarranty ? 'text-gray-600' : ''}`}>{isNoWarranty ? 'Sin garantía' : `${currentOrder.warranty_value} ${currentOrder.warranty_unit || 'Días'}`}</p></div>{currentOrder.delivered_at && !isNoWarranty && <div><p className="text-xs text-ink-400 uppercase font-semibold">Entregado</p><p className="text-sm font-medium">{formatDateTime(currentOrder.delivered_at)}</p></div>}<div><p className="text-xs text-ink-400 uppercase font-semibold">Bloqueo</p><p className="text-sm font-medium">{currentOrder.lock_type}</p></div></div>
              </div>
              {!isNoWarranty && currentOrder.warranty_ends_at ? <div className={`rounded-lg p-4 border-2 ${warrantyInfo?.expired? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}><div className="flex items-center gap-2 mb-2"><Calendar className={`w-5 h-5 ${warrantyInfo?.expired? 'text-red-600' : 'text-green-600'}`} /><p className="text-sm font-semibold">Vence el</p></div><p className={`text-2xl font-bold ${warrantyInfo?.expired? 'text-red-700' : 'text-green-700'}`}>{formatDateTime(currentOrder.warranty_ends_at)}</p><p className={`text-xs mt-1 ${warrantyInfo?.expired? 'text-red-600' : 'text-green-600'}`}>{warrantyInfo?.text}</p></div> : isNoWarranty ? <div className="bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg p-6 text-center"><Ban className="w-10 h-10 text-gray-400 mx-auto mb-2" /><p className="font-bold text-gray-600">Servicio sin garantía</p></div> : <p className="text-sm text-ink-400 text-center py-6 bg-ink-50 rounded-lg">La garantía se activa cuando cambias el estado a "Entregado"</p>}
            </div>
          )}
          {activeTab === 'evidencia' && <EvidenciaTabContent ordenId={currentOrder.id} />}
        </div>

        <div className="border-t p-4 space-y-3 bg-white shrink-0">
          <div className="flex items-center gap-2 flex-wrap"><span className="text-sm text-ink-500 font-medium">Cambiar estado:</span>{(['por_revisar', 'en_reparacion', 'esperando_refaccion', 'listo', 'entregado'] as OrderStatus[]).map((s) => (<button key={s} onClick={() => handleStatusChange(s)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${currentOrder.status === s? ORDER_STATUS_CONFIG[s].color : 'bg-ink-100 text-ink-500'}`}>{ORDER_STATUS_CONFIG[s].label}</button>))}</div>
          <div className="flex gap-2"><button onClick={() => onDelete(currentOrder.id)} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-50 text-red-600 border border-red-200 font-semibold hover:bg-red-100"><Trash2 className="w-4 h-4" /> Eliminar</button><button onClick={onClose} className="flex-1 btn-secondary">Cerrar</button></div>
        </div>
      </div>
      </div>

      {showAbono && (
        <PartialPaymentModal
          order={currentOrder}
          onClose={() => setShowAbono(false)}
          onPaid={handlePaid}
          onGoToCaja={handleAbonoEnCaja}
        />
      )}

      {showDiagModal && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/60 p-4" onClick={() => setShowDiagModal(false)}>
          <div className="min-h-full flex items-center justify-center">
            <div className="w-full max-w-lg bg-white rounded-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
              <div className="px-5 py-4 border-b flex items-center justify-between bg-blue-600 text-white">
                <div><h3 className="font-bold flex items-center gap-2"><ClipboardList className="w-5 h-5" /> Diagnóstico del técnico</h3><p className="text-xs text-blue-100">{currentOrder.folio} · {currentOrder.customer_name}</p></div>
                <button onClick={() => setShowDiagModal(false)} className="p-1 hover:bg-white/20 rounded"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-5 space-y-3">
                <p className="text-xs bg-blue-50 border border-blue-200 text-blue-700 rounded-lg p-2 flex gap-1"><Send className="w-3.5 h-3.5 shrink-0" /> Este texto SÍ se usará después para mensajes automáticos y rastreo del cliente. Escribe claro, sin precios internos ni groserías.</p>
                <textarea value={diagDraft} onChange={(e) => setDiagDraft(e.target.value)} rows={5} autoFocus placeholder="Ej: Se revisó el equipo, la pantalla está estrellada y el táctil no responde. Requiere cambio de display completo..." className="w-full border rounded-lg px-3 py-2 text-sm" />
                <div>
                  <p className="text-xs font-bold text-gray-500 mb-1">Plantillas rápidas (pulsa para usar):</p>
                  <div className="flex flex-wrap gap-1.5">{diagPlantillas.map((t) => (<button key={t} onClick={() => setDiagDraft(t)} className="text-xs bg-gray-100 hover:bg-blue-100 hover:text-blue-700 border rounded-full px-2.5 py-1 text-left">{t}</button>))}</div>
                </div>
                <p className="text-xs text-gray-400 text-right">{diagDraft.length} caracteres</p>
              </div>
              <div className="border-t p-4 flex gap-2 bg-white">
                <button onClick={() => setShowDiagModal(false)} className="flex-1 py-2.5 rounded-lg bg-gray-100 font-semibold">Cancelar</button>
                <button onClick={handleSaveDiag} disabled={savingDiag} className="flex-[2] py-2.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"><Save className="w-4 h-4" /> {savingDiag ? 'Guardando...' : 'Guardar diagnóstico'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showNotaModal && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/60 p-4" onClick={() => setShowNotaModal(false)}>
          <div className="min-h-full flex items-center justify-center">
            <div className="w-full max-w-lg bg-white rounded-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
              <div className="px-5 py-4 border-b flex items-center justify-between bg-amber-500 text-white">
                <div><h3 className="font-bold flex items-center gap-2"><StickyNote className="w-5 h-5" /> Notas privadas</h3><p className="text-xs text-amber-100">{currentOrder.folio} · {currentOrder.customer_name}</p></div>
                <button onClick={() => setShowNotaModal(false)} className="p-1 hover:bg-black/10 rounded"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-5 space-y-3">
                <p className="text-xs bg-amber-50 border border-amber-200 text-amber-700 rounded-lg p-2">🔒 Solo interno del taller. Nunca se muestra al cliente ni se usa en mensajes automáticos.</p>
                <textarea value={notaDraft} onChange={(e) => setNotaDraft(e.target.value)} rows={5} autoFocus placeholder="Ej: Cliente dice que ya lo llevó a otro taller. Revisar con cuidado el conector. No prometer entrega hoy..." className="w-full border rounded-lg px-3 py-2 text-sm bg-amber-50/50" />
                <p className="text-xs text-gray-400 text-right">{notaDraft.length} caracteres</p>
              </div>
              <div className="border-t p-4 flex gap-2 bg-white">
                <button onClick={() => setShowNotaModal(false)} className="flex-1 py-2.5 rounded-lg bg-gray-100 font-semibold">Cancelar</button>
                <button onClick={handleSaveNota} disabled={savingNota} className="flex-[2] py-2.5 rounded-lg bg-amber-500 text-white font-bold hover:bg-amber-600 disabled:opacity-50 flex items-center justify-center gap-2"><Save className="w-4 h-4" /> {savingNota ? 'Guardando...' : 'Guardar nota privada'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPartPicker && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={() => setShowPartPicker(false)}>
          <div className="card w-full max-w-md p-5 max-h- flex flex-col bg-white rounded-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3"><h3 className="font-bold">Agregar refacción</h3><button onClick={() => setShowPartPicker(false)}><X className="w-4 h-4" /></button></div>
            <div className="flex items-center gap-2 mb-3"><label className="text-sm">Cantidad:</label><input type="number" min="1" value={partQty} onChange={(e) => setPartQty(Math.max(1, parseInt(e.target.value) || 1))} className="input w-20" /></div>
            <div className="flex-1 overflow-auto space-y-2">{products.map((p: any) => (<button key={p.id} onClick={() => { onAddPart(p.id, partQty); setShowPartPicker(false); }} disabled={p.stock <= 0} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg border hover:bg-primary-50 text-left disabled:opacity-50"><div><p className="text-sm font-medium">{p.name}</p><p className="text-xs">Stock: {p.stock} · {formatCurrency(p.cost_price)}</p></div><ChevronRight className="w-4 h-4" /></button>))}</div>
          </div>
        </div>
      )}
    </div>
  );
}

function EvidenciaTabContent({ ordenId }: { ordenId: string }) {
  const [tipoActivo, setTipoActivo] = useState<'ingreso'|'durante'|'salida'>('ingreso');
  const [datos, setDatos] = useState<any>({ ingreso: [], durante: [], salida: [] });
  const [nota, setNota] = useState(''); const [preview, setPreview] = useState<string | null>(null); const [uploading, setUploading] = useState(false);
  const cargar = async () => { try { const res = await evidenciaAPI.list(ordenId); setDatos(res.data); } catch (e) { console.error(e); } };
  useEffect(() => { cargar(); }, [ordenId]);
  const subir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return; setUploading(true);
    const fd = new FormData(); fd.append('foto', file); fd.append('orden_id', ordenId); fd.append('tipo', tipoActivo); fd.append('nota', nota);
    try { await evidenciaAPI.upload(fd); setNota(''); e.target.value = ''; await cargar(); } catch (err: any) { alert(err.response?.data?.error || 'Error'); } finally { setUploading(false); }
  };
  const borrar = async (id: string) => { if (!confirm('¿Borrar foto?')) return; await evidenciaAPI.delete(id); await cargar(); };
  const fotos = datos[tipoActivo] || [];
  return (
    <div className="space-y-4">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3"><p className="text-xs text-blue-700 font-semibold flex items-center gap-1"><Camera className="w-4 h-4"/> Evidencia fotográfica</p><p className="text-xs text-blue-600 mt-1">Te protege de reclamos "ya venía rayado".</p></div>
      <div className="flex gap-2 flex-wrap">{(['ingreso','durante','salida'] as const).map(t => (<button key={t} onClick={() => setTipoActivo(t)} className={`px-3 py-1.5 rounded-full text-sm border font-semibold ${tipoActivo===t ? 'bg-gray-900 text-white border-gray-900' : 'bg-gray-50 text-gray-600'}`}>{t==='ingreso' ? 'Ingreso' : t==='durante' ? 'Durante' : 'Salida'} ({datos[t]?.length || 0})</button>))}</div>
      <div className="flex gap-2 flex-wrap"><label className="bg-blue-600 text-white px-4 py-2 rounded-lg cursor-pointer font-semibold text-sm hover:bg-blue-700">{uploading ? 'Subiendo...' : '📷 Tomar / Subir foto'}<input type="file" accept="image/*" capture="environment" hidden onChange={subir} disabled={uploading} /></label><input value={nota} onChange={e=>setNota(e.target.value)} placeholder="Nota: pantalla estrellada..." className="flex-1 min-w- border rounded-lg px-3 py-2 text-sm" maxLength={100} /></div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">{fotos.length===0 && <p className="col-span-full text-center text-gray-400 py-8 text-sm border-2 border-dashed rounded-xl">No hay fotos en {tipoActivo}</p>}{fotos.map((f: any) => (<div key={f.id} className="border rounded-xl overflow-hidden relative bg-gray-50"><img src={`/${f.thumbnail_url || f.url}`} className="w-full h-32 object-cover cursor-pointer" onClick={()=>setPreview(`/${f.url}`)} loading="lazy" /><button onClick={()=>borrar(f.id)} className="absolute top-1 right-1 bg-black/70 text-white rounded-full w-6 h-6 flex items-center justify-center hover:bg-red-600"><X size={12}/></button><div className="p-2 text- text-gray-600"><div>{new Date(f.created_at).toLocaleString()}</div>{f.nota && <div className="font-semibold text-gray-900 truncate">{f.nota}</div>}</div></div>))}</div>
      {preview && <div className="fixed inset-0 bg-black/80 z-[70] flex items-center justify-center p-4" onClick={()=>setPreview(null)}><img src={preview} className="max-w-full max-h-full rounded-xl" /><button className="absolute top-4 right-4 text-white bg-black/50 rounded-full p-2"><X/></button></div>}
    </div>
  );
}