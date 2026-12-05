document.addEventListener('DOMContentLoaded', async () => {
 const grid = document.querySelector('.productos-grid');
 const search = document.getElementById('buscar-producto');
 const filters = document.querySelector('.filtros');
 const empty = document.getElementById('sin-resultados');
 let category = 'todos';
 const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 try {
  const response = await fetch('/api/products');
  if (!response.ok) throw new Error('No se pudo cargar el catálogo');
  const {data:products} = await response.json();
  function render() {
   grid.replaceChildren();
   const visible = products.filter(p => (!search || normalize(p.name).includes(normalize(search.value))) && (category === 'todos' || p.categoryId?._id === category));
   for (const p of (search ? visible : visible.slice(0,4))) {
    const card = document.createElement('article'); card.className = 'producto';
    const img = document.createElement('img'); img.src = p.images[0] || 'assets/img/camiseta.jpg'; img.alt = p.name;
    const title = document.createElement('h3'); title.textContent = p.name;
    const price = document.createElement('p'); price.className = 'precio'; price.textContent = `$${p.price} MXN`;
    const link = document.createElement('a'); link.href = `producto.html?id=${p._id}`; link.textContent = 'Ver producto';
    card.append(img,title,price,link); grid.append(card);
   }
   if (empty) empty.hidden = visible.length > 0;
  }
  if (filters) {
   const response = await fetch('/api/categories'); if (!response.ok) throw new Error('No se pudieron cargar categorías');
   const {data:categories} = await response.json();
   for (const c of [{_id:'todos',name:'Todos'},...categories]) {
    const button = document.createElement('button'); button.type='button'; button.className='filtro'; button.textContent=c.name;
    if (c._id === category) button.classList.add('activo');
    button.onclick = () => { category=c._id; filters.querySelectorAll('button').forEach(b=>b.classList.remove('activo')); button.classList.add('activo'); render(); };
    filters.append(button);
   }
   search.addEventListener('input',render);
  }
  render();
 } catch(error) { document.getElementById('catalogo-error').textContent=error.message; }
});
