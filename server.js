const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = Number(process.env.PORT || 3030);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
fs.mkdirSync(DATA_DIR, { recursive: true });

const seed = {
  shops: [
    { id: 1, name: 'سوبر ماركت البركة', category: 'بقالة', area: 'وسط ههيا', active: true },
    { id: 2, name: 'خضروات أبو أحمد', category: 'خضروات وفاكهة', area: 'شارع الجمهورية', active: true },
    { id: 3, name: 'صيدلية الشفاء', category: 'صيدلية', area: 'المحطة', active: true }
  ],
  products: [
    { id: 1, shopId: 1, name: 'لبن كامل الدسم', category: 'ألبان', price: 38, unit: 'عبوة 1 لتر', stock: 30, active: true, emoji: '🥛' },
    { id: 2, shopId: 1, name: 'أرز مصري', category: 'بقالة', price: 32, unit: 'كيلو', stock: 50, active: true, emoji: '🍚' },
    { id: 3, shopId: 1, name: 'زيت عباد الشمس', category: 'بقالة', price: 85, unit: 'زجاجة', stock: 20, active: true, emoji: '🫗' },
    { id: 4, shopId: 2, name: 'طماطم', category: 'خضروات', price: 18, unit: 'كيلو', stock: 40, active: true, emoji: '🍅' },
    { id: 5, shopId: 2, name: 'موز', category: 'فاكهة', price: 35, unit: 'كيلو', stock: 25, active: true, emoji: '🍌' },
    { id: 6, shopId: 2, name: 'خيار', category: 'خضروات', price: 20, unit: 'كيلو', stock: 30, active: true, emoji: '🥒' },
    { id: 7, shopId: 3, name: 'مناديل ورقية', category: 'مستلزمات', price: 25, unit: 'عبوة', stock: 15, active: true, emoji: '🧻' }
  ],
  orders: [],
  nextProductId: 8,
  nextOrderId: 1001
};

function loadDB() {
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch { fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8'); return structuredClone(seed); }
}
let db = loadDB();
function save() { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8'); }
function send(res, status, data, type='application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 1e6) reject(new Error('حجم الطلب كبير')); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('بيانات غير صحيحة')); } });
    req.on('error', reject);
  });
}
const statuses = ['جديد', 'قيد التجهيز', 'جاهز للاستلام', 'خرج للتوصيل', 'تم التسليم', 'ملغي'];
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json', '.ico':'image/x-icon' };

async function handler(req, res) {
  if (req.method === 'OPTIONS') return send(res, 204, '');
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = u.pathname;

  if (p === '/api/bootstrap' && req.method === 'GET') {
    return send(res, 200, { shops: db.shops, products: db.products, orders: db.orders, statuses });
  }
  if (p === '/api/order' && req.method === 'POST') {
    const b = await readBody(req);
    if (!Array.isArray(b.items) || !b.items.length) return send(res, 400, { error: 'السلة فارغة' });
    const items = [];
    for (const row of b.items) {
      const product = db.products.find(x => x.id === Number(row.productId) && x.active);
      const qty = Math.max(1, Math.min(99, Number(row.qty) || 1));
      if (!product || product.stock < qty) return send(res, 400, { error: `الكمية غير متاحة: ${product ? product.name : 'منتج غير موجود'}` });
      items.push({ productId: product.id, shopId: product.shopId, name: product.name, price: product.price, qty });
    }
    const subtotal = items.reduce((s, x) => s + x.price * x.qty, 0);
    const delivery = 15;
    const order = {
      id: db.nextOrderId++, customer: String(b.customer || 'عميل وِصلة').slice(0,80),
      phone: String(b.phone || '').slice(0,30), address: String(b.address || '').slice(0,180),
      payment: b.payment === 'online' ? 'إلكتروني (تجريبي)' : 'كاش عند الاستلام',
      items, subtotal, delivery, total: subtotal + delivery,
      status: 'جديد', courier: '', createdAt: new Date().toISOString()
    };
    for (const x of items) db.products.find(p => p.id === x.productId).stock -= x.qty;
    db.orders.unshift(order); save();
    return send(res, 201, { order });
  }
  if (p === '/api/products' && req.method === 'POST') {
    const b = await readBody(req);
    const name = String(b.name || '').trim();
    const price = Number(b.price), shopId = Number(b.shopId);
    if (!name || !Number.isFinite(price) || price <= 0 || !db.shops.some(s => s.id === shopId)) return send(res, 400, { error: 'راجع اسم المنتج والسعر والمتجر' });
    const product = { id: db.nextProductId++, shopId, name: name.slice(0,80), category: String(b.category || 'عام').slice(0,40), price, unit: String(b.unit || 'قطعة').slice(0,30), stock: Math.max(0, Number(b.stock) || 0), active: true, emoji: '🛍️' };
    db.products.unshift(product); save(); return send(res, 201, { product });
  }
  const productMatch = p.match(/^\/api\/products\/(\d+)$/);
  if (productMatch && req.method === 'PATCH') {
    const b = await readBody(req), product = db.products.find(x => x.id === Number(productMatch[1]));
    if (!product) return send(res, 404, { error: 'المنتج غير موجود' });
    if (b.active !== undefined) product.active = !!b.active;
    if (b.stock !== undefined) product.stock = Math.max(0, Number(b.stock) || 0);
    save(); return send(res, 200, { product });
  }
  const orderMatch = p.match(/^\/api\/orders\/(\d+)$/);
  if (orderMatch && req.method === 'PATCH') {
    const b = await readBody(req), order = db.orders.find(x => x.id === Number(orderMatch[1]));
    if (!order) return send(res, 404, { error: 'الطلب غير موجود' });
    if (b.status && statuses.includes(b.status)) order.status = b.status;
    if (b.courier !== undefined) order.courier = String(b.courier).slice(0,80);
    save(); return send(res, 200, { order });
  }
  if (p === '/api/admin/reset-demo' && req.method === 'POST') {
    db = structuredClone(seed); save(); return send(res, 200, { ok: true });
  }

  let file = p === '/' ? 'index.html' : decodeURIComponent(p.slice(1));
  const full = path.resolve(ROOT, 'public', file);
  if (!full.startsWith(path.resolve(ROOT, 'public') + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(full, (err, data) => {
    if (err) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    send(res, 200, data, mime[path.extname(full)] || 'application/octet-stream');
  });
}
http.createServer((req,res) => handler(req,res).catch(e => send(res, 500, { error: e.message || 'خطأ داخلي' }))).listen(PORT, '127.0.0.1', () => {
  console.log(`WESLA is running at http://localhost:${PORT}`);
  console.log('Keep this window open while using the app. Press Ctrl+C to stop.');
});
