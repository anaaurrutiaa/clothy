'use strict';
(() => {
  const money = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);
  const node = (tag, text, className = '') => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    el.className = className;
    return el;
  };
  async function request(path, method = 'GET', body, key) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (key) headers['Idempotency-Key'] = key;
    const response = await fetch('/api' + path, { method, headers, credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body) });
    const result = await response.json().catch(() => ({ message: 'Respuesta inválida del servidor' }));
    if (!response.ok) {
      const error = new Error(result.message || 'No se pudo completar la operación');
      error.status = response.status;
      throw error;
    }
    return result;
  }
  function notify(error) {
    const el = document.getElementById('mensaje');
    if (el) { el.hidden = false; el.textContent = error.message || String(error); }
    if (error.status === 401 && el) {
      const a = node('a', ' Iniciar sesión'); a.href = 'login.html'; el.append(a);
    }
  }
  function link(text, href, classes = 'btn btn-outline-dark') {
    const a = node('a', text, classes); a.href = href; return a;
  }
  function summary(cart) {
    const box = node('div', undefined, 'card p-3 my-3');
    [['Subtotal', cart.subtotal], ['Envío', cart.shipping], ['Total', cart.total]].forEach(([label, value]) => {
      box.append(node('p', `${label}: ${money(value)}`));
    });
    return box;
  }
  function imageUrl(value) {
    if (typeof value !== 'string') return '';
    if (value.startsWith('/assets/') || value.startsWith('assets/')) return value;
    try { const u = new URL(value); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; }
  }
  const root = document.getElementById('compras');
  let busy = false;
  async function mutate(action, refresh) {
    if (busy) return;
    busy = true;
    const controls = [...root.querySelectorAll('button,input')];
    controls.forEach(el => { el.disabled = true; });
    try { await action(); await refresh(); }
    catch (error) { notify(error); }
    finally { busy = false; controls.filter(el => el.isConnected).forEach(el => { el.disabled = false; }); }
  }
  async function cartPage() {
    const { data: cart } = await request('/cart');
    root.replaceChildren();
    if (!cart.items.length) {
      root.append(node('p', 'Tu carrito está vacío.'), link('Explorar colección', 'catalogo.html'));
      return;
    }
    cart.items.forEach(item => {
      const row = node('article', undefined, 'card p-3 mb-3');
      row.append(node('h2', item.name, 'h5'), node('p', `${item.size} / ${item.color} · ${money(item.price)}`));
      if (!item.available) row.append(node('p', 'Sin existencias suficientes. Modifica o elimina este artículo.', 'text-danger'));
      const label = node('label', 'Cantidad', 'form-label');
      const input = node('input', undefined, 'form-control');
      input.type = 'number'; input.min = '1'; input.max = '99'; input.step = '1'; input.value = item.quantity;
      input.setAttribute('aria-label', `Cantidad de ${item.name}, ${item.size}, ${item.color}`);
      input.addEventListener('change', () => {
        const quantity = Number(input.value);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
          input.value = item.quantity; notify(new Error('Cantidad válida: 1–99 unidades')); return;
        }
        mutate(() => request(`/cart/items/${item._id}`, 'PATCH', { quantity }), cartPage);
      });
      label.append(input);
      const remove = node('button', 'Eliminar', 'btn btn-outline-danger mt-2'); remove.type = 'button';
      remove.onclick = () => mutate(() => request(`/cart/items/${item._id}`, 'DELETE'), cartPage);
      row.append(label, remove); root.append(row);
    });
    root.append(summary(cart));
    if (cart.canCheckout) root.append(link('Continuar al envío', 'checkout.html', 'btn btn-dark'));
  }
  async function checkoutPage() {
    const { data: cart } = await request('/cart');
    root.replaceChildren();
    if (!cart.canCheckout) {
      root.append(node('p', 'Revisa tu carrito antes de confirmar.'), link('Volver al carrito', 'carrito.html')); return;
    }
    root.append(summary(cart), node('p', 'Envío: $99 MXN; gratis desde $1,500 MXN. Pago simulado: no se realiza ningún cobro.'));
    const form = node('form', undefined, 'row g-3');
    const fields = [['street', 'Calle', 100], ['number', 'Número exterior', 15], ['neighborhood', 'Colonia', 80],
      ['postalCode', 'Código postal', 5], ['state', 'Estado', 60], ['phone', 'Teléfono', 10]];
    fields.forEach(([name, title, max]) => {
      const label = node('label', title, 'col-12 col-md-6 form-label');
      const input = node('input', undefined, 'form-control');
      input.name = name; input.required = true; input.maxLength = max; input.autocomplete = 'off';
      if (name === 'postalCode' || name === 'phone') {
        input.inputMode = 'numeric'; input.pattern = `[0-9]{${max}}`; input.title = `Escribe ${max} dígitos`;
      }
      label.append(input); form.append(label);
    });
    const consent = node('label', undefined, 'col-12');
    const check = node('input'); check.type = 'checkbox'; check.required = true; check.className = 'form-check-input me-2';
    consent.append(check, document.createTextNode('Confirmo los datos de envío y entiendo que el pago es simulado.'));
    const button = node('button', 'Confirmar pedido', 'btn btn-dark'); button.type = 'submit';
    const keyName = 'clothy-checkout-retry-key';
    let key;
    try { key = sessionStorage.getItem(keyName); } catch { /* In-memory retry is still supported. */ }
    key ||= crypto.randomUUID();
    form.addEventListener('submit', async event => {
      event.preventDefault(); if (button.disabled) return; button.disabled = true;
      try {
        // Persist before the request so a lost response/reload can safely reuse this key.
        try { sessionStorage.setItem(keyName, key); } catch { /* Private browsing. */ }
        const shippingAddress = Object.fromEntries(new FormData(form));
        const { data: order } = await request('/orders', 'POST', { shippingAddress, paymentMethod: 'simulado' }, key);
        try { sessionStorage.removeItem(keyName); } catch { /* Private browsing. */ }
        location.assign('confirmacion.html?id=' + encodeURIComponent(order._id));
      } catch (error) {
        if (error.status === 400 || error.status === 409) {
          key = crypto.randomUUID();
          try { sessionStorage.removeItem(keyName); } catch { /* Private browsing. */ }
        }
        notify(error); button.disabled = false;
      }
    });
    form.append(consent, button); root.append(form);
  }
  async function historyPage() {
    const page = Number(new URLSearchParams(location.search).get('page') || 1);
    const { data: orders, pagination } = await request('/orders?page=' + encodeURIComponent(page));
    root.replaceChildren();
    if (!orders.length) root.append(node('p', 'Todavía no tienes pedidos.'));
    orders.forEach(order => {
      const card = node('article', undefined, 'card p-3 mb-3');
      card.append(node('h2', `Pedido ${order._id}`, 'h6 text-break'),
        node('p', `${new Date(order.createdAt).toLocaleString('es-MX')} · ${order.status} · ${money(order.total)}`),
        link('Ver detalle', 'pedido.html?id=' + encodeURIComponent(order._id)));
      root.append(card);
    });
    if (page > 1) root.append(link('Anterior', 'pedidos.html?page=' + (page - 1)));
    if (page * pagination.limit < pagination.total) root.append(link('Siguiente', 'pedidos.html?page=' + (page + 1)));
  }
  async function orderPage() {
    const id = new URLSearchParams(location.search).get('id');
    if (!/^[a-f\d]{24}$/i.test(id || '')) throw new Error('Identificador de pedido inválido');
    const { data: order } = await request('/orders/' + id);
    root.replaceChildren();
    const confirmation = document.body.dataset.commerce === 'confirmation';
    root.append(node('h2', confirmation ? '¡Pedido confirmado!' : 'Detalle del pedido', 'h3'),
      node('p', `Referencia: ${order._id}`, 'text-break'), node('p', `Estado: ${order.status}`));
    const list = node('ul', undefined, 'list-group');
    order.items.forEach(i => list.append(node('li', `${i.name || 'Producto'} · ${i.size} / ${i.color} × ${i.quantity} · ${money(i.price * i.quantity)}`, 'list-group-item')));
    root.append(list, summary(order));
    const a = order.shippingAddress;
    root.append(node('p', `Entrega: ${a.street} ${a.number}, ${a.neighborhood}, C.P. ${a.postalCode}, ${a.state}. Tel. ${a.phone}`),
      node('p', 'Pago simulado. No se ha realizado ningún cobro.'), link('Mis pedidos', 'pedidos.html'));
  }
  window.ClothyShop = { request, money, node, notify, imageUrl };
  if (root) {
    const pages = { cart: cartPage, checkout: checkoutPage, history: historyPage, order: orderPage, confirmation: orderPage };
    pages[document.body.dataset.commerce]?.().catch(notify);
  }
})();
