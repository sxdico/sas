// src/components/EditOrderModal.tsx
import { useState, useEffect } from 'react';
import { X, Save, User, Phone, Smartphone, Hash, Wrench, FileText, DollarSign, Shield, Lock, Calendar, AlertTriangle } from 'lucide-react';
import { orderAPI } from '@/api/client';
import { formatCurrency } from '@/utils/permissions';

export default function EditOrderModal({ order, onClose, onSaved }: { order: any; onClose: () => void; onSaved: (updated: any) => void }) {
  const [form, setForm] = useState<any>({
    customer_name: '',
    customer_phone: '',
    device_type: 'Smartphone',
    device_brand: '',
    device_model: '',
    imei: '',
    device_color: '',
    problem_description: '',
    diagnostic: '',
    private_notes: '',
    cost_parts: 0,
    cost_labor: 0,
    total: 0,
    advance_payment: 0,
    priority: 'normal',
    lock_type: 'Sin bloqueo',
    lock_code: '',
    warranty_value: 10,
    warranty_unit: 'Días',
    promised_at: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!order) return;
    setForm({
      customer_name: order.customer_name || '',
      customer_phone: order.customer_phone || '',
      device_type: order.device_type || 'Smartphone',
      device_brand: order.device_brand || '',
      device_model: order.device_model || '',
      imei: order.imei || '',
      device_color: order.device_color || '',
      problem_description: order.problem_description || '',
      diagnostic: order.diagnostic || '',
      private_notes: order.private_notes || '',
      cost_parts: Number(order.cost_parts || 0),
      cost_labor: Number(order.cost_labor || 0),
      total: Number(order.total || 0),
      advance_payment: Number(order.advance_payment || 0),
      priority: order.priority || 'normal',
      lock_type: order.lock_type || 'Sin bloqueo',
      lock_code: order.lock_code || '',
      warranty_value: Number(order.warranty_value ?? 10),
      warranty_unit: order.warranty_unit || 'Días',
      promised_at: order.promised_at ? new Date(order.promised_at).toISOString().slice(0, 16) : '',
    });
    setError('');
  }, [order]);

  const set = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }));
  const resto = Math.max(0, Number(form.total || 0) - Number(form.advance_payment || 0));

  const recalcTotal = (parts: number, labor: number) => setForm((p: any) => ({ ...p, cost_parts: parts, cost_labor: labor, total: Number(parts) + Number(labor) }));

  const handleSave = async () => {
    setError('');
    if (!form.customer_name.trim()) { setError('El nombre del cliente es obligatorio'); return; }
    if (Number(form.total) < 0) { setError('El total no puede ser negativo'); return; }
    if (Number(form.advance_payment) < 0) { setError('El anticipo no puede ser negativo'); return; }
    if (Number(form.advance_payment) > Number(form.total)) { setError(`El anticipo no puede ser mayor al total ${formatCurrency(form.total)}`); return; }
    setLoading(true);
    try {
      const payload = {
        ...form,
        cost_parts: Number(form.cost_parts || 0),
        cost_labor: Number(form.cost_labor || 0),
        total: Number(form.total || 0),
        advance_payment: Number(form.advance_payment || 0),
        warranty_value: Number(form.warranty_value || 0),
        promised_at: form.promised_at ? new Date(form.promised_at).toISOString() : null,
      };
      const res: any = await orderAPI.update(order.id, payload);
      const updated = res?.data?.order || res?.data || { ...order, ...payload };
      onSaved(updated);
      onClose();
    } catch (e: any) {
      setError(e.response?.data?.error || e.response?.data?.message || 'Error al guardar cambios');
    } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/50 p-4" onClick={onClose}>
      <div className="min-h-full flex items-center justify-center">
        <div className="w-full max-w-2xl max-h- my-auto flex flex-col bg-white rounded-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
          <div className="px-6 py-4 border-b flex items-center justify-between shrink-0 bg-white">
            <div>
              <h3 className="font-bold text-lg">Editar orden <span className="text-blue-600">{order?.folio}</span></h3>
              <p className="text-xs text-gray-500">Corrige cliente, equipo, notas, precios y garantía sin borrar la orden.</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 min-h-0 space-y-5">
            <div>
              <h4 className="font-bold text-sm flex items-center gap-2 mb-2"><User className="w-4 h-4" /> Cliente</h4>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-semibold text-gray-500">Nombre *</label><input value={form.customer_name} onChange={(e) => set('customer_name', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" placeholder="Nombre del cliente" /></div>
                <div><label className="text-xs font-semibold text-gray-500 flex items-center gap-1"><Phone className="w-3 h-3" /> Teléfono</label><input value={form.customer_phone} onChange={(e) => set('customer_phone', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" placeholder="Teléfono" /></div>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-sm flex items-center gap-2 mb-2"><Smartphone className="w-4 h-4" /> Equipo</h4>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-semibold text-gray-500">Tipo de dispositivo</label><select value={form.device_type} onChange={(e) => set('device_type', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1"><option>Smartphone</option><option>Tablet</option><option>Laptop</option><option>PC</option><option>Consola</option><option>Smartwatch</option><option>Otro</option></select></div>
                <div><label className="text-xs font-semibold text-gray-500">Marca</label><input value={form.device_brand} onChange={(e) => set('device_brand', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" placeholder="【entity-Samsung¦canonical_name=Samsung】, 【entity-Apple¦canonical_name=Apple】..." /></div>
                <div><label className="text-xs font-semibold text-gray-500">Modelo</label><input value={form.device_model} onChange={(e) => set('device_model', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" placeholder="A06, iPhone 11..." /></div>
                <div><label className="text-xs font-semibold text-gray-500 flex items-center gap-1"><Hash className="w-3 h-3" /> IMEI / Serie</label><input value={form.imei} onChange={(e) => set('imei', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1 font-mono" placeholder="IMEI o serie" /></div>
                <div><label className="text-xs font-semibold text-gray-500">Color / Capacidad</label><input value={form.device_color} onChange={(e) => set('device_color', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" placeholder="Negro 128GB..." /></div>
                <div><label className="text-xs font-semibold text-gray-500">Prioridad</label><select value={form.priority} onChange={(e) => set('priority', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1"><option value="baja">Baja</option><option value="normal">Normal</option><option value="alta">Alta</option><option value="urgente">Urgente</option><option value="garantia">Garantía</option></select></div>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-sm flex items-center gap-2 mb-2"><FileText className="w-4 h-4" /> Notas / Descripción</h4>
              <div className="space-y-3">
                <div><label className="text-xs font-semibold text-gray-500">Problema reportado</label><textarea value={form.problem_description} onChange={(e) => set('problem_description', e.target.value)} rows={2} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" placeholder="Lo que reporta el cliente..." /></div>
                <div><label className="text-xs font-semibold text-gray-500 flex items-center gap-1"><Wrench className="w-3 h-3" /> Diagnóstico técnico</label><textarea value={form.diagnostic} onChange={(e) => set('diagnostic', e.target.value)} rows={2} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" placeholder="Diagnóstico..." /></div>
                <div><label className="text-xs font-semibold text-gray-500">Notas privadas (no se muestran al cliente)</label><textarea value={form.private_notes} onChange={(e) => set('private_notes', e.target.value)} rows={2} className="w-full border rounded-lg px-3 py-2 text-sm mt-1 bg-amber-50" placeholder="Notas internas..." /></div>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-sm flex items-center gap-2 mb-2"><DollarSign className="w-4 h-4" /> Precios / Pagos</h4>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-semibold text-gray-500">Refacciones</label><input type="number" min="0" step="0.01" value={form.cost_parts} onChange={(e) => recalcTotal(Number(e.target.value || 0), Number(form.cost_labor || 0))} className="w-full border rounded-lg px-3 py-2 text-sm mt-1 font-bold" /></div>
                <div><label className="text-xs font-semibold text-gray-500">Mano de obra</label><input type="number" min="0" step="0.01" value={form.cost_labor} onChange={(e) => recalcTotal(Number(form.cost_parts || 0), Number(e.target.value || 0))} className="w-full border rounded-lg px-3 py-2 text-sm mt-1 font-bold" /></div>
                <div><label className="text-xs font-semibold text-gray-500">Total</label><input type="number" min="0" step="0.01" value={form.total} onChange={(e) => set('total', Number(e.target.value || 0))} className="w-full border rounded-lg px-3 py-2 text-sm mt-1 font-bold text-blue-700 bg-blue-50" /></div>
                <div><label className="text-xs font-semibold text-gray-500">Anticipo / Pagado</label><input type="number" min="0" step="0.01" value={form.advance_payment} onChange={(e) => set('advance_payment', Number(e.target.value || 0))} className="w-full border rounded-lg px-3 py-2 text-sm mt-1 font-bold" /></div>
              </div>
              <div className="flex justify-between bg-orange-50 border border-orange-200 rounded-lg p-3 mt-3 text-sm"><span>Resta por pagar:</span><b className="text-orange-700">{formatCurrency(resto)}</b></div>
              <p className="text- text-gray-500 mt-1">Si cambias refacciones o mano de obra, el total se recalcula solo. Puedes ajustar el total manualmente si lo necesitas.</p>
            </div>

            <div>
              <h4 className="font-bold text-sm flex items-center gap-2 mb-2"><Lock className="w-4 h-4" /> Bloqueo / Garantía / Entrega</h4>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-semibold text-gray-500">Tipo de bloqueo</label><select value={form.lock_type} onChange={(e) => set('lock_type', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1"><option>Sin bloqueo</option><option>Patrón</option><option>PIN</option><option>Contraseña</option><option>Cuenta Google</option><option>iCloud</option><option>MDM</option><option>Otro</option></select></div>
                <div><label className="text-xs font-semibold text-gray-500">Código / Contraseña</label><input value={form.lock_code} onChange={(e) => set('lock_code', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" placeholder="Código..." /></div>
                <div><label className="text-xs font-semibold text-gray-500 flex items-center gap-1"><Shield className="w-3 h-3" /> Garantía (valor)</label><input type="number" min="0" value={form.warranty_value} onChange={(e) => set('warranty_value', Number(e.target.value || 0))} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" /></div>
                <div><label className="text-xs font-semibold text-gray-500">Unidad garantía</label><select value={form.warranty_unit} onChange={(e) => set('warranty_unit', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1"><option>Días</option><option>Meses</option></select></div>
                <div className="col-span-2"><label className="text-xs font-semibold text-gray-500 flex items-center gap-1"><Calendar className="w-3 h-3" /> Fecha prometida</label><input type="datetime-local" value={form.promised_at} onChange={(e) => set('promised_at', e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1" /></div>
              </div>
            </div>

            {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {error}</p>}
          </div>

          <div className="border-t p-4 shrink-0 bg-white flex gap-2">
            <button onClick={onClose} disabled={loading} className="flex-1 py-2.5 rounded-lg bg-gray-100 font-semibold hover:bg-gray-200 disabled:opacity-50">Cancelar</button>
            <button onClick={handleSave} disabled={loading} className="flex-[2] py-2.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"><Save className="w-4 h-4" /> {loading ? 'Guardando...' : 'Guardar cambios'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}