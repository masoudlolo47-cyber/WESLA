let state = { shops:[], products:[], orders:[], statuses:[], cart:{}, role:'customer', shopFilter:'الكل' };
const $ = id => document.getElementById(id);
const money = n => `${Number(n).toFixed(2).replace(/\.00$/,'')} ج.م`;
async function api(url, options={}) {
  const r = await fetch(url, { headers:{'Content-Type':'application/json'}, ...options });
  const data = await r.json().catch(()=>({}));
  if (!r.ok) throw new Error(data.error || 'حدث خطأ');
  return data;
}
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),2600); }
async function refresh(){ const d=await api('/api/bootstrap'); Object.assign(state,d); renderAll(); }
function setRole(role){
  state.role=role;
  document.querySelectorAll('.role').forEach(b=>b.classList.toggle('active',b.dataset.role===role));
  ['customer','merchant','courier','admin'].forEach(x=>$(`${x}View`).classList.toggle('hidden',x!==role));
  renderAll();
}
function renderAll(){ renderProducts(); renderShopFilters(); renderMerchant(); renderCourier(); renderAdmin(); $('cartCount').textContent=Object.values(state.cart).reduce((a,b)=>a+b,0); }
function renderShopFilters(){
  $('shopFilters').innerHTML=['الكل',...state.shops.map(s=>s.name)].map(n=>`<button class="chip ${state.shopFilter===n?'active':''}" onclick="filterShop(${JSON.stringify(n)})">${n}</button>`).join('');
}
function filterShop(n){state.shopFilter=n;renderShopFilters();renderProducts();}
function renderProducts(){
  const q=($('search')?.value||'').trim().toLowerCase();
  const list=state.products.filter(p=>p.active&&p.stock>0&&(!q||p.name.toLowerCase().includes(q)||p.category.toLowerCase().includes(q))&&(state.shopFilter==='الكل'||state.shops.find(s=>s.id===p.shopId)?.name===state.shopFilter));
  $('productGrid').innerHTML=list.length?list.map(p=>`<article class="product"><div class="product-emoji">${p.emoji||'🛍️'}</div><h3>${esc(p.name)}</h3><small>${esc(state.shops.find(s=>s.id===p.shopId)?.name||'متجر')} · ${esc(p.unit)}</small><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add" onclick="addCart(${p.id})">＋ أضف</button></div></article>`).join(''):'<div class="panel">لا توجد منتجات مطابقة حالياً.</div>';
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function addCart(id){state.cart[id]=(state.cart[id]||0)+1;$('cartCount').textContent=Object.values(state.cart).reduce((a,b)=>a+b,0);toast('تمت إضافة المنتج إلى السلة');}
function showCart(){renderCart();$('cartDrawer').classList.remove('hidden');}
function closeCart(){$('cartDrawer').classList.add('hidden');}
function changeQty(id,d){state.cart[id]=(state.cart[id]||0)+d;if(state.cart[id]<=0)delete state.cart[id];renderCart();$('cartCount').textContent=Object.values(state.cart).reduce((a,b)=>a+b,0);}
function renderCart(){
  const rows=Object.entries(state.cart).map(([id,qty])=>({p:state.products.find(p=>p.id===Number(id)),qty})).filter(x=>x.p);
  $('cartItems').innerHTML=rows.length?rows.map(({p,qty})=>`<div class="cart-row"><div><b>${esc(p.name)}</b><br><small>${money(p.price)} للواحد</small></div><div class="qty"><button onclick="changeQty(${p.id},-1)">−</button>${qty}<button onclick="changeQty(${p.id},1)">＋</button></div><b>${money(p.price*qty)}</b></div>`).join(''):'<p>السلة فارغة. أضف بعض المنتجات أولاً.</p>';
  const subtotal=rows.reduce((s,x)=>s+x.p.price*x.qty,0);
  $('cartSummary').innerHTML=rows.length?`<div class="summary"><span>الإجمالي قبل التوصيل</span><span>${money(subtotal)}</span></div><div class="summary"><span>التوصيل</span><span>${money(15)}</span></div><div class="summary"><span>الإجمالي</span><span>${money(subtotal+15)}</span></div>`:'';
}
$('checkoutForm').addEventListener('submit',async e=>{
  e.preventDefault();const rows=Object.entries(state.cart).map(([productId,qty])=>({productId:Number(productId),qty}));
  if(!rows.length)return toast('السلة فارغة');
  const f=Object.fromEntries(new FormData(e.target).entries());
  try{const d=await api('/api/order',{method:'POST',body:JSON.stringify({...f,items:rows})});state.cart={};e.target.reset();closeCart();await refresh();toast(`تم تسجيل طلبك بنجاح. رقم الطلب #${d.order.id}`);}
  catch(err){toast(err.message);}
});
$('productForm').addEventListener('submit',async e=>{
  e.preventDefault();const f=Object.fromEntries(new FormData(e.target).entries());
  try{await api('/api/products',{method:'POST',body:JSON.stringify(f)});e.target.reset();await refresh();toast('تمت إضافة المنتج');}
  catch(err){toast(err.message);}
});
function renderMerchant(){
  $('productShop').innerHTML=state.shops.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');
  $('merchantProducts').innerHTML=`<div class="table-wrap"><table><thead><tr><th>المنتج</th><th>المتجر</th><th>السعر</th><th>المخزون</th><th>الحالة</th></tr></thead><tbody>${state.products.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(state.shops.find(s=>s.id===p.shopId)?.name||'')}</td><td>${money(p.price)}</td><td>${p.stock}</td><td><button class="outline" onclick="toggleProduct(${p.id},${!p.active})">${p.active?'إيقاف':'تفعيل'}</button></td></tr>`).join('')}</tbody></table></div>`;
  $('merchantOrders').innerHTML=state.orders.length?state.orders.map(orderCard).join(''):'<p>لا توجد طلبات حتى الآن.</p>';
}
function orderCard(o){
  const items=o.items.map(i=>`${esc(i.name)} × ${i.qty}`).join('، ');
  return `<article class="order-card"><div class="order-head"><b>طلب #${o.id} · ${esc(o.customer)}</b><span class="status ${o.status==='تم التسليم'?'done':o.status==='ملغي'?'cancel':''}">${esc(o.status)}</span></div><p>${items}</p><p>📍 ${esc(o.address||'لم يحدد')} · 📞 ${esc(o.phone||'—')}</p><div class="order-head"><b>${money(o.total)}</b><span>${esc(o.payment)}</span></div><div class="order-actions"><select class="mini-select" id="status-${o.id}">${state.statuses.map(s=>`<option ${s===o.status?'selected':''}>${s}</option>`).join('')}</select><button class="primary" onclick="updateOrder(${o.id})">حفظ الحالة</button></div></article>`;
}
async function updateOrder(id){try{await api(`/api/orders/${id}`,{method:'PATCH',body:JSON.stringify({status:$(`status-${id}`).value})});await refresh();toast('تم تحديث حالة الطلب');}catch(e){toast(e.message);}}
async function toggleProduct(id,active){try{await api(`/api/products/${id}`,{method:'PATCH',body:JSON.stringify({active})});await refresh();toast('تم تحديث المنتج');}catch(e){toast(e.message);}}
function renderCourier(){
  const list=state.orders.filter(o=>!['تم التسليم','ملغي'].includes(o.status));
  $('courierOrders').innerHTML=list.length?list.map(o=>`<article class="order-card"><div class="order-head"><b>طلب توصيل #${o.id}</b><span class="status">${esc(o.status)}</span></div><p>العميل: ${esc(o.customer)} · الهاتف: ${esc(o.phone)}</p><p>العنوان: ${esc(o.address)}</p><div class="order-actions"><button class="outline" onclick="claimOrder(${o.id})">استلام التوصيل</button><button class="primary" onclick="deliverOrder(${o.id})">تم التسليم</button></div></article>`).join(''):'<div class="panel">لا توجد طلبات توصيل متاحة حالياً.</div>';
}
async function claimOrder(id){try{await api(`/api/orders/${id}`,{method:'PATCH',body:JSON.stringify({courier:'مندوب وِصلة',status:'خرج للتوصيل'})});await refresh();toast('تم استلام الطلب');}catch(e){toast(e.message);}}
async function deliverOrder(id){try{await api(`/api/orders/${id}`,{method:'PATCH',body:JSON.stringify({courier:'مندوب وِصلة',status:'تم التسليم'})});await refresh();toast('تم تأكيد التسليم');}catch(e){toast(e.message);}}
function renderAdmin(){
  const total=state.orders.reduce((s,o)=>s+o.total,0), pending=state.orders.filter(o=>!['تم التسليم','ملغي'].includes(o.status)).length;
  $('adminStats').innerHTML=[['إجمالي الطلبات',state.orders.length],['طلبات قيد التنفيذ',pending],['إجمالي المبيعات',money(total)],['عدد المنتجات',state.products.length]].map(([a,b])=>`<div class="stat"><small>${a}</small><strong>${b}</strong></div>`).join('');
  $('adminOrders').innerHTML=state.orders.length?`<div class="table-wrap"><table><thead><tr><th>رقم الطلب</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th><th>تحديث</th></tr></thead><tbody>${state.orders.map(o=>`<tr><td>#${o.id}</td><td>${esc(o.customer)}</td><td>${money(o.total)}</td><td><span class="status">${esc(o.status)}</span></td><td><select class="mini-select" id="status-${o.id}">${state.statuses.map(s=>`<option ${s===o.status?'selected':''}>${s}</option>`).join('')}</select> <button class="outline" onclick="updateOrder(${o.id})">حفظ</button></td></tr>`).join('')}</tbody></table></div>`:'<p>لا توجد طلبات مسجلة بعد.</p>';
  $('adminShops').innerHTML=state.shops.map(s=>`<div class="cart-row"><b>${esc(s.name)}</b><span>${esc(s.category)} · ${esc(s.area)}</span></div>`).join('');
}
async function resetDemo(){if(!confirm('سيتم حذف الطلبات والمنتجات المضافة وإعادة بيانات التجربة. هل أنت متأكد؟'))return;try{await api('/api/admin/reset-demo',{method:'POST',body:'{}'});state.cart={};await refresh();toast('تمت إعادة بيانات التجربة');}catch(e){toast(e.message);}}
refresh().catch(e=>toast(e.message));


// PWA installation support (Android/desktop prompt + iOS guidance)
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault(); deferredInstallPrompt = event;
  const btn = document.getElementById('installAppBtn'); if (btn) btn.classList.remove('hidden');
});
window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null; const btn = document.getElementById('installAppBtn');
  if (btn) { btn.textContent = '✓ وِصلة مثبتة'; btn.disabled = true; }
  toast('تم تثبيت وِصلة بنجاح');
});
async function installWesla() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (choice && choice.outcome === 'accepted') toast('جاري تثبيت وِصلة');
    return;
  }
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  const help = document.getElementById('installHelp');
  const text = document.getElementById('installHelpText');
  if (isStandalone) text.textContent = 'وِصلة مثبتة بالفعل على جهازك.';
  else if (isIOS) text.textContent = 'على iPhone: افتح زر المشاركة في Safari، ثم اختر «إضافة إلى الشاشة الرئيسية» وبعدها اضغط «إضافة».';
  else text.textContent = 'إذا لم يظهر خيار التثبيت، افتح قائمة المتصفح (⋮ أو …) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». يلزم فتح وِصلة من رابط HTTPS عام لتفعيل التثبيت خارج هذا الكمبيوتر.';
  help.classList.remove('hidden');
}
function closeInstallHelp() { document.getElementById('installHelp').classList.add('hidden'); }
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(err => console.warn('PWA service worker:', err)));
