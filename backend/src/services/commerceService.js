'use strict';

const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { fail, available, prices } = require('./commerceRules');

async function transaction(action) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => action(session));
  } catch (error) {
    // Checkout must never fall back to non-atomic writes on standalone MongoDB.
    if (error.code === 20 || error.codeName === 'IllegalOperation') {
      fail(503, 'Las compras requieren MongoDB Atlas o un replica set con transacciones');
    }
    throw error;
  } finally { await session.endSession(); }
}

async function lockCart(userId, session) {
  // Every cart write takes this lock, including checkout. Conflicts retry the transaction.
  return Cart.findOneAndUpdate({ userId }, { $inc: { revision: 1 } },
    { upsert: true, new: true, session, setDefaultsOnInsert: true });
}
async function cartView(cart, session = null) {
  const items = [];
  for (const item of cart?.items || []) {
    const query = Product.findById(item.productId);
    if (session) query.session(session);
    const product = await query;
    const variant = product?.variants.find(v => v.size === item.size && v.color === item.color);
    items.push({ _id: item._id, productId: item.productId, size: item.size, color: item.color,
      quantity: item.quantity, name: product?.name || 'Producto eliminado',
      price: product?.price || 0, image: product?.images[0] || '',
      stock: product?.active ? variant?.stock || 0 : 0,
      available: !!product?.active && !!variant && variant.stock >= item.quantity });
  }
  return { items, ...prices(items), canCheckout: items.length > 0 && items.every(i => i.available) };
}
const getCart = async userId => cartView(await Cart.findOne({ userId }));

async function addItem(userId, input) {
  return transaction(async session => {
    const cart = await lockCart(userId, session);
    const existing = cart.items.find(i => String(i.productId) === input.productId &&
      i.size === input.size && i.color === input.color);
    const quantity = (existing?.quantity || 0) + input.quantity;
    if (quantity > 99) fail(400, 'Máximo 99 unidades por variante');
    const product = await Product.findById(input.productId).session(session);
    available(product, { ...input, quantity });
    if (existing) existing.quantity = quantity;
    else cart.items.push(input);
    await cart.save({ session });
    return cartView(cart, session);
  });
}
async function changeItem(userId, itemId, quantity) {
  return transaction(async session => {
    const cart = await lockCart(userId, session);
    const item = cart.items.id(itemId);
    if (!item) fail(404, 'Artículo no encontrado en tu carrito');
    if (quantity === null) cart.items.pull(itemId);
    else {
      const product = await Product.findById(item.productId).session(session);
      available(product, { size: item.size, color: item.color, quantity });
      item.quantity = quantity;
    }
    await cart.save({ session });
    return cartView(cart, session);
  });
}
async function clearCart(userId) {
  return transaction(async session => {
    const cart = await lockCart(userId, session);
    cart.items = [];
    await cart.save({ session });
    return cartView(cart, session);
  });
}

async function checkout(userId, checkoutKey, shipping) {
  const previous = await Order.findOne({ userId, checkoutKey });
  if (previous) return { order: previous, created: false };
  return transaction(async session => {
    const cart = await lockCart(userId, session);
    const repeated = await Order.findOne({ userId, checkoutKey }).session(session);
    if (repeated) return { order: repeated, created: false };
    if (!cart.items.length) fail(409, 'Tu carrito está vacío');
    const items = [];
    for (const item of cart.items) {
      const product = await Product.findById(item.productId).session(session);
      const variant = available(product, item);
      // Conditional decrement protects stock even against concurrent catalogue updates.
      const changed = await Product.updateOne({ _id: product._id, active: true,
        variants: { $elemMatch: { _id: variant._id, stock: { $gte: item.quantity } } } },
      { $inc: { 'variants.$.stock': -item.quantity } }, { session });
      if (changed.modifiedCount !== 1) fail(409, 'El inventario cambió. Revisa tu carrito');
      items.push({ productId: product._id, name: product.name, quantity: item.quantity,
        size: item.size, color: item.color, price: product.price });
    }
    const [order] = await Order.create([{ userId, checkoutKey, items,
      ...prices(items), ...shipping, status: 'confirmado' }], { session });
    cart.items = [];
    await cart.save({ session });
    return { order, created: true };
  });
}
module.exports = { getCart, addItem, changeItem, clearCart, checkout };
