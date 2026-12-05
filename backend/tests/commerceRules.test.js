'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { itemInput, available, shippingInput, prices, nextStatus } = require('../src/services/commerceRules');
const item = { productId: 'abcdef1234567890abcdef12', size: 'M', color: 'Negro', quantity: 2 };
const invalid = (fn, status) => assert.throws(fn, error => error.status === status);

test('rejects fractional, coerced, negative and excessive quantities', () => {
  for (const quantity of [0, -1, 1.5, '2', 100, Infinity, NaN]) invalid(() => itemInput({ ...item, quantity }), 400);
  assert.equal(itemInput({ ...item, size: ' M ' }).size, 'M');
});
test('rejects query operators and invalid identifiers instead of forwarding them to Mongo', () => {
  for (const productId of [{ $ne: null }, '1', 'x'.repeat(24), null]) invalid(() => itemInput({ ...item, productId }), 400);
});
test('checks stock on the exact size/color combination and active product', () => {
  const product = { active: true, variants: [{ size: 'M', color: 'Negro', stock: 2 }, { size: 'L', color: 'Negro', stock: 99 }] };
  assert.equal(available(product, item).stock, 2);
  invalid(() => available(product, { ...item, quantity: 3 }), 409);
  invalid(() => available(product, { ...item, color: 'Azul' }), 409);
  invalid(() => available({ ...product, active: false }, item), 409);
  invalid(() => available(null, item), 409);
});
test('totals use integer cents and apply the shipping threshold', () => {
  assert.deepEqual(prices([{ price: 0.1, quantity: 3 }, { price: 0.2, quantity: 1 }]), { subtotal: 0.5, shipping: 99, total: 99.5 });
  assert.deepEqual(prices([{ price: 750, quantity: 2 }]), { subtotal: 1500, shipping: 0, total: 1500 });
  assert.equal(prices([{ price: 1499.99, quantity: 1 }]).shipping, 99);
  assert.deepEqual(prices([]), { subtotal: 0, shipping: 0, total: 0 });
});
test('invalid product amounts cannot create invalid order totals', () => {
  for (const price of [-1, Infinity, NaN, Number.MAX_SAFE_INTEGER]) invalid(() => prices([{ price, quantity: 1 }]), 409);
});
test('checkout validates and trims a complete address, with simulated payment only', () => {
  const body = { shippingAddress: { street: ' Calle ', number: '1', neighborhood: 'Centro', postalCode: '45000', state: 'Jalisco', phone: '3312345678' }, paymentMethod: 'simulado' };
  assert.equal(shippingInput(body).shippingAddress.street, 'Calle');
  invalid(() => shippingInput({ ...body, paymentMethod: 'tarjeta' }), 400);
  invalid(() => shippingInput({ ...body, shippingAddress: { ...body.shippingAddress, postalCode: '4500' } }), 400);
  invalid(() => shippingInput({ ...body, shippingAddress: { ...body.shippingAddress, phone: '+523312345678' } }), 400);
  invalid(() => shippingInput({ ...body, shippingAddress: { ...body.shippingAddress, street: ' ' } }), 400);
  invalid(() => shippingInput({ ...body, shippingAddress: { ...body.shippingAddress, userId: item.productId } }), 400);
});
test('order status advances one step, allows harmless retries and rejects backwards transitions', () => {
  assert.equal(nextStatus('confirmado', 'enviado'), 'enviado');
  assert.equal(nextStatus('enviado', 'entregado'), 'entregado');
  assert.equal(nextStatus('entregado', 'entregado'), 'entregado');
  for (const [from, to] of [['confirmado', 'entregado'], ['entregado', 'enviado'], ['confirmado', 'cancelado']]) invalid(() => nextStatus(from, to), 409);
});
