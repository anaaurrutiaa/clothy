'use strict';
const express = require('express');
const { authRequired, allowRoles } = require('../middlewares/authMiddleware');
const { fail, objectId, itemInput, shippingInput, nextStatus } = require('../services/commerceRules');
const service = require('../services/commerceService');
const Order = require('../models/Order');
const router = express.Router();
const route = fn => async (req, res, next) => {
  try { await fn(req, res); } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    if (error.code === 11000) return res.status(409).json({ message: 'Operación concurrente. Vuelve a intentar con la misma clave' });
    next(error);
  }
};
const body = (req, allowed) => {
  if (!req.is('application/json')) fail(415, 'Se requiere application/json');
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) ||
      Object.keys(req.body).some(k => !allowed.includes(k))) fail(400, 'Campos no permitidos');
  return req.body;
};
const id = value => { if (!objectId(value)) fail(400, 'Identificador inválido'); return value; };

// Scoped middleware: do not intercept authentication or catalogue routes mounted by teammates.
router.use(['/cart', '/orders'], authRequired);
router.get('/cart', route(async (req, res) => res.json({ data: await service.getCart(req.user._id) })));
router.post('/cart/items', route(async (req, res) => {
  const input = itemInput(body(req, ['productId', 'size', 'color', 'quantity']));
  res.status(201).json({ data: await service.addItem(req.user._id, input) });
}));
router.patch('/cart/items/:id', route(async (req, res) => {
  const { quantity } = body(req, ['quantity']);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) fail(400, 'Cantidad inválida (1–99)');
  res.json({ data: await service.changeItem(req.user._id, id(req.params.id), quantity) });
}));
router.delete('/cart/items/:id', route(async (req, res) => {
  res.json({ data: await service.changeItem(req.user._id, id(req.params.id), null) });
}));
router.delete('/cart', route(async (req, res) => res.json({ data: await service.clearCart(req.user._id) })));
router.post('/orders', route(async (req, res) => {
  const shipping = shippingInput(body(req, ['shippingAddress', 'paymentMethod']));
  const key = req.get('Idempotency-Key');
  if (typeof key !== 'string' || !/^[a-z\d-]{16,80}$/i.test(key)) fail(400, 'Se requiere Idempotency-Key (16–80 caracteres)');
  const { order, created } = await service.checkout(req.user._id, key, shipping);
  res.location(`/api/orders/${order._id}`).status(created ? 201 : 200).json({ data: order });
}));
router.get('/orders', route(async (req, res) => {
  const page = Number(req.query.page || 1), limit = Number(req.query.limit || 20);
  if (!Number.isInteger(page) || page < 1 || page > 100000 ||
      !Number.isInteger(limit) || limit < 1 || limit > 50) fail(400, 'Paginación inválida');
  const filter = { userId: req.user._id };
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Order.countDocuments(filter)
  ]);
  res.json({ data: orders, pagination: { page, limit, total } });
}));
router.get('/orders/:id', route(async (req, res) => {
  const filter = { _id: id(req.params.id) };
  if (req.user.role !== 'admin') filter.userId = req.user._id;
  const order = await Order.findOne(filter).lean();
  if (!order) fail(404, 'Pedido no encontrado');
  res.json({ data: order });
}));
router.patch('/orders/:id/status', allowRoles('admin'), route(async (req, res) => {
  const { status } = body(req, ['status']);
  const order = await Order.findById(id(req.params.id));
  if (!order) fail(404, 'Pedido no encontrado');
  nextStatus(order.status, status);
  const updated = await Order.findOneAndUpdate({ _id: order._id, status: order.status },
    { $set: { status } }, { new: true, runValidators: true });
  if (!updated) fail(409, 'El estado cambió. Actualiza el pedido');
  res.json({ data: updated });
}));
module.exports = router;
