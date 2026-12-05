document.addEventListener('DOMContentLoaded', async () => {
 const byId = id => document.getElementById(id);
 const button = byId('agregar-carrito'); const message = byId('mensaje-carrito');
 try {
  const id = new URLSearchParams(location.search).get('id');
  const response = await fetch('/api/products/'+encodeURIComponent(id));
  if (!response.ok) throw new Error('Producto no encontrado');
  const {data:p} = await response.json();
  byId('producto-imagen').src=p.images[0] || 'assets/img/camiseta.jpg'; byId('producto-imagen').alt=p.name;
  byId('producto-nombre').textContent=p.name; byId('producto-categoria').textContent=p.categoryId?.name || '';
  byId('producto-precio').textContent=`$${p.price} MXN`; byId('producto-descripcion').textContent=p.description || ''; document.title=p.name+' | Clothy';
  const size=byId('talla'), color=byId('color'), quantity=byId('cantidad');
  for (const value of new Set(p.variants.map(v=>v.size))) size.add(new Option(value,value));
  function variant() { return p.variants.find(v=>v.size===size.value && v.color===color.value); }
  function stock() { const available=variant()?.stock || 0; byId('stock').textContent=`Existencias: ${available}`; quantity.max=Math.min(10,available); button.disabled=available===0; }
  function colors() { color.replaceChildren(); for(const v of p.variants.filter(v=>v.size===size.value)) color.add(new Option(v.color,v.color)); stock(); }
  size.onchange=colors; color.onchange=stock; colors();
  button.onclick=async () => {
   const count=Number(quantity.value);
   if (!Number.isInteger(count)||count<1||count>Math.min(10,variant()?.stock||0)) {message.textContent='Cantidad inválida o sin existencias';return;}
   button.disabled=true;
   try {
    const response=await fetch('/api/cart/items',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({productId:p._id,size:size.value,color:color.value,quantity:count})});
    if(response.status===401) throw new Error('Inicia sesión para agregar productos');
    if(response.status===404) throw new Error('El módulo de carrito todavía no está integrado');
    const result=await response.json(); if(!response.ok) throw new Error(result.message || 'No se pudo agregar');
    message.textContent='Producto añadido al carrito';
   } catch(error) {message.textContent=error.message;} finally {stock();}
  };
 } catch(error) { document.querySelector('.detalle-producto').textContent=error.message; }
});
