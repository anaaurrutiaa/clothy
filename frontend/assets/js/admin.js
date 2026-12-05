const el = id => document.getElementById(id);
async function api(path, method='GET', body) {
 const options={method};
 if(body!==undefined){options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(body);}
 const response=await fetch('/api'+path,options); const result=await response.json();
 if(!response.ok) throw new Error(result.message || 'Error de API'); return result;
}
function message(text){el('status').textContent=text;}
function action(text, fn){const b=document.createElement('button');b.type='button';b.className='btn btn-outline-dark btn-sm m-1';b.textContent=text;b.onclick=()=>run(fn);return b;}
async function run(fn){try{await fn();}catch(error){message(error.message);}}
function row(container,text,...buttons){const div=document.createElement('div');div.className='border-bottom py-2';const span=document.createElement('span');span.textContent=text;div.append(span,...buttons);container.append(div);}
async function loadCatalog(){
 const {data:categories}=await api('/categories'); const {data:products}=await api('/products/admin/all');
 el('categories').replaceChildren();el('category').replaceChildren();el('products').replaceChildren();
 for(const c of categories){el('category').add(new Option(c.name,c._id));row(el('categories'),c.name,action('Editar',()=>{el('category-id').value=c._id;el('category-name').value=c.name;el('category-description').value=c.description||'';}),action('Eliminar',async()=>{if(confirm('¿Eliminar categoría?')){await api('/categories/'+c._id,'DELETE');await loadCatalog();message('Categoría eliminada');}}));}
 for(const p of products){row(el('products'),`${p.name} — $${p.price} — ${p.active?'Activo':'Inactivo'}`,action('Editar',()=>{el('product-id').value=p._id;el('name').value=p.name;el('description').value=p.description||'';el('price').value=p.price;el('category').value=p.categoryId?._id;el('image').value=p.images[0]||'';el('variants').value=p.variants.map(v=>[v.size,v.color,v.stock].join(',')).join('\n');el('active').checked=p.active;}),action('Desactivar',async()=>{if(confirm('¿Desactivar producto?')){await api('/products/'+p._id,'DELETE');await loadCatalog();message('Producto desactivado');}}));}
}
let page=1;
async function loadUsers(){const result=await api('/users?page='+page);el('users').replaceChildren();for(const u of result.data){row(el('users'),`${u.name} — ${u.email} — ${u.role}`,action('Cambiar rol',async()=>{if(confirm('¿Cambiar rol?')){await api('/users/'+u._id+'/role','PATCH',{role:u.role==='admin'?'customer':'admin'});await loadUsers();message('Rol actualizado');}}));}el('prev').disabled=page<=1;el('next').disabled=page>=result.meta.pages;}
el('prev').onclick=()=>run(async()=>{page--;await loadUsers();});el('next').onclick=()=>run(async()=>{page++;await loadUsers();});
for(const kind of ['category','product']){const form=el(kind+'-form');form.onreset=()=>{el(kind+'-id').value='';};form.onsubmit=event=>{event.preventDefault();run(async()=>{const id=el(kind+'-id').value;let data;if(kind==='category'){data={name:el('category-name').value,description:el('category-description').value};}else{const variants=el('variants').value.trim().split('\n').map(line=>{const parts=line.split(',').map(s=>s.trim());if(parts.length!==3||!parts[2])throw new Error('Formato de variante inválido');return {size:parts[0],color:parts[1],stock:Number(parts[2])};});data={name:el('name').value,description:el('description').value,price:Number(el('price').value),categoryId:el('category').value,images:el('image').value?[el('image').value]:[],variants,active:el('active').checked};}await api('/'+(kind==='category'?'categories':'products')+(id?'/'+id:''),id?'PATCH':'POST',data);form.reset();await loadCatalog();message('Guardado correctamente');});};}
run(async()=>{const {data:user}=await api('/users/me');if(user.role!=='admin')throw new Error('Acceso exclusivo para administradores');await loadCatalog();await loadUsers();el('panel').hidden=false;});
