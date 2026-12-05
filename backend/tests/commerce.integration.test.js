'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('MongoDB + HTTP: isolation, stock, rollback, concurrent checkout and roles',
  { skip: !process.env.TEST_MONGODB_URI }, async t => {
    const mongoose = require('mongoose');
    const jwt = require('jsonwebtoken');
    // Use an explicit disposable database; never use the application's normal URI implicitly.
    const uri = process.env.TEST_MONGODB_URI;
    const dbName = new URL(uri).pathname.slice(1);
    assert.match(dbName, /_test$/, 'TEST_MONGODB_URI must name a database ending in _test');
    process.env.JWT_SECRET = 'integration-only-secret-not-for-production';
    const app = require('../server');
    const Cart = require('../src/models/Cart');
    const Order = require('../src/models/Order');
    const Product = require('../src/models/Product');
    const Category = require('../src/models/Category');
    const User = require('../src/models/User');
    await mongoose.connect(uri);
    await Promise.all([Cart.init(), Order.init(), User.init()]);
    const suffix = new mongoose.Types.ObjectId().toString();
    let users = [], category, product, server;
    try {
      users = await User.create(['customer', 'customer', 'admin'].map((role, i) => ({
        name: 'Integration fixture', email: `fixture-${suffix}-${i}@example.invalid`, passwordHash: 'not-a-login', role
      })));
      category = await Category.create({ name: 'Integration-' + suffix });
      product = await Product.create({ name: 'Test garment', price: 299, categoryId: category._id,
        variants: [{ size: 'M', color: 'Negro', stock: 3 }, { size: 'L', color: 'Azul', stock: 3 }] });
      server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
      const url = `http://127.0.0.1:${server.address().port}`;
      const tokens = users.map(u => jwt.sign({ userId: String(u._id) }, process.env.JWT_SECRET));
      const api = async (path, { user = 0, method = 'GET', body, key } = {}) => {
        const headers = { 'Content-Type': 'application/json' };
        if (user !== null) headers.Authorization = 'Bearer ' + tokens[user];
        if (key) headers['Idempotency-Key'] = key;
        const response = await fetch(url + '/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
        return { status: response.status, body: await response.json() };
      };
      const add = (quantity = 1, size = 'M', color = 'Negro') => api('/cart/items', {
        method: 'POST', body: { productId: String(product._id), size, color, quantity }
      });
      const shipping = { shippingAddress: { street: 'Test street', number: '1', neighborhood: 'Test', postalCode: '45000', state: 'Jalisco', phone: '3312345678' }, paymentMethod: 'simulado' };
      await t.test('requires authentication and rejects malformed carts', async () => {
        assert.equal((await api('/cart', { user: null })).status, 401);
        assert.equal((await add(1.5)).status, 400);
        assert.equal((await add(4)).status, 409);
      });
      await t.test('each user sees and changes only their own cart', async () => {
        const added = await add(2); assert.equal(added.status, 201);
        const itemId = added.body.data.items[0]._id;
        assert.equal((await api('/cart', { user: 1 })).body.data.items.length, 0);
        assert.equal((await api('/cart/items/' + itemId, { user: 1, method: 'PATCH', body: { quantity: 1 } })).status, 404);
        assert.equal((await api('/cart', {})).body.data.items[0].quantity, 2);
      });
      let orderId;
      await t.test('simultaneous duplicate confirmations create one order and decrement stock once', async () => {
        const key = 'fixture-' + suffix;
        const results = await Promise.all([0, 1].map(() => api('/orders', { method: 'POST', body: shipping, key })));
        assert.deepEqual(results.map(r => r.status).sort(), [200, 201]);
        orderId = results[0].body.data._id;
        assert.equal(results[1].body.data._id, orderId);
        assert.equal(await Order.countDocuments({ userId: users[0]._id }), 1);
        assert.equal((await Product.findById(product._id)).variants[0].stock, 1);
        assert.equal((await api('/cart')).body.data.items.length, 0);
        assert.equal(results[0].body.data.total, 697);
      });
      await t.test('order visibility and role-protected status updates', async () => {
        assert.equal((await api('/orders/' + orderId, { user: 1 })).status, 404);
        assert.equal((await api('/orders', { user: 1 })).body.data.length, 0);
        assert.equal((await api('/orders/' + orderId + '/status', { method: 'PATCH', body: { status: 'enviado' } })).status, 403);
        assert.equal((await api('/orders/' + orderId + '/status', { user: 2, method: 'PATCH', body: { status: 'enviado' } })).status, 200);
      });
      await t.test('failed multi-item checkout rolls back all stock and retains the cart', async () => {
        await add(1); await add(2, 'L', 'Azul');
        await Product.updateOne({ _id: product._id, 'variants.size': 'L' }, { $set: { 'variants.$.stock': 0 } });
        const failed = await api('/orders', { method: 'POST', body: shipping, key: 'rollback-' + suffix });
        assert.equal(failed.status, 409);
        assert.equal((await Product.findById(product._id)).variants[0].stock, 1);
        assert.equal((await api('/cart')).body.data.items.length, 2);
        assert.equal(await Order.countDocuments({ userId: users[0]._id }), 1);
      });
    } finally {
      if (server) await new Promise(resolve => server.close(resolve));
      const ids = users.map(u => u._id);
      await Promise.all([Cart.deleteMany({ userId: { $in: ids } }), Order.deleteMany({ userId: { $in: ids } }),
        User.deleteMany({ _id: { $in: ids } }), product && Product.deleteOne({ _id: product._id }),
        category && Category.deleteOne({ _id: category._id })]);
      await mongoose.disconnect();
    }
  });
