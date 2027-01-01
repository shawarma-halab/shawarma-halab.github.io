'use strict';

/* شاورما حلب — GitHub Pages + Supabase
   من غير إعدادات Supabase الموقع بيشتغل Demo محلي (منيو وسلة بس).
   مع الإعدادات: حسابات وعناوين وطلبات ولوحة إدارة وتنبيه فوري. */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = (n) => `${Number(n || 0).toLocaleString('ar-EG', {maximumFractionDigits: 2})} ج.م`;

const cfg = window.APP_CONFIG || {};
const isConfigured = Boolean(
  cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
  !cfg.SUPABASE_URL.includes('YOUR_') && !cfg.SUPABASE_ANON_KEY.includes('YOUR_')
);
const supabaseClient = (isConfigured && window.supabase)
  ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
  : null;
const DEMO = !supabaseClient;

const STATUS = {
  new: 'جديد', accepted: 'تم القبول', preparing: 'بيتحضر',
  on_the_way: 'في الطريق', ready: 'جاهز للاستلام',
  delivered: 'تم التوصيل/الاستلام', cancelled: 'ملغي'
};
const STATUS_STEPS = ['new', 'accepted', 'preparing', 'on_the_way', 'delivered'];
const DEFAULT_DELIVERY_ZONES = [{"name":"الإبراهيمية","fee":15},{"name":"اللاجيتيه","fee":15},{"name":"كامب شيزار","fee":15},{"name":"الإبراهيمية أبو قير","fee":20},{"name":"كامب شيزار أبو قير","fee":20},{"name":"الشاطبي بحر","fee":20},{"name":"سبورتنج بحر","fee":20},{"name":"كليوباترا","fee":20},{"name":"سيدي بشر بحري","fee":20},{"name":"ميامي","fee":20},{"name":"بير مسعود","fee":20},{"name":"ميامي أول كوبري الأكاديمية","fee":20},{"name":"إسكندر إبراهيم","fee":20},{"name":"سيدي جابر","fee":25},{"name":"سبورتنج أبوقير","fee":25},{"name":"سموحة 1","fee":25},{"name":"الأزاريطة","fee":25},{"name":"المنشية بحر","fee":25},{"name":"محطة الرمل","fee":25},{"name":"الشاطبي","fee":25},{"name":"العصافرة بحري","fee":25},{"name":"المندرة بحري","fee":25},{"name":"محمد نجيب","fee":25},{"name":"فيكتوريا","fee":25},{"name":"لوران","fee":25},{"name":"سيدي بشر قبلي","fee":25},{"name":"سيدي بشر ترام","fee":25},{"name":"ترام السيوف","fee":25},{"name":"مدينة فيصل","fee":25},{"name":"45 قبل أبو كمال","fee":25},{"name":"45 بحري","fee":25},{"name":"كفر عبده","fee":30},{"name":"بوكلي","fee":30},{"name":"ستانلي","fee":30},{"name":"رشدي","fee":30},{"name":"سموحة 2","fee":30},{"name":"قناة السويس","fee":30},{"name":"الحضرة البحرية","fee":30},{"name":"محطة مصر المحطة","fee":30},{"name":"كوم الدكة","fee":30},{"name":"بحري بحر","fee":30},{"name":"المنشية","fee":30},{"name":"العصافرة قبلي","fee":30},{"name":"المندرة قبلي","fee":30},{"name":"جليم","fee":30},{"name":"الساعة","fee":30},{"name":"ميامي الجديدة","fee":30},{"name":"المعهد الديني / عصافرة قبلي","fee":30},{"name":"أرض الفضالي","fee":30},{"name":"45 شارع 30","fee":30},{"name":"الرأس السودا","fee":30},{"name":"سان ستيفانو","fee":30},{"name":"عبد الوهاب","fee":30},{"name":"السيوف","fee":30},{"name":"المنتزة","fee":30},{"name":"ونجت","fee":35},{"name":"سابا باشا","fee":35},{"name":"تعاونيات سموحة","fee":35},{"name":"العطارين","fee":35},{"name":"محرم بيه","fee":35},{"name":"الحضرة القديمة","fee":35},{"name":"الحضرة القبلية","fee":35},{"name":"محطة مصر","fee":35},{"name":"رأس التين","fee":35},{"name":"بحري","fee":35},{"name":"باب 10","fee":35},{"name":"جناكليس","fee":35},{"name":"المعمورة الشاطئ","fee":35},{"name":"فلمنج","fee":35},{"name":"الفلكي","fee":35},{"name":"باكوس","fee":35},{"name":"أبو سليمان","fee":35},{"name":"إسكوت","fee":35},{"name":"ملاحة قسم منتزه ثالث","fee":35},{"name":"غبريال","fee":35},{"name":"جرين بلازا","fee":40},{"name":"راغب","fee":40},{"name":"الحضرة الجديدة","fee":40},{"name":"المعمورة البلد","fee":40},{"name":"طوسون","fee":45},{"name":"أبو قير","fee":50}];

const state = {
  store: null,
  user: null,
  profile: null,
  addresses: [],
  myOrders: [],
  adminOrders: [],
  adminCustomers: [],
  cart: JSON.parse(localStorage.getItem('shawarma-cart') || '[]'),
  branchId: localStorage.getItem('shawarma-branch') || '',
  fulfillment: 'delivery',
  modalItem: null,
  modalQty: 1,
  soundEnabled: false,
  audioCtx: null,
  alertTimer: null,
  realtimeChannel: null,
  knownAdminOrderIds: new Set()
};

function toast(msg, ms = 3400) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.hidden = true; }, ms);
}

function demoStore() {
  const d = window.MENU_DATA;
  return {
    branches: d.branches, categories: d.categories, items: d.menu_items,
    addons: d.addons, settings: { ...d.settings }
  };
}

async function loadStore() {
  if (DEMO) { state.store = demoStore(); return; }
  const [branches, categories, items, addons, settings] = await Promise.all([
    supabaseClient.from('branches').select('*').order('sort_order'),
    supabaseClient.from('categories').select('*').order('sort_order'),
    supabaseClient.from('menu_items').select('*').order('sort_order'),
    supabaseClient.from('addons').select('*').order('sort_order'),
    supabaseClient.from('settings').select('*')
  ]);
  for (const r of [branches, categories, items, addons, settings]) {
    if (r.error) throw r.error;
  }
  const settingsObj = { delivery_fee: 0, whatsapp: '01281097471', ordering_open: true };
  for (const row of settings.data || []) settingsObj[row.key] = row.value;
  state.store = {
    branches: branches.data || [], categories: categories.data || [],
    items: items.data || [], addons: addons.data || [], settings: settingsObj
  };
}

const itemById = (id) => state.store.items.find((i) => i.id === id);
const branchById = (id) => state.store.branches.find((b) => b.id === id);
const deliveryZones = () => Array.isArray(state.store?.settings?.delivery_zones) && state.store.settings.delivery_zones.length
  ? state.store.settings.delivery_zones : DEFAULT_DELIVERY_ZONES;
const selectedAddress = () => state.addresses.find((a) => a.id === $('#checkoutAddress')?.value);
const deliveryFee = () => {
  if (state.fulfillment !== 'delivery') return 0;
  const area = selectedAddress()?.area;
  const zone = deliveryZones().find((z) => z.name === area);
  return zone ? Number(zone.fee || 0) : Number(state.store.settings.delivery_fee || 0);
};
function renderDeliveryZones() {
  const sel = $('#addrArea');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">اختار المنطقة</option>' + deliveryZones()
    .map((z) => `<option value="${esc(z.name)}">${esc(z.name)}</option>`).join('');
  if (current) sel.value = current;
}

function whatsappLink(text) {
  let num = String(state.store.settings.whatsapp || '01281097471').replace(/\D/g, '');
  if (num.startsWith('0')) num = '20' + num.slice(1);
  return `https://wa.me/${num}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/* ---------- Menu rendering ---------- */
function renderBranches() {
  const sel = $('#branchSelect');
  sel.innerHTML = state.store.branches.map((b) =>
    `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');
  if (!branchById(state.branchId)) state.branchId = state.store.branches[0]?.id || '';
  sel.value = state.branchId;
  updateBranchInfo();
  $('#branchesList').innerHTML = state.store.branches.map((b) => `
    <article class="branch-card">
      <h3>${esc(b.name)}</h3>
      <p>📍 ${esc(b.address)}</p>
      <p>📞 ${esc(b.phones)}</p>
    </article>`).join('');
  $('#heroWhatsapp').href = whatsappLink('أهلًا شاورما حلب، عايز أطلب.');
}

function updateBranchInfo() {
  const b = branchById(state.branchId);
  $('#branchInfo').textContent = b ? `${b.name}: ${b.address} — ${b.phones}` : '';
}

function renderChips() {
  $('#categoryChips').innerHTML =
    `<button type="button" class="chip active" data-chip="">الكل</button>` +
    state.store.categories.map((c) =>
      `<button type="button" class="chip" data-chip="${esc(c.id)}">${esc(c.name)}</button>`).join('');
}

function priceLabel(item) {
  const variants = item.variants || [];
  if (variants.length) {
    const min = Math.min(...variants.map((v) => Number(v.price)));
    return `<small>يبدأ من</small> ${money(min)}`;
  }
  return money(item.price);
}

function renderMenu() {
  const q = $('#searchInput').value.trim();
  let anyVisible = false;
  $('#menuContainer').innerHTML = state.store.categories.map((cat) => {
    const items = state.store.items.filter((i) =>
      i.category_id === cat.id && (!q || i.name.includes(q) || (i.description || '').includes(q)));
    if (!items.length) return '';
    anyVisible = true;
    return `<section class="menu-category" id="cat-${esc(cat.id)}">
      <h2>${esc(cat.name)}</h2>
      <div class="menu-grid">${items.map((item) => `
        <article class="menu-card ${item.is_available ? '' : 'unavailable'}">
          <img class="menu-img" src="assets/menu/${esc(item.category_id)}.jpg" alt="${esc(item.name)}" loading="lazy" onerror="this.src='assets/hero.jpg'">
          <h3>${esc(item.name)}</h3>
          ${item.description ? `<p class="desc">${esc(item.description)}</p>` : '<p class="desc"></p>'}
          <div class="foot">
            <span class="price">${priceLabel(item)}</span>
            ${item.is_available
              ? `<button type="button" class="btn btn-primary" data-add-item="${esc(item.id)}">أضف +</button>`
              : '<span class="unavailable-tag">غير متاح حاليًا</span>'}
          </div>
        </article>`).join('')}
      </div>
    </section>`;
  }).join('');
  $('#menuEmpty').hidden = anyVisible;
}

/* ---------- Cart ---------- */
function saveCart() { localStorage.setItem('shawarma-cart', JSON.stringify(state.cart)); }
function cartCount() { return state.cart.reduce((s, l) => s + l.quantity, 0); }
function lineUnitPrice(line) {
  const item = itemById(line.menu_item_id);
  if (!item) return 0;
  let price = Number(item.price);
  const variant = (item.variants || []).find((v) => v.id === line.variant_id);
  if (variant) price = Number(variant.price);
  for (const addonId of line.addon_ids || []) {
    const addon = state.store.addons.find((a) => a.id === addonId);
    if (addon) price += Number(addon.price);
  }
  return price;
}
function cartSubtotal() {
  return state.cart.reduce((s, l) => s + lineUnitPrice(l) * l.quantity, 0);
}

function renderCart() {
  $('#cartCount').textContent = cartCount();
  const wrap = $('#cartItems');
  if (!state.cart.length) {
    wrap.innerHTML = '<p class="empty">السلة فاضية. اختار حاجة من المنيو 🌯</p>';
  } else {
    wrap.innerHTML = state.cart.map((line, idx) => {
      const item = itemById(line.menu_item_id);
      if (!item) return '';
      const variant = (item.variants || []).find((v) => v.id === line.variant_id);
      const addonNames = (line.addon_ids || [])
        .map((id) => state.store.addons.find((a) => a.id === id)?.name).filter(Boolean);
      return `<div class="cart-line">
        <div class="top"><strong>${esc(item.name)}${variant ? ` — ${esc(variant.label)}` : ''}</strong>
        <strong>${money(lineUnitPrice(line) * line.quantity)}</strong></div>
        ${addonNames.length ? `<div class="meta">إضافات: ${esc(addonNames.join('، '))}</div>` : ''}
        ${line.notes ? `<div class="meta">ملاحظة: ${esc(line.notes)}</div>` : ''}
        <div class="top" style="margin-top:.45rem">
          <span class="qty-control">
            <button type="button" data-cart-dec="${idx}" aria-label="تقليل">−</button>
            <strong>${line.quantity}</strong>
            <button type="button" data-cart-inc="${idx}" aria-label="زيادة">+</button>
          </span>
          <button type="button" class="remove-btn" data-cart-remove="${idx}">حذف</button>
        </div>
      </div>`;
    }).join('');
  }
  const subtotal = cartSubtotal();
  const fee = state.cart.length ? deliveryFee() : 0;
  $('#cartSubtotal').textContent = money(subtotal);
  $('#cartDeliveryFee').textContent = money(fee);
  $('#cartDeliveryRow').style.display = state.fulfillment === 'delivery' ? '' : 'none';
  $('#cartTotal').textContent = money(subtotal + fee);
  $('#checkoutAddressWrap').style.display = state.fulfillment === 'delivery' ? '' : 'none';
  renderCheckoutAddresses();
  updateWhatsappOrderLink();
}

function orderSummaryText() {
  const branch = branchById(state.branchId);
  const lines = state.cart.map((line) => {
    const item = itemById(line.menu_item_id);
    if (!item) return '';
    const variant = (item.variants || []).find((v) => v.id === line.variant_id);
    const addonNames = (line.addon_ids || [])
      .map((id) => state.store.addons.find((a) => a.id === id)?.name).filter(Boolean);
    return `- ${item.name}${variant ? ` (${variant.label})` : ''} × ${line.quantity}` +
      `${addonNames.length ? ` + ${addonNames.join('، ')}` : ''} = ${money(lineUnitPrice(line) * line.quantity)}`;
  }).filter(Boolean);
  const fee = deliveryFee();
  return [
    'أهلًا شاورما حلب، عايز أطلب:',
    ...lines,
    `الفرع: ${branch ? branch.name : ''}`,
    `الاستلام: ${state.fulfillment === 'delivery' ? 'دليفري' : 'استلام من الفرع'}`,
    `سعر المنتجات: ${money(cartSubtotal())}`,
    ...(state.fulfillment === 'delivery' ? [`خدمة التوصيل: ${money(fee)}`] : []),
    `الإجمالي عند الاستلام: ${money(cartSubtotal() + fee)}`
  ].join('\n');
}
function updateWhatsappOrderLink() {
  $('#whatsappOrderBtn').href = whatsappLink(state.cart.length ? orderSummaryText() : 'أهلًا شاورما حلب، عايز أطلب.');
}

function openCart() {
  $('#cartOverlay').hidden = false;
  $('#cartDrawer').classList.add('open');
  $('#cartDrawer').setAttribute('aria-hidden', 'false');
}
function closeCart() {
  $('#cartOverlay').hidden = true;
  $('#cartDrawer').classList.remove('open');
  $('#cartDrawer').setAttribute('aria-hidden', 'true');
}

/* ---------- Item modal ---------- */
const NO_ADDONS = new Set(['extra-mozzarella','extra-cheddar','extra-texas','extra-ranch','extra-bbq','extra-sweet-chili','maria-extra','spiro-spathis','small-water','big-cola']);
function openItemModal(itemId) {
  const item = itemById(itemId);
  if (!item) return;
  state.modalItem = item;
  state.modalQty = 1;
  $('#qtyValue').textContent = '1';
  $('#itemNote').value = '';
  $('#itemModalTitle').textContent = item.name;
  $('#itemModalDesc').textContent = item.description || '';
  const variants = item.variants || [];
  $('#itemVariants').innerHTML = variants.length
    ? `<strong>اختر الحجم/الاختيار</strong><div class="option-list">${variants.map((v, i) => `
        <label><span><input type="radio" name="variant" value="${esc(v.id)}" ${i === 0 ? 'checked' : ''}> ${esc(v.label)}</span><span>${money(v.price)}</span></label>`).join('')}</div>`
    : `<p class="price">${money(item.price)}</p>`;
  const showAddons = item.category_id !== 'extras' && !NO_ADDONS.has(item.id);
  $('#itemAddons').innerHTML = showAddons && state.store.addons.length
    ? `<strong>إضافات</strong><div class="option-list">${state.store.addons.filter((a) => a.is_available).map((a) => `
        <label><span><input type="checkbox" name="addon" value="${esc(a.id)}"> ${esc(a.name)}</span><span>+ ${money(a.price)}</span></label>`).join('')}</div>`
    : '';
  updateAddToCartLabel();
  $('#itemModal').hidden = false;
}
function modalUnitPrice() {
  const item = state.modalItem;
  if (!item) return 0;
  let price = Number(item.price);
  const chosen = $('input[name="variant"]:checked');
  if (chosen) {
    const v = (item.variants || []).find((x) => x.id === chosen.value);
    if (v) price = Number(v.price);
  }
  $$('input[name="addon"]:checked').forEach((box) => {
    const a = state.store.addons.find((x) => x.id === box.value);
    if (a) price += Number(a.price);
  });
  return price;
}
function updateAddToCartLabel() {
  $('#addToCartBtn').textContent = `أضف للسلة — ${money(modalUnitPrice() * state.modalQty)}`;
}
function addModalToCart() {
  const item = state.modalItem;
  if (!item) return;
  const variantId = $('input[name="variant"]:checked')?.value || null;
  const addonIds = $$('input[name="addon"]:checked').map((b) => b.value).sort();
  const notes = $('#itemNote').value.trim();
  const key = JSON.stringify([item.id, variantId, addonIds, notes]);
  const existing = state.cart.find((l) => l.key === key);
  if (existing) existing.quantity += state.modalQty;
  else state.cart.push({ key, menu_item_id: item.id, variant_id: variantId, addon_ids: addonIds, notes, quantity: state.modalQty });
  saveCart(); renderCart();
  $('#itemModal').hidden = true;
  toast(`اتضاف ${item.name} للسلة ✅`);
  openCart();
}

/* ---------- Auth / profile / addresses ---------- */
function isAdmin() { return state.profile?.role === 'admin'; }

async function loadProfile() {
  if (!state.user) { state.profile = null; return; }
  const { data, error } = await supabaseClient.from('profiles').select('*').eq('id', state.user.id).maybeSingle();
  if (error) throw error;
  state.profile = data;
}

async function loadAddresses() {
  if (!state.user) { state.addresses = []; return; }
  const { data, error } = await supabaseClient.from('addresses').select('*')
    .eq('user_id', state.user.id).order('is_default', { ascending: false }).order('created_at');
  if (error) throw error;
  state.addresses = data || [];
}

function addressText(a) {
  if (!a) return '';
  return [a.label, a.city, a.area, a.street, a.building && `عمارة ${a.building}`,
    a.floor && `دور ${a.floor}`, a.apartment && `شقة ${a.apartment}`, a.landmark]
    .filter(Boolean).join(' — ');
}

function renderAccount() {
  const loggedIn = Boolean(state.user);
  $('#ordersNav').hidden = !loggedIn;
  $('#accountNav').hidden = !loggedIn;
  $('#adminNav').hidden = !isAdmin();
  $('#authBtn').textContent = loggedIn
    ? (state.profile?.full_name || state.user.email || 'حسابي')
    : 'تسجيل الدخول';
  if (loggedIn && state.profile) {
    $('#profileName').value = state.profile.full_name || '';
    $('#profilePhone').value = state.profile.phone || '';
    $('#profileEmail').value = state.profile.email || state.user.email || '';
  }
  $('#addressesList').innerHTML = state.addresses.length
    ? state.addresses.map((a) => `<div class="address-item">
        <strong>${esc(a.label)}</strong>${a.is_default ? ' <span class="status-tag">افتراضي</span>' : ''}
        <div class="muted">${esc(addressText(a))}</div>
        <div class="row" style="margin-top:.4rem">
          <button type="button" class="btn btn-ghost" data-edit-address="${esc(a.id)}">تعديل</button>
          <button type="button" class="btn btn-danger-ghost" data-delete-address="${esc(a.id)}">حذف</button>
        </div>
      </div>`).join('')
    : '<p class="muted">لسه مفيش عناوين محفوظة. ضيف عنوانك تحت عشان الطلب يبقى أسرع.</p>';
  renderCheckoutAddresses();
}

function renderCheckoutAddresses() {
  const sel = $('#checkoutAddress');
  if (!sel) return;
  if (DEMO) {
    sel.innerHTML = '<option value="">وضع تجريبي — اربط Supabase لحفظ العناوين</option>';
    $('#checkoutAddressHint').textContent = '';
    return;
  }
  if (!state.user) {
    sel.innerHTML = '<option value="">سجل دخول الأول عشان تختار عنوان</option>';
    $('#checkoutAddressHint').textContent = '';
    return;
  }
  const current = sel.value;
  sel.innerHTML = state.addresses.length
    ? state.addresses.map((a) => `<option value="${esc(a.id)}">${esc(addressText(a))}</option>`).join('')
    : '<option value="">مفيش عنوان محفوظ — ضيفه من «حسابي»</option>';
  const def = state.addresses.find((a) => a.id === current) || state.addresses.find((a) => a.is_default);
  if (def) sel.value = def.id;
  $('#checkoutAddressHint').textContent = state.addresses.length ? '' : 'افتح «حسابي» وضيف عنوان التوصيل الأول.';
}

/* ---------- Orders ---------- */
function orderCard(order, admin = false) {
  const branch = branchById(order.branch_id);
  const items = (order.order_items || []).map((li) => {
    const addons = Array.isArray(li.addons) ? li.addons.map((a) => a.name).join('، ') : '';
    return `<li>${esc(li.item_name)}${li.variant_label ? ` (${esc(li.variant_label)})` : ''} × ${li.quantity}` +
      `${addons ? ` + ${esc(addons)}` : ''} — ${money(li.line_total)}${li.notes ? ` <span class="muted">(${esc(li.notes)})</span>` : ''}</li>`;
  }).join('');
  const stepIndex = STATUS_STEPS.indexOf(order.status);
  const timeline = order.status === 'cancelled' ? '' :
    `<div class="timeline">${STATUS_STEPS.map((s, i) =>
      `<span class="${i <= stepIndex ? 'done' : ''}">${STATUS[s]}</span>`).join('')}</div>`;
  const addr = order.address_snapshot ? addressText(order.address_snapshot) : '';
  return `<article class="order-card ${order.status === 'new' ? 'new-order' : ''}" data-order-card="${esc(order.id)}">
    <div class="order-head">
      <strong>طلب #${esc(String(order.id).slice(0, 8))}</strong>
      <span class="status-tag ${esc(order.status)}">${STATUS[order.status] || esc(order.status)}</span>
    </div>
    <div class="muted">${new Date(order.created_at).toLocaleString('ar-EG')} · ${esc(branch?.name || '')} ·
      ${order.fulfillment_type === 'delivery' ? 'دليفري' : 'استلام من الفرع'} · الدفع عند الاستلام</div>
    ${admin ? `<div><strong>${esc(order.customer_name)}</strong> — <a href="tel:${esc(order.customer_phone)}">${esc(order.customer_phone)}</a>
      ${order.customer_email ? `<span class="muted">${esc(order.customer_email)}</span>` : ''}</div>` : ''}
    ${addr ? `<div class="muted">📍 ${esc(addr)}</div>` : ''}
    <ul class="order-items">${items}</ul>
    ${order.notes ? `<div class="muted">ملاحظات: ${esc(order.notes)}</div>` : ''}
    <div class="row" style="justify-content:space-between">
      <span>سعر المنتجات ${money(order.subtotal)}${order.fulfillment_type === 'delivery' ? ` + خدمة التوصيل ${money(order.delivery_fee)}` : ''}</span>
      <strong>الإجمالي ${money(order.total)}</strong>
    </div>
    ${timeline}
    ${admin ? `<div class="row" style="margin-top:.7rem">
        <button type="button" class="btn btn-primary" data-print-order="${esc(order.id)}">🖨️ طباعة الطلب</button>
        <label class="field"><span>حالة الطلب</span>
          <select class="status-select" data-order-status="${esc(order.id)}">
            ${Object.entries(STATUS).map(([v, label]) =>
              `<option value="${v}" ${v === order.status ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
        </label>
      </div>`
      : (order.status === 'new'
        ? `<button type="button" class="btn btn-danger-ghost" data-cancel-order="${esc(order.id)}" style="margin-top:.7rem">إلغاء الطلب</button>`
        : '')}
  </article>`;
}

function printOrder(order) {
  const branch = branchById(order.branch_id);
  const addr = order.address_snapshot ? addressText(order.address_snapshot) : '';
  const items = (order.order_items || []).map((li) => {
    const addons = Array.isArray(li.addons) ? li.addons.map((a) => a.name).join('، ') : '';
    return `<tr><td>${esc(li.item_name)}${li.variant_label ? ` (${esc(li.variant_label)})` : ''}${addons ? `<br><small>+ ${esc(addons)}</small>` : ''}${li.notes ? `<br><small>(${esc(li.notes)})</small>` : ''}</td><td class="c">${li.quantity}</td><td class="l">${money(li.line_total)}</td></tr>`;
  }).join('');
  const w = window.open('', '_blank', 'width=420,height=700');
  if (!w) { toast('اسمح بالنوافذ المنبثقة عشان الطباعة تشتغل', 6200); return; }
  w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>طلب ${esc(String(order.id).slice(0,8))}</title>
  <style>@page{size:80mm auto;margin:4mm}body{font-family:Arial,sans-serif;width:72mm;margin:0 auto;color:#000}h1{text-align:center;font-size:22px;margin:4px 0}.c{text-align:center}.l{text-align:left}.big{font-size:19px;font-weight:bold}.addr{font-size:18px;font-weight:bold;border:2px solid #000;padding:8px;margin:8px 0;line-height:1.7}table{width:100%;border-collapse:collapse}td{padding:5px 2px;border-bottom:1px dashed #999;vertical-align:top}.tot{font-size:20px;font-weight:bold;border-top:2px solid #000;padding-top:8px;margin-top:8px}.row{display:flex;justify-content:space-between;padding:3px 0}</style></head><body>
  <h1>شاورما حلب</h1><div class="c">طلب #${esc(String(order.id).slice(0,8))}<br>${new Date(order.created_at).toLocaleString('ar-EG')}<br>${esc(branch?.name || '')} — ${order.fulfillment_type === 'delivery' ? 'دليفري' : 'استلام من الفرع'}</div>
  <hr><div class="big">العميل: ${esc(order.customer_name || '')}</div>
  <div class="big">الموبايل: ${esc(order.customer_phone || '')}</div>
  ${addr ? `<div class="addr">العنوان:<br>${esc(addr)}</div>` : ''}
  <table>${items}</table>
  ${order.notes ? `<p><strong>ملاحظات:</strong> ${esc(order.notes)}</p>` : ''}
  <div class="row"><span>سعر المنتجات</span><span>${money(order.subtotal)}</span></div>
  ${order.fulfillment_type === 'delivery' ? `<div class="row"><span>خدمة التوصيل</span><span>${money(order.delivery_fee)}</span></div>` : ''}
  <div class="row tot"><span>الإجمالي عند الاستلام</span><span>${money(order.total)}</span></div>
  <script>window.onload=()=>{window.print();}<\/script></body></html>`);
  w.document.close();
}

async function loadMyOrders() {
  if (!state.user) { state.myOrders = []; }
  else {
    const { data, error } = await supabaseClient.from('orders')
      .select('*, order_items(*)').eq('user_id', state.user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    state.myOrders = data || [];
  }
  $('#myOrders').innerHTML = state.myOrders.length
    ? state.myOrders.map((o) => orderCard(o)).join('')
    : '<p class="empty">لسه معملتش طلبات. اطلب أول شاورما 🌯</p>';
}

async function placeOrder() {
  if (!state.cart.length) { toast('السلة فاضية'); return; }
  if (DEMO) {
    toast('ده وضع تجريبي. اربط Supabase في config.js عشان الطلب الحقيقي يوصل للإدارة.', 5200);
    return;
  }
  if (!state.user) {
    closeCart();
    $('#authModal').hidden = false;
    toast('سجل دخول الأول عشان تكمل الطلب');
    return;
  }
  if (!state.profile?.full_name || !state.profile?.phone) {
    closeCart(); switchView('account');
    toast('كمّل اسمك ورقم موبايلك في حسابك الأول');
    return;
  }
  const addressId = state.fulfillment === 'delivery' ? $('#checkoutAddress').value : null;
  if (state.fulfillment === 'delivery' && !addressId) {
    toast('ضيف عنوان توصيل من «حسابي» الأول');
    return;
  }
  const btn = $('#placeOrderBtn');
  btn.disabled = true; btn.textContent = 'بيتبعت الطلب…';
  try {
    const { data, error } = await supabaseClient.rpc('place_order', {
      p_branch_id: state.branchId,
      p_fulfillment_type: state.fulfillment,
      p_address_id: addressId,
      p_notes: $('#orderNotes').value.trim(),
      p_items: state.cart.map((l) => ({
        menu_item_id: l.menu_item_id, variant_id: l.variant_id,
        quantity: l.quantity, addon_ids: l.addon_ids || [], notes: l.notes || ''
      }))
    });
    if (error) throw error;
    state.cart = []; saveCart(); renderCart(); closeCart();
    $('#orderNotes').value = '';
    toast(`تم استلام طلبك ✅ الإجمالي عند الاستلام ${money(data.total)}`, 5200);
    await loadMyOrders();
    switchView('orders');
  } catch (err) {
    toast(err.message || 'حصلت مشكلة في إرسال الطلب، جرّب تاني', 5200);
  } finally {
    btn.disabled = false; btn.textContent = 'تأكيد الطلب';
  }
}

/* ---------- Admin ---------- */
async function loadAdmin() {
  if (!isAdmin()) return;
  const [orders, customers] = await Promise.all([
    supabaseClient.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(300),
    supabaseClient.from('profiles').select('*').order('created_at', { ascending: false })
  ]);
  if (orders.error) throw orders.error;
  if (customers.error) throw customers.error;
  state.adminOrders = orders.data || [];
  state.adminCustomers = customers.data || [];
  renderAdmin();
}

function renderAdmin() {
  const newCount = state.adminOrders.filter((o) => o.status === 'new').length;
  const today = new Date().toDateString();
  const todayOrders = state.adminOrders.filter((o) => new Date(o.created_at).toDateString() === today && o.status !== 'cancelled');
  const revenue = state.adminOrders.filter((o) => o.status !== 'cancelled')
    .reduce((s, o) => s + Number(o.total || 0), 0);
  const badge = $('#adminNewBadge');
  badge.hidden = newCount === 0;
  badge.textContent = newCount;
  $('#adminStats').innerHTML = `
    <div class="stat"><strong>${newCount}</strong>طلبات جديدة</div>
    <div class="stat"><strong>${todayOrders.length}</strong>طلبات النهارده</div>
    <div class="stat"><strong>${state.adminCustomers.length}</strong>عميل مسجل</div>
    <div class="stat"><strong>${money(revenue)}</strong>إجمالي الطلبات</div>`;

  const filter = $('#adminStatusFilter').value;
  const shown = state.adminOrders.filter((o) => !filter || o.status === filter);
  $('#adminOrders').innerHTML = shown.length
    ? shown.map((o) => orderCard(o, true)).join('')
    : '<p class="empty">مفيش طلبات بالحالة دي.</p>';

  $('#adminCustomers').innerHTML = state.adminCustomers.length
    ? state.adminCustomers.map((c) => `<div class="customer-row">
        <span><strong>${esc(c.full_name || 'من غير اسم')}</strong> ${c.role === 'admin' ? '<span class="status-tag">Admin</span>' : ''}
        <span class="muted">${esc(c.email || '')}</span></span>
        <a href="tel:${esc(c.phone)}">${esc(c.phone || '')}</a>
      </div>`).join('')
    : '<p class="empty">لسه مفيش عملاء مسجلين.</p>';

  renderAdminMenu();
  $('#deliveryFeeInput').value = Number(state.store.settings.delivery_fee || 0);
  $('#deliveryZonesInput').value = deliveryZones().map((z) => `${z.name} = ${z.fee}`).join('\n');
  $('#orderingOpenInput').checked = state.store.settings.ordering_open !== false;
}

function renderAdminMenu() {
  const q = ($('#adminMenuSearch')?.value || '').trim();
  const items = state.store.items.filter((i) => !q || i.name.includes(q));
  $('#adminMenu').innerHTML = items.map((item) => {
    const variants = item.variants || [];
    const priceInputs = variants.length
      ? `<span class="variant-inputs">${variants.map((v) => `
          <label class="field"><span>${esc(v.label)}</span>
            <input type="number" min="0" step="0.5" value="${Number(v.price)}"
              data-variant-price="${esc(item.id)}:${esc(v.id)}"></label>`).join('')}</span>`
      : `<label class="field"><span>السعر</span>
          <input type="number" min="0" step="0.5" value="${Number(item.price)}" data-item-price="${esc(item.id)}"></label>`;
    return `<div class="admin-menu-row">
      <span><strong>${esc(item.name)}</strong>
        <span class="muted">${esc(state.store.categories.find((c) => c.id === item.category_id)?.name || '')}</span></span>
      ${priceInputs}
      <span class="row">
        <label class="check"><input type="checkbox" data-item-available="${esc(item.id)}" ${item.is_available ? 'checked' : ''}> متاح</label>
        <button type="button" class="btn btn-primary" data-save-item="${esc(item.id)}">حفظ</button>
      </span>
    </div>`;
  }).join('') || '<p class="empty">مفيش أصناف مطابقة.</p>';

  $('#adminAddons').innerHTML = state.store.addons.map((a) => `
    <div class="admin-menu-row">
      <strong>${esc(a.name)}</strong>
      <label class="field"><span>السعر</span>
        <input type="number" min="0" step="0.5" value="${Number(a.price)}" data-addon-price="${esc(a.id)}"></label>
      <span class="row">
        <label class="check"><input type="checkbox" data-addon-available="${esc(a.id)}" ${a.is_available ? 'checked' : ''}> متاحة</label>
        <button type="button" class="btn btn-primary" data-save-addon="${esc(a.id)}">حفظ</button>
      </span>
    </div>`).join('');
}

/* ---------- Sound + realtime alerts ---------- */
function beep() {
  if (!state.soundEnabled || !state.audioCtx) return;
  const ctx = state.audioCtx;
  [0, 0.28, 0.56].forEach((delay) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + delay + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + 0.26);
  });
}

async function enableSound() {
  try {
    state.audioCtx = state.audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    await state.audioCtx.resume();
    state.soundEnabled = true;
    $('#soundBtn').textContent = '🔔 تنبيه الطلبات مفعّل';
    beep();
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    toast('تنبيه الطلبات اشتغل. سيب لوحة الإدارة مفتوحة.');
  } catch {
    toast('المتصفح منع تشغيل الصوت، جرّب تدوس الزرار تاني');
  }
}

function showNewOrderAlert(order) {
  $('#newOrderAlertText').textContent =
    `${order.customer_name || 'عميل'} — ${money(order.total)} — ${order.fulfillment_type === 'delivery' ? 'دليفري' : 'استلام'}`;
  $('#newOrderAlert').hidden = false;
  beep();
  clearInterval(state.alertTimer);
  state.alertTimer = setInterval(beep, 4000);
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('طلب جديد — شاورما حلب', { body: $('#newOrderAlertText').textContent });
  }
}
function dismissAlert() {
  $('#newOrderAlert').hidden = true;
  clearInterval(state.alertTimer);
}

function subscribeRealtime() {
  if (DEMO || !state.user || state.realtimeChannel) return;
  state.realtimeChannel = supabaseClient
    .channel('orders-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, async (payload) => {
      if (payload.eventType === 'INSERT' && isAdmin() && !state.knownAdminOrderIds.has(payload.new.id)) {
        state.knownAdminOrderIds.add(payload.new.id);
        showNewOrderAlert(payload.new);
        try { await loadAdmin(); } catch { /* التنبيه ظهر، والتحديث اليدوي متاح */ }
      } else {
        if (isAdmin()) { try { await loadAdmin(); } catch { /* ignore */ } }
        try { await loadMyOrders(); } catch { /* ignore */ }
      }
    })
    .subscribe();
}
function unsubscribeRealtime() {
  if (state.realtimeChannel) {
    supabaseClient.removeChannel(state.realtimeChannel);
    state.realtimeChannel = null;
  }
}

/* ---------- Views ---------- */
function switchView(name) {
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (name === 'orders') loadMyOrders().catch((e) => toast(e.message));
  if (name === 'admin') loadAdmin().catch((e) => toast(e.message));
}

/* ---------- Events ---------- */
function bindEvents() {
  $$('.nav-btn').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
  $('#branchSelect').addEventListener('change', (e) => {
    state.branchId = e.target.value;
    localStorage.setItem('shawarma-branch', state.branchId);
    updateBranchInfo(); updateWhatsappOrderLink();
  });
  $('#searchInput').addEventListener('input', renderMenu);
  $('#categoryChips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-chip]');
    if (!chip) return;
    $$('.chip').forEach((c) => c.classList.toggle('active', c === chip));
    const target = chip.dataset.chip ? $(`#cat-${CSS.escape(chip.dataset.chip)}`) : $('#menuContainer');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#menuContainer').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add-item]');
    if (btn) openItemModal(btn.dataset.addItem);
  });

  $('#cartBtn').addEventListener('click', openCart);
  $('#closeCartBtn').addEventListener('click', closeCart);
  $('#cartOverlay').addEventListener('click', closeCart);
  $('#cartItems').addEventListener('click', (e) => {
    const inc = e.target.closest('[data-cart-inc]');
    const dec = e.target.closest('[data-cart-dec]');
    const rem = e.target.closest('[data-cart-remove]');
    if (inc) state.cart[Number(inc.dataset.cartInc)].quantity += 1;
    if (dec) {
      const line = state.cart[Number(dec.dataset.cartDec)];
      line.quantity -= 1;
      if (line.quantity <= 0) state.cart.splice(Number(dec.dataset.cartDec), 1);
    }
    if (rem) state.cart.splice(Number(rem.dataset.cartRemove), 1);
    if (inc || dec || rem) { saveCart(); renderCart(); }
  });
  $$('input[name="fulfillment"]').forEach((r) => r.addEventListener('change', () => {
    state.fulfillment = r.value; renderCart();
  }));
  $('#placeOrderBtn').addEventListener('click', placeOrder);
  $('#checkoutAddress').addEventListener('change', renderCart);

  $('#qtyPlus').addEventListener('click', () => { state.modalQty = Math.min(50, state.modalQty + 1); $('#qtyValue').textContent = state.modalQty; updateAddToCartLabel(); });
  $('#qtyMinus').addEventListener('click', () => { state.modalQty = Math.max(1, state.modalQty - 1); $('#qtyValue').textContent = state.modalQty; updateAddToCartLabel(); });
  $('#itemModal').addEventListener('change', updateAddToCartLabel);
  $('#addToCartBtn').addEventListener('click', addModalToCart);
  $$('[data-close-modal]').forEach((b) => b.addEventListener('click', () => { $(`#${b.dataset.closeModal}`).hidden = true; }));
  $$('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) m.hidden = true; }));

  $('#authBtn').addEventListener('click', () => {
    if (state.user) switchView('account');
    else if (DEMO) toast('وضع تجريبي: اربط Supabase في config.js عشان تسجيل الدخول يشتغل.', 5200);
    else $('#authModal').hidden = false;
  });
  $$('.auth-tab').forEach((tab) => tab.addEventListener('click', () => {
    $$('.auth-tab').forEach((t) => t.classList.toggle('active', t === tab));
    $('#loginForm').classList.toggle('active', tab.dataset.authTab === 'login');
    $('#registerForm').classList.toggle('active', tab.dataset.authTab === 'register');
  }));

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await supabaseClient.auth.signInWithPassword({
      email: $('#loginEmail').value.trim(), password: $('#loginPassword').value
    });
    if (error) { toast(error.message, 5200); return; }
    $('#authModal').hidden = true;
    toast('أهلًا بيك 👋');
  });
  $('#forgotPasswordBtn').addEventListener('click', async () => {
    const email = $('#loginEmail').value.trim();
    if (!email) { toast('اكتب إيميلك الأول وبعدين دوس نسيت كلمة السر', 5200); return; }
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: location.origin + location.pathname
    });
    toast(error ? error.message : 'اتبعت رابط تغيير الباسورد على إيميلك 📩', 6200);
  });
  $('#registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { data, error } = await supabaseClient.auth.signUp({
      email: $('#regEmail').value.trim(),
      password: $('#regPassword').value,
      options: {
        data: { full_name: $('#regName').value.trim(), phone: $('#regPhone').value.trim() },
        emailRedirectTo: window.location.href.split('#')[0]
      }
    });
    if (error) { toast(error.message, 5200); return; }
    $('#authModal').hidden = true;
    toast(data.session ? 'حسابك اتعمل، أهلًا بيك 👋' : 'حسابك اتعمل. فعّله من إيميل التأكيد وبعدين سجل دخول.', 6200);
  });
  $('#logoutBtn').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    switchView('menu');
    toast('سجلت خروج');
  });

  $('#profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await supabaseClient.from('profiles')
      .update({ full_name: $('#profileName').value.trim(), phone: $('#profilePhone').value.trim() })
      .eq('id', state.user.id);
    if (error) { toast(error.message, 5200); return; }
    await loadProfile(); renderAccount();
    toast('بياناتك اتحفظت ✅');
  });

  $('#changePasswordBtn').addEventListener('click', async () => {
    const pw = $('#newPassword').value;
    if (!pw || pw.length < 6) { toast('اكتب باسورد جديد 6 حروف على الأقل', 5200); return; }
    const { error } = await supabaseClient.auth.updateUser({ password: pw });
    if (error) { toast(error.message, 6200); return; }
    $('#newPassword').value = '';
    toast('تمام، الباسورد اتغيّر ✅', 5200);
  });

  $('#addressForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      user_id: state.user.id,
      label: $('#addrLabel').value.trim() || 'البيت',
      city: $('#addrCity').value.trim(), area: $('#addrArea').value.trim(),
      street: $('#addrStreet').value.trim(), building: $('#addrBuilding').value.trim(),
      floor: $('#addrFloor').value.trim(), apartment: $('#addrApartment').value.trim(),
      landmark: $('#addrLandmark').value.trim(), phone: $('#addrPhone').value.trim(),
      is_default: $('#addrDefault').checked
    };
    if (payload.is_default) {
      await supabaseClient.from('addresses').update({ is_default: false }).eq('user_id', state.user.id);
    }
    const id = $('#addressId').value;
    const result = id
      ? await supabaseClient.from('addresses').update(payload).eq('id', id)
      : await supabaseClient.from('addresses').insert(payload);
    if (result.error) { toast(result.error.message, 5200); return; }
    e.target.reset(); $('#addressId').value = ''; $('#addrLabel').value = 'البيت';
    $('#addressFormTitle').textContent = 'إضافة عنوان';
    await loadAddresses(); renderAccount(); renderCart();
    toast('العنوان اتحفظ ✅');
  });
  $('#addressResetBtn').addEventListener('click', () => {
    $('#addressForm').reset(); $('#addressId').value = ''; $('#addrLabel').value = 'البيت';
    $('#addressFormTitle').textContent = 'إضافة عنوان';
  });
  $('#addressesList').addEventListener('click', async (e) => {
    const edit = e.target.closest('[data-edit-address]');
    const del = e.target.closest('[data-delete-address]');
    if (edit) {
      const a = state.addresses.find((x) => x.id === edit.dataset.editAddress);
      if (!a) return;
      $('#addressId').value = a.id; $('#addrLabel').value = a.label || '';
      $('#addrCity').value = a.city || ''; $('#addrArea').value = a.area || '';
      $('#addrStreet').value = a.street || ''; $('#addrBuilding').value = a.building || '';
      $('#addrFloor').value = a.floor || ''; $('#addrApartment').value = a.apartment || '';
      $('#addrLandmark').value = a.landmark || ''; $('#addrPhone').value = a.phone || '';
      $('#addrDefault').checked = Boolean(a.is_default);
      $('#addressFormTitle').textContent = 'تعديل العنوان';
      $('#addressForm').scrollIntoView({ behavior: 'smooth' });
    }
    if (del) {
      const { error } = await supabaseClient.from('addresses').delete().eq('id', del.dataset.deleteAddress);
      if (error) { toast(error.message, 5200); return; }
      await loadAddresses(); renderAccount(); renderCart();
      toast('العنوان اتحذف');
    }
  });

  $('#refreshOrdersBtn').addEventListener('click', () => loadMyOrders().catch((e) => toast(e.message)));
  $('#myOrders').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-cancel-order]');
    if (!btn) return;
    const { data, error } = await supabaseClient.rpc('cancel_order', { p_order_id: btn.dataset.cancelOrder });
    if (error) { toast(error.message, 5200); return; }
    toast(data ? 'الطلب اتلغى' : 'الطلب ده ما ينفعش يتلغي دلوقتي');
    await loadMyOrders();
  });

  $$('.admin-tab').forEach((tab) => tab.addEventListener('click', () => {
    $$('.admin-tab').forEach((t) => t.classList.toggle('active', t === tab));
    $$('.admin-panel').forEach((p) => p.classList.toggle('active', p.id === `admin-tab-${tab.dataset.adminTab}`));
  }));
  $('#soundBtn').addEventListener('click', enableSound);
  $('#dismissAlertBtn').addEventListener('click', () => { dismissAlert(); switchView('admin'); });
  $('#refreshAdminBtn').addEventListener('click', () => loadAdmin().catch((e) => toast(e.message)));
  $('#adminStatusFilter').addEventListener('change', renderAdmin);
  $('#adminMenuSearch').addEventListener('input', renderAdminMenu);
  $('#adminOrders').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-print-order]');
    if (!btn) return;
    const order = state.adminOrders.find((o) => o.id === btn.dataset.printOrder);
    if (order) printOrder(order);
  });
  $('#adminOrders').addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-order-status]');
    if (!sel) return;
    const { error } = await supabaseClient.from('orders')
      .update({ status: sel.value }).eq('id', sel.dataset.orderStatus);
    if (error) { toast(error.message, 5200); return; }
    toast('حالة الطلب اتحدثت ✅');
    await loadAdmin();
  });
  $('#adminMenu').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-save-item]');
    if (!btn) return;
    const item = itemById(btn.dataset.saveItem);
    const variants = (item.variants || []).map((v) => {
      const input = $(`[data-variant-price="${CSS.escape(item.id)}:${CSS.escape(v.id)}"]`);
      return { ...v, price: Number(input?.value ?? v.price) };
    });
    const price = variants.length
      ? Math.min(...variants.map((v) => v.price))
      : Number($(`[data-item-price="${CSS.escape(item.id)}"]`)?.value ?? item.price);
    const isAvailable = $(`[data-item-available="${CSS.escape(item.id)}"]`)?.checked ?? item.is_available;
    const { error } = await supabaseClient.from('menu_items')
      .update({ price, variants, is_available: isAvailable }).eq('id', item.id);
    if (error) { toast(error.message, 5200); return; }
    await loadStore(); renderMenu(); renderCart(); renderAdminMenu();
    toast(`اتحفظ ${item.name} ✅`);
  });
  $('#adminAddons').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-save-addon]');
    if (!btn) return;
    const id = btn.dataset.saveAddon;
    const { error } = await supabaseClient.from('addons').update({
      price: Number($(`[data-addon-price="${CSS.escape(id)}"]`)?.value || 0),
      is_available: $(`[data-addon-available="${CSS.escape(id)}"]`)?.checked ?? true
    }).eq('id', id);
    if (error) { toast(error.message, 5200); return; }
    await loadStore(); renderCart(); renderAdminMenu();
    toast('الإضافة اتحفظت ✅');
  });
  $('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rows = [
      { key: 'delivery_fee', value: Number($('#deliveryFeeInput').value || 0) },
      { key: 'delivery_zones', value: $('#deliveryZonesInput').value.split('\n').map((line) => {
          const [name, fee] = line.split('=').map((x) => (x || '').trim());
          return name && Number.isFinite(Number(fee)) ? { name, fee: Number(fee) } : null;
        }).filter(Boolean) },
      { key: 'ordering_open', value: $('#orderingOpenInput').checked }
    ];
    const { error } = await supabaseClient.from('settings').upsert(rows, { onConflict: 'key' });
    if (error) { toast(error.message, 5200); return; }
    await loadStore(); renderCart();
    toast('الإعدادات اتحفظت ✅');
  });
}

/* ---------- Init ---------- */
let refreshInFlight = null;
function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = refreshSessionOnce().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}
async function refreshSessionOnce() {
  if (DEMO) { renderAccount(); return; }
  const { data } = await supabaseClient.auth.getSession();
  state.user = data.session?.user || null;
  if (state.user) {
    await loadProfile();
    await loadAddresses();
    await loadStore(); // admin بيشوف الأصناف غير المتاحة كمان
    renderBranches();
  renderDeliveryZones(); renderChips(); renderMenu(); renderCart();
    await loadMyOrders();
    if (isAdmin()) {
      await loadAdmin();
      state.knownAdminOrderIds = new Set(state.adminOrders.map((o) => o.id));
    }
    subscribeRealtime();
  } else {
    state.profile = null; state.addresses = []; state.myOrders = [];
    unsubscribeRealtime();
  }
  renderAccount();
}

let initialized = false;
let recoveryHandled = false;
async function handlePasswordRecovery() {
  if (recoveryHandled || DEMO) return;
  recoveryHandled = true;
  const pw = window.prompt('اكتب الباسورد الجديد لحسابك (6 حروف على الأقل):');
  if (!pw) { toast('ما اتغيرش الباسورد. افتح رابط الإيميل تاني لو عايز تغيّره.', 6000); return; }
  if (pw.length < 6) { toast('الباسورد قصير، لازم 6 حروف على الأقل. افتح رابط الإيميل تاني.', 6000); return; }
  const { error } = await supabaseClient.auth.updateUser({ password: pw });
  toast(error ? error.message : 'تمام، الباسورد اتغيّر. ادخل بيه من دلوقتي.', 6000);
}

async function init() {
  if (initialized) return;
  initialized = true;
  $('#demoBanner').hidden = !DEMO;
  try {
    await loadStore();
  } catch (err) {
    console.error(err);
    state.store = demoStore();
    toast('مش قادر أوصل لـ Supabase، بعرض المنيو التجريبي. راجع config.js وتشغيل schema.sql.', 7000);
  }
  // سلة قديمة فيها أصناف مش موجودة؟ ننضفها.
  state.cart = state.cart.filter((l) => itemById(l.menu_item_id));
  renderBranches(); renderChips(); renderMenu(); renderCart(); renderAccount();
  bindEvents();
  const setHeaderHeight = () => document.documentElement.style
    .setProperty('--header-h', `${$('.site-header').offsetHeight}px`);
  setHeaderHeight();
  window.addEventListener('resize', setHeaderHeight);
  if (!DEMO) {
    supabaseClient.auth.onAuthStateChange(async (_event, session) => {
      if (_event === 'PASSWORD_RECOVERY') { await handlePasswordRecovery(); }
      const newUserId = session?.user?.id || null;
      if (newUserId !== state.user?.id) {
        try { await refreshSession(); } catch (err) { console.error(err); }
      }
    });
    try { await refreshSession(); } catch (err) { console.error(err); toast(err.message || 'حصلت مشكلة في تحميل حسابك', 5200); }
    if (location.hash.includes('type=recovery')) await handlePasswordRecovery();
  }
}

document.addEventListener('DOMContentLoaded', init);
