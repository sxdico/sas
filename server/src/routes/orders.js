import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { RepairOrder, OrderPart, Product, Sale, SaleItem, InventoryMovement, OrderPayment } from '../models.js';
import { sequelize } from '../models.js';
import { authMiddleware, authorize, requireTenantId } from '../middleware/auth.js';

const router = Router();
router.use(authMiddleware);

router.get('/', authorize(['owner', 'technician']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const orders = await RepairOrder.findAll({
    where: { tenant_id: tenantId },
    include: [{ model: OrderPart, as: 'OrderParts' }],
    order: [['created_at', 'DESC']],
  });
  res.json({ orders });
});

router.post('/', authorize(['owner', 'technician']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  try {
    const lockType = req.body.lock_type || 'Sin bloqueo';
    const lockCode = req.body.lock_code?.trim() || null;
    if (['PIN','Contraseña'].includes(lockType) && !lockCode) {
      return res.status(400).json({ error: `El ${lockType} es obligatorio. Debes ingresar el código.` });
    }

    let warrantyVal = req.body.warranty_value;
    if (warrantyVal === undefined || warrantyVal === null || warrantyVal === '') {
      warrantyVal = 10;
    } else {
      warrantyVal = parseInt(warrantyVal);
      if (isNaN(warrantyVal)) warrantyVal = 10;
    }
    if (warrantyVal < 0) warrantyVal = 0;
    if (warrantyVal > 365) warrantyVal = 365;

    // ===== PROMISED_AT + PRIORITY =====
    let promisedAt = req.body.promised_at ? new Date(req.body.promised_at) : null;
    if (promisedAt && isNaN(promisedAt.getTime())) promisedAt = null;
    let priority = req.body.priority || 'normal';
    if (!['baja','normal','alta','urgente','garantia'].includes(priority)) priority = 'normal';

    const folio = `RP-${Date.now().toString().slice(-6)}`;
    const order = await RepairOrder.create({
      id: uuidv4(), tenant_id: tenantId, folio,
      customer_name: req.body.customer_name,
      customer_phone: req.body.customer_phone,
      device_type: req.body.device_type || 'Smartphone',
      device_brand: req.body.device_brand,
      device_model: req.body.device_model,
      problem_description: req.body.problem_description,
      status: 'por_revisar',
      technician_id: req.user.id,
      technician_name: req.user.name,
      cost_parts: 0,
      cost_labor: req.body.cost_labor || req.body.total || 0,
      total: req.body.total || 0,
      advance_payment: req.body.advance_payment || 0,
      lock_type: lockType,
      lock_code: lockCode,
      warranty_value: warrantyVal,
      warranty_unit: req.body.warranty_unit || 'Días',
      promised_at: promisedAt,
      priority: priority,
      imei: req.body.imei || null,
      device_color: req.body.device_color || null,
    });
    res.status(201).json({ order });
  } catch (err) {
    console.error('ERROR CREANDO ORDEN:', err);
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', authorize(['owner', 'technician']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const order = await RepairOrder.findOne({ where: { id: req.params.id, tenant_id: tenantId } });
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });
  const fields = ['customer_name','customer_phone','device_type','device_brand','device_model','problem_description','diagnostic','private_notes','cost_labor','total','advance_payment','lock_type','lock_code','warranty_value','warranty_unit','promised_at','priority','imei','device_color'];
  fields.forEach((f) => { 
    if (req.body[f]!== undefined) {
      if (f === 'warranty_value') {
        let v = parseInt(req.body[f]);
        if (!isNaN(v) && v >= 0) order[f] = v;
      } else if (f === 'promised_at') {
        if (req.body[f] === null || req.body[f] === '') {
          order[f] = null;
        } else {
          const d = new Date(req.body[f]);
          if (!isNaN(d.getTime())) order[f] = d;
        }
      } else if (f === 'priority') {
        if (['baja','normal','alta','urgente','garantia'].includes(req.body[f])) order[f] = req.body[f];
      } else {
        order[f] = req.body[f];
      }
    }
  });
  if (req.body.lock_type && !['PIN','Contraseña'].includes(req.body.lock_type)) {
    if (req.body.lock_code === undefined) order.lock_code = null;
  }
  await order.save();
  res.json({ order });
});

router.post('/:id/liquidate', authorize(['owner','technician','cashier']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const { payment_method } = req.body;
  const order = await RepairOrder.findOne({ where: { id: req.params.id, tenant_id: tenantId } });
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });
  const total = parseFloat(order.total || 0);
  const advance = parseFloat(order.advance_payment || 0);
  const resto = total - advance;
  if (resto <= 0) return res.status(400).json({ error: 'Esta orden ya está pagada' });
  const t = await sequelize.transaction();
  try {
    const count = await Sale.count({ where: { tenant_id: tenantId }, transaction: t });
    const folio = `V-${String(count + 1).padStart(3, '0')}`;
    const sale = await Sale.create({
      id: uuidv4(), tenant_id: tenantId, folio,
      subtotal: resto, discount: 0, total: resto,
      payment_method: payment_method || 'efectivo',
      cash_received: resto, change: 0,
      user_id: req.user.id, user_name: req.user.name,
      status: 'completed'
    }, { transaction: t });
    let anticipoProd = await Product.findOne({ where: { tenant_id: tenantId, sku: 'ANTICIPO' }, transaction: t });
    if (!anticipoProd) {
      anticipoProd = await Product.create({
        id: uuidv4(), tenant_id: tenantId, sku: 'ANTICIPO',
        name: 'Anticipo Orden Reparacion', sale_price: resto, cost_price: 0, stock: 999999, min_stock: 0,
      }, { transaction: t });
    }
    await SaleItem.create({
      id: uuidv4(), tenant_id: tenantId, sale_id: sale.id,
      product_id: anticipoProd.id,
      name: `Liquidación Orden ${order.folio} - ${order.customer_name}`,
      price: resto, quantity: 1, discount: 0,
    }, { transaction: t });
    order.advance_payment = total;
    await order.save({ transaction: t });
    await t.commit();
    res.json({ order, sale });
  } catch (err) {
    await t.rollback();
    console.error('ERROR LIQUIDANDO:', err);
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id/mark-paid', authorize(['owner','technician','cashier']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const order = await RepairOrder.findOne({ where: { id: req.params.id, tenant_id: tenantId } });
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });
  order.advance_payment = order.total;
  await order.save();
  res.json({ order });
});

router.put('/:id/status', authorize(['owner', 'technician']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const order = await RepairOrder.findOne({ where: { id: req.params.id, tenant_id: tenantId } });
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });
  const t = await sequelize.transaction();
  try {
    order.status = req.body.status;
    if (req.body.status === 'listo' &&!order.ready_at) order.ready_at = new Date();
    if (req.body.status === 'entregado' &&!order.delivered_at) {
      order.delivered_at = new Date();
      const wVal = parseInt(order.warranty_value);
      if (wVal > 0 && order.warranty_unit) {
        const entrega = new Date(order.delivered_at);
        if (order.warranty_unit === 'Días') entrega.setDate(entrega.getDate() + wVal);
        else entrega.setMonth(entrega.getMonth() + wVal);
        order.warranty_ends_at = entrega;
      } else {
        order.warranty_ends_at = null;
      }
    }
    await order.save({ transaction: t });
    await t.commit();
    res.json({ order });
  } catch (err) { await t.rollback(); res.status(500).json({ error: err.message }); }
});

router.post('/:id/parts', authorize(['owner', 'technician']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const { product_id, quantity } = req.body;
  const order = await RepairOrder.findOne({ where: { id: req.params.id, tenant_id: tenantId } });
  const product = await Product.findOne({ where: { id: product_id, tenant_id: tenantId } });
  if (!product || product.stock < quantity) return res.status(400).json({ error: 'Stock insuficiente' });
  const t = await sequelize.transaction();
  try {
    product.stock -= quantity; await product.save({ transaction: t });
    await InventoryMovement.create({
      id: uuidv4(), tenant_id: tenantId, product_id: product.id,
      type: 'out', quantity, reason: `Uso en orden ${order.folio}`,
      user_id: req.user.id, user_name: req.user.name,
    }, { transaction: t });
    const part = await OrderPart.create({ id: uuidv4(), tenant_id: tenantId, order_id: order.id, product_id, product_name: product.name, quantity, unit_cost: product.cost_price }, { transaction: t });
    order.cost_parts = parseFloat(order.cost_parts) + (product.cost_price * quantity);
    order.total = parseFloat(order.total || 0) + (product.cost_price * quantity);
    await order.save({ transaction: t });
    await t.commit();
    res.status(201).json({ part, order });
  } catch (err) { await t.rollback(); res.status(500).json({ error: err.message }); }
});

router.delete('/:id/parts/:partId', authorize(['owner', 'technician']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const { id, partId } = req.params;
  const order = await RepairOrder.findOne({ where: { id, tenant_id: tenantId } });
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });
  const part = await OrderPart.findOne({ where: { id: partId, order_id: id, tenant_id: tenantId } });
  if (!part) return res.status(404).json({ error: 'Refacción no encontrada en esta orden' });

  const t = await sequelize.transaction();
  try {
    const product = await Product.findOne({ where: { id: part.product_id, tenant_id: tenantId }, transaction: t });
    if (product) {
      product.stock += part.quantity;
      await product.save({ transaction: t });
      await InventoryMovement.create({
        id: uuidv4(), tenant_id: tenantId, product_id: product.id,
        type: 'in', quantity: part.quantity, reason: `Devolución de orden ${order.folio} - corrección`,
        user_id: req.user.id, user_name: req.user.name,
      }, { transaction: t });
    }
    const costToRemove = parseFloat(part.unit_cost) * parseInt(part.quantity);
    order.cost_parts = Math.max(0, parseFloat(order.cost_parts) - costToRemove);
    order.total = Math.max(0, parseFloat(order.total) - costToRemove);
    await order.save({ transaction: t });
    await part.destroy({ transaction: t });
    await t.commit();
    res.json({ message: 'Refacción eliminada', order });
  } catch (err) {
    await t.rollback();
    console.error('ERROR QUITANDO REFACCION:', err);
    res.status(500).json({ error: err.message });
  }
});

// ===== ABONOS / PAGOS PARCIALES =====
// GET /orders/:id/payments -> historial
router.get('/:id/payments', authorize(['owner', 'technician']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const payments = await OrderPayment.findAll({
    where: { order_id: req.params.id, tenant_id: tenantId },
    order: [['created_at', 'ASC']],
  });
  res.json({ payments });
});

// POST /orders/:id/payments -> abonar $5, $10, lo que te den
// Ej: total 20, pagado 10, abona 5 -> pagado 15, resta 5
router.post('/:id/payments', authorize(['owner', 'technician', 'cashier']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const { amount, payment_method = 'efectivo', note = '' } = req.body;
  const monto = parseFloat(amount) || 0;
  if (monto <= 0) return res.status(400).json({ error: 'El monto debe ser mayor a 0' });

  const order = await RepairOrder.findOne({ where: { id: req.params.id, tenant_id: tenantId } });
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });

  const total = parseFloat(order.total || 0);
  const pagadoAntes = parseFloat(order.advance_payment || 0);
  const restaAntes = total - pagadoAntes;
  if (monto > restaAntes) return res.status(400).json({ error: `Solo restan ${restaAntes.toFixed(2)} por pagar` });

  const pagadoAhora = pagadoAntes + monto;
  const restaAhora = total - pagadoAhora;

  const t = await sequelize.transaction();
  try {
    // 1. Guardar en historial de abonos
    await OrderPayment.create({
      id: uuidv4(), tenant_id: tenantId, order_id: order.id,
      amount: monto, payment_method, note,
      balance_after: restaAhora,
      created_by: req.user.id,
    }, { transaction: t });

    // 2. Registrar la venta en Caja, igual que tu liquidate ya lo hace
    const count = await Sale.count({ where: { tenant_id: tenantId }, transaction: t });
    const folioVenta = `V-${String(count + 1).padStart(3, '0')}`;
    const sale = await Sale.create({
      id: uuidv4(), tenant_id: tenantId, folio: folioVenta,
      subtotal: monto, discount: 0, total: monto,
      payment_method: payment_method || 'efectivo',
      cash_received: monto, change: 0,
      user_id: req.user.id, user_name: req.user.name,
      status: 'completed'
    }, { transaction: t });

    let anticipoProd = await Product.findOne({ where: { tenant_id: tenantId, sku: 'ANTICIPO' }, transaction: t });
    if (!anticipoProd) {
      anticipoProd = await Product.create({
        id: uuidv4(), tenant_id: tenantId, sku: 'ANTICIPO',
        name: 'Anticipo Orden Reparacion', sale_price: monto, cost_price: 0, stock: 999999, min_stock: 0,
      }, { transaction: t });
    }
    await SaleItem.create({
      id: uuidv4(), tenant_id: tenantId, sale_id: sale.id,
      product_id: anticipoProd.id,
      name: `Abono Orden ${order.folio} - ${order.customer_name}`,
      price: monto, quantity: 1, discount: 0,
    }, { transaction: t });

    // 3. Actualizar lo pagado en la orden
    order.advance_payment = pagadoAhora;
    await order.save({ transaction: t });

    await t.commit();
    res.json({ ok: true, total, pagado: pagadoAhora, resta: restaAhora, pagado_completo: restaAhora <= 0 });
  } catch (err) {
    await t.rollback();
    console.error('ERROR ABONO:', err);
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', authorize(['owner']), async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (!tenantId) return;
  const order = await RepairOrder.findOne({ where: { id: req.params.id, tenant_id: tenantId } });
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });
  await order.destroy();
  res.json({ message: 'Orden eliminada' });
});

export default router;