'use strict';

class CommerceError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new CommerceError(status, message); };
const objectId = value => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
function itemInput(body) {
  if (!body || !objectId(body.productId) ||
      typeof body.size !== 'string' || !body.size.trim() || body.size.length > 40 ||
      typeof body.color !== 'string' || !body.color.trim() || body.color.length > 60 ||
      !Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 99) {
    fail(400, 'Producto, talla, color o cantidad inválidos (1–99 unidades)');
  }
  return { productId: body.productId.toLowerCase(), size: body.size.trim(),
    color: body.color.trim(), quantity: body.quantity };
}
function available(product, item) {
  const variant = product?.variants.find(v => v.size === item.size && v.color === item.color);
  if (!product?.active || !variant || variant.stock < item.quantity) {
    fail(409, 'Producto no disponible o existencias insuficientes');
  }
  return variant;
}
function shippingInput(body) {
  const address = body?.shippingAddress;
  const limits = { street: 100, number: 15, neighborhood: 80, postalCode: 5, state: 60, phone: 10 };
  if (!address || typeof address !== 'object' || Array.isArray(address) ||
      Object.keys(address).some(k => !Object.hasOwn(limits, k))) fail(400, 'Dirección inválida');
  const clean = {};
  for (const [key, max] of Object.entries(limits)) {
    if (typeof address[key] !== 'string' || !address[key].trim() || address[key].length > max) {
      fail(400, 'Completa todos los datos de envío');
    }
    clean[key] = address[key].trim();
  }
  if (!/^\d{5}$/.test(clean.postalCode) || !/^\d{10}$/.test(clean.phone)) {
    fail(400, 'El código postal debe tener 5 dígitos y el teléfono 10');
  }
  if (body.paymentMethod !== 'simulado') fail(400, 'Solo se admite pago simulado, sin cobros');
  return { shippingAddress: clean, paymentMethod: 'simulado' };
}
function prices(items) {
  const subtotalCents = items.reduce((sum, item) => {
    if (!Number.isFinite(item.price) || item.price < 0 ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1) fail(409, 'Precio o cantidad inválidos');
    const cents = Math.round(item.price * 100);
    const next = sum + cents * item.quantity;
    if (!Number.isSafeInteger(next)) fail(409, 'Importe fuera de rango');
    return next;
  }, 0);
  const shippingCents = !items.length || subtotalCents >= 150000 ? 0 : 9900;
  return { subtotal: subtotalCents / 100, shipping: shippingCents / 100,
    total: (subtotalCents + shippingCents) / 100 };
}
function nextStatus(current, target) {
  const transitions = { confirmado: 'enviado', enviado: 'entregado' };
  if (target !== current && transitions[current] !== target) fail(409, 'Transición de estado no permitida');
  return target;
}
module.exports = { CommerceError, fail, objectId, itemInput, available, shippingInput, prices, nextStatus };
