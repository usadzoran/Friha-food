import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowRight, LayoutDashboard, LogOut, MessageCircle, Plus, RotateCcw, Save,
  Store, Trash2, Utensils, X
} from 'lucide-react';
import type { Dish, Restaurant, RestaurantCategory } from '../types';
import { loadRestaurantCatalog, removeDish as removeDishRecord, removeRestaurant as removeRestaurantRecord, saveDish as saveDishRecord, saveRestaurant } from '../utils/restaurant-catalog';
import { supabase } from '../lib/supabase';
import './AdminDashboard.css';

type View = 'overview' | 'restaurants' | 'menu';
type RestaurantFields = Pick<Restaurant, 'name' | 'cuisine' | 'description' | 'location' | 'deliveryMinutes' | 'image' | 'whatsappNumber'>;
type DishFields = Pick<Dish, 'name' | 'description' | 'image'> & { price: string; badge: string };

const categories: RestaurantCategory[] = ['تقليدي', 'مشاوي', 'وجبات سريعة', 'حلويات'];
const emptyRestaurant: RestaurantFields = {
  name: '', cuisine: 'تقليدي', description: '', location: 'الجزائر العاصمة',
  deliveryMinutes: '30–45 دقيقة', image: '/images/dish-home.jpeg', whatsappNumber: ''
};
const emptyDish: DishFields = { name: '', description: '', price: '', image: '/images/dish-home.jpeg', badge: '' };
const money = (value: number) => `${new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 }).format(value)} دج`;

interface AdminDashboardProps { onExit: () => void; }

export default function AdminDashboard({ onExit }: AdminDashboardProps) {
  const [catalog, setCatalog] = useState<Restaurant[]>([]);
  const [view, setView] = useState<View>('overview');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [restaurantForm, setRestaurantForm] = useState<RestaurantFields | null>(null);
  const [restaurantEditingId, setRestaurantEditingId] = useState<string | null>(null);
  const [dishForm, setDishForm] = useState<DishFields | null>(null);
  const [dishEditingId, setDishEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [adminVerified, setAdminVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedRestaurant = catalog.find((restaurant) => restaurant.id === selectedId) ?? null;
  const dishCount = useMemo(() => catalog.reduce((total, restaurant) => total + restaurant.dishes.length, 0), [catalog]);
  const configuredPhones = catalog.filter((restaurant) => restaurant.whatsappNumber.trim()).length;

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) { setSession(data.session); setSessionLoading(false); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAdminVerified(false);
      setCatalog([]);
      setError('');
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session) { setAdminVerified(false); setCatalog([]); return; }
    let active = true;
    setLoading(true);
    (async () => {
      const { data, error: roleError } = await supabase.rpc('is_friha_admin');
      if (!active) return;
      if (roleError) {
        setError('تعذر التحقق من صلاحية المدير. راجع إعداد قاعدة البيانات أو أعد تحميل الصفحة.');
        setLoading(false);
        return;
      }
      if (!data) {
        setAdminVerified(false);
        setError('تم تسجيل الدخول، لكن هذا الحساب غير مضاف كمدير لموقع فريحة. أضف معرّف المستخدم إلى جدول friha_admins في Supabase.');
        setLoading(false);
        return;
      }
      setAdminVerified(true);
      try {
        setCatalog(await loadRestaurantCatalog());
        setError('');
      } catch {
        setError('تعذر تحميل المطاعم من قاعدة البيانات. تحقق من الاتصال ثم أعد التحميل.');
      } finally { setLoading(false); }
    })();
    return () => { active = false; };
  }, [session]);

  async function refreshCatalog() {
    setLoading(true);
    try { setCatalog(await loadRestaurantCatalog()); setError(''); setNotice('تم تحديث البيانات من Supabase.'); }
    catch { setError('تعذر تحميل البيانات. تحقق من الاتصال والصلاحيات.'); }
    finally { setLoading(false); }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const { error: loginError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (loginError) setError('تعذر تسجيل الدخول. تأكد من صحة كلمة المرور؛ إذا لم تعمل، أعد تعيينها من لوحة Supabase Auth.');
  }

  async function logout() {
    await supabase.auth.signOut();
    setSession(null); setCatalog([]); setAdminVerified(false);
  }

  function openRestaurantEditor(restaurant?: Restaurant) {
    setRestaurantEditingId(restaurant?.id ?? null);
    setRestaurantForm(restaurant ? {
      name: restaurant.name, cuisine: restaurant.cuisine, description: restaurant.description,
      location: restaurant.location, deliveryMinutes: restaurant.deliveryMinutes,
      image: restaurant.image, whatsappNumber: restaurant.whatsappNumber
    } : { ...emptyRestaurant });
    setError(''); setNotice('');
  }

  async function saveRestaurantForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!restaurantForm) return;
    const existing = catalog.find((restaurant) => restaurant.id === restaurantEditingId);
    const restaurant: Restaurant = {
      ...restaurantForm, id: existing?.id ?? `restaurant-${Date.now().toString(36)}`,
      demo: false, dishes: existing?.dishes ?? []
    };
    setBusy(true); setError('');
    try {
      await saveRestaurant(restaurant);
      setCatalog((current) => existing ? current.map((item) => item.id === existing.id ? restaurant : item) : [...current, restaurant]);
      setRestaurantForm(null); setNotice('تم حفظ المطعم في قاعدة البيانات المشتركة.');
    } catch { setError('فشل حفظ المطعم. تأكد من صلاحية المدير واتصال الإنترنت.'); }
    finally { setBusy(false); }
  }

  async function deleteRestaurant(restaurant: Restaurant) {
    if (!window.confirm(`حذف «${restaurant.name}» وكل وجباته من قاعدة البيانات؟`)) return;
    setError('');
    try {
      await removeRestaurantRecord(restaurant.id);
      setCatalog((current) => current.filter((item) => item.id !== restaurant.id));
      if (selectedId === restaurant.id) { setSelectedId(null); setView('restaurants'); }
      setNotice('تم حذف المطعم ووجباته من قاعدة البيانات.');
    } catch { setError('تعذر حذف المطعم. تحقق من صلاحية المدير.'); }
  }

  function openMenu(restaurant: Restaurant) { setSelectedId(restaurant.id); setDishForm(null); setView('menu'); }

  function openDishEditor(dish?: Dish) {
    setDishEditingId(dish?.id ?? null);
    setDishForm(dish ? { name: dish.name, description: dish.description, price: String(dish.price), image: dish.image, badge: dish.badge ?? '' } : { ...emptyDish });
    setError(''); setNotice('');
  }

  async function saveDishForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!dishForm || !selectedRestaurant) return;
    const price = Number(dishForm.price);
    if (!Number.isFinite(price) || price <= 0) { setError('أدخل سعرًا صحيحًا أكبر من صفر.'); return; }
    const existing = selectedRestaurant.dishes.find((dish) => dish.id === dishEditingId);
    const dish: Dish = {
      id: existing?.id ?? `dish-${Date.now().toString(36)}`,
      name: dishForm.name.trim(), description: dishForm.description.trim(), price,
      image: dishForm.image.trim(), ...(dishForm.badge.trim() ? { badge: dishForm.badge.trim() } : {})
    };
    setBusy(true); setError('');
    try {
      await saveDishRecord(selectedRestaurant.id, dish);
      const updated = { ...selectedRestaurant, demo: false, dishes: existing ? selectedRestaurant.dishes.map((item) => item.id === existing.id ? dish : item) : [...selectedRestaurant.dishes, dish] };
      setCatalog((current) => current.map((item) => item.id === updated.id ? updated : item));
      setDishForm(null); setNotice('تم حفظ الوجبة في قاعدة البيانات المشتركة.');
    } catch { setError('فشل حفظ الوجبة. تأكد من صلاحية المدير واتصال الإنترنت.'); }
    finally { setBusy(false); }
  }

  async function deleteDish(dish: Dish) {
    if (!selectedRestaurant || !window.confirm(`حذف الوجبة «${dish.name}» من قاعدة البيانات؟`)) return;
    try {
      await removeDishRecord(dish.id);
      setCatalog((current) => current.map((restaurant) => restaurant.id === selectedRestaurant.id ? { ...restaurant, dishes: restaurant.dishes.filter((item) => item.id !== dish.id) } : restaurant));
      setNotice('تم حذف الوجبة من قاعدة البيانات.'); setError('');
    } catch { setError('تعذر حذف الوجبة. تحقق من صلاحية المدير.'); }
  }

  if (sessionLoading) return <div className="admin-auth-shell" dir="rtl"><div className="admin-auth-card">جارٍ الاتصال بـ Supabase…</div></div>;
  if (!session) return <div className="admin-auth-shell" dir="rtl"><form className="admin-auth-card" onSubmit={login}>
    <span className="admin-auth-mark"><Store size={22} /></span><span className="admin-eyebrow">فريحة · إدارة آمنة</span><h1>تسجيل دخول المدير</h1>
    <p>سجّل الدخول بحساب أُنشئ في Supabase ومُعيّن كمدير لموقع فريحة.</p>
    {error && <div className="admin-error" role="alert">{error}</div>}
    <label>البريد الإلكتروني<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <label>كلمة المرور<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
    <button className="admin-primary-button" type="submit" disabled={busy}>{busy ? 'جارٍ تسجيل الدخول…' : 'دخول لوحة الإدارة'}</button>
    <button type="button" className="admin-auth-back" onClick={onExit}>العودة إلى المتجر</button>
  </form></div>;
  if (!adminVerified) return <div className="admin-auth-shell" dir="rtl"><div className="admin-auth-card">
    <span className="admin-auth-mark"><Store size={22} /></span><h1>الصلاحية غير مكتملة</h1>
    <p>{error || 'جارٍ التحقق من صلاحيات الحساب…'}</p>
    <div className="admin-notice">الحساب الحالي: {session.user.email}</div>
    <button className="admin-secondary-button" onClick={() => void logout()}><LogOut size={16} /> تسجيل الخروج</button>
    <button className="admin-auth-back" onClick={onExit}>العودة إلى المتجر</button>
  </div></div>;

  return (
    <div className="admin-shell" dir="rtl">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="/" onClick={(event) => { event.preventDefault(); onExit(); }}><span className="admin-brand-icon"><Store size={21} /></span><span>فريحة<small>لوحة الإدارة</small></span></a>
        <div className="admin-nav-label">القائمة الرئيسية</div>
        <button className={`admin-nav-item ${view === 'overview' ? 'active' : ''}`} onClick={() => { setView('overview'); setRestaurantForm(null); setDishForm(null); }}><LayoutDashboard size={18} /> نظرة عامة</button>
        <button className={`admin-nav-item ${view === 'restaurants' ? 'active' : ''}`} onClick={() => { setView('restaurants'); setRestaurantForm(null); setDishForm(null); }}><Store size={18} /> المطاعم <span>{catalog.length}</span></button>
        {selectedRestaurant && <button className={`admin-nav-item ${view === 'menu' ? 'active' : ''}`} onClick={() => setView('menu')}><Utensils size={18} /> قائمة {selectedRestaurant.name}</button>}
        <div className="admin-sidebar-bottom"><div className="admin-sidebar-note"><strong>متصل بقاعدة Supabase</strong><span>{session.user.email}</span></div><button className="admin-nav-item" onClick={() => void logout()}><LogOut size={17} /> تسجيل الخروج</button><button className="admin-nav-item admin-exit" onClick={onExit}><ArrowRight size={17} /> العودة إلى المتجر</button></div>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar"><div><span className="admin-eyebrow">إدارة المحتوى · Supabase</span><h1>{view === 'menu' && selectedRestaurant ? `قائمة ${selectedRestaurant.name}` : view === 'restaurants' ? 'إدارة المطاعم' : 'نظرة عامة'}</h1></div><div className="admin-top-actions"><button className="admin-secondary-button" onClick={() => void refreshCatalog()} disabled={loading}><RotateCcw size={15} /> تحديث البيانات</button><button className="admin-store-link" onClick={onExit}><ArrowRight size={16} /> عرض المتجر</button></div></header>
        <div className="admin-content">
          <div className="admin-connected-banner"><span className="admin-demo-dot" /><div><strong>متصل بقاعدة البيانات المشتركة</strong><p>التغييرات المحفوظة هنا تظهر لجميع زوار الموقع. أرقام WhatsApp تُستخدم فقط لفتح رسالة جاهزة للزبون.</p></div></div>
          {notice && <div className="admin-notice" role="status">{notice}</div>}{error && <div className="admin-error" role="alert">{error}</div>}
          {loading && <div className="admin-notice" role="status">جارٍ تحميل البيانات…</div>}
          {view === 'overview' && <>
            <section className="admin-stats"><article><span className="admin-stat-icon green"><Store size={19} /></span><div><small>المطاعم</small><strong>{catalog.length}</strong></div></article><article><span className="admin-stat-icon orange"><Utensils size={19} /></span><div><small>الوجبات</small><strong>{dishCount}</strong></div></article><article><span className="admin-stat-icon gold"><MessageCircle size={19} /></span><div><small>أرقام WhatsApp المضافة</small><strong>{configuredPhones} / {catalog.length}</strong></div></article></section>
            <section className="admin-panel"><div className="admin-panel-heading"><div><h2>المطاعم الحالية</h2><p>عدّل بيانات المطاعم أو افتح قوائم الوجبات.</p></div><button className="admin-primary-button" onClick={() => { setView('restaurants'); openRestaurantEditor(); }}><Plus size={17} /> إضافة مطعم</button></div><RestaurantList catalog={catalog} onEdit={openRestaurantEditor} onMenu={openMenu} onDelete={deleteRestaurant} /></section>
          </>}
          {view === 'restaurants' && <section className="admin-panel"><div className="admin-panel-heading"><div><h2>كل المطاعم</h2><p>إضافة المطاعم وتحديث بياناتها وصور الغلاف ورقم WhatsApp.</p></div><button className="admin-primary-button" onClick={() => openRestaurantEditor()}><Plus size={17} /> إضافة مطعم</button></div>{restaurantForm && <RestaurantEditor form={restaurantForm} editing={Boolean(restaurantEditingId)} onChange={setRestaurantForm} onSave={saveRestaurantForm} onCancel={() => setRestaurantForm(null)} />}<RestaurantList catalog={catalog} onEdit={openRestaurantEditor} onMenu={openMenu} onDelete={deleteRestaurant} /></section>}
          {view === 'menu' && selectedRestaurant && <section className="admin-panel"><div className="admin-panel-heading"><div><button className="admin-back-link" onClick={() => setView('restaurants')}><ArrowRight size={15} /> كل المطاعم</button><h2>{selectedRestaurant.name} — الوجبات</h2><p>إدارة أسماء الوجبات ووصفها وصورها وأسعارها.</p></div><button className="admin-primary-button" onClick={() => openDishEditor()}><Plus size={17} /> إضافة وجبة</button></div>{dishForm && <DishEditor form={dishForm} editing={Boolean(dishEditingId)} onChange={setDishForm} onSave={saveDishForm} onCancel={() => setDishForm(null)} />}{selectedRestaurant.dishes.length ? <div className="admin-dish-list">{selectedRestaurant.dishes.map((dish) => <article className="admin-dish-row" key={dish.id}><img src={dish.image} alt="" onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }} /><div className="admin-dish-info"><strong>{dish.name}</strong><span>{dish.description || 'لا يوجد وصف'}{dish.badge ? ` · ${dish.badge}` : ''}</span></div><b className="admin-dish-price">{money(dish.price)}</b><div className="admin-row-actions"><button aria-label={`تعديل ${dish.name}`} onClick={() => openDishEditor(dish)}><Save size={15} /> تعديل</button><button className="danger" aria-label={`حذف ${dish.name}`} onClick={() => void deleteDish(dish)}><Trash2 size={15} /> حذف</button></div></article>)}</div> : <div className="admin-empty"><Utensils size={28} /><strong>لا توجد وجبات بعد</strong><span>أضف أول وجبة إلى قائمة هذا المطعم.</span></div>}</section>}
          <div className="admin-content-footer"><span>إدارة فريحة · Supabase</span><button onClick={() => void refreshCatalog()}><RotateCcw size={14} /> تحديث البيانات</button></div>
        </div>
      </main>
    </div>
  );
}

interface RestaurantListProps {
  catalog: Restaurant[];
  onEdit: (restaurant: Restaurant) => void;
  onMenu: (restaurant: Restaurant) => void;
  onDelete: (restaurant: Restaurant) => void;
}

function RestaurantList({ catalog, onEdit, onMenu, onDelete }: RestaurantListProps) {
  return catalog.length ? <div className="admin-restaurant-list">{catalog.map((restaurant) => <article className="admin-restaurant-row" key={restaurant.id}>
    <img className="admin-restaurant-image" src={restaurant.image} alt="" onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }} />
    <div className="admin-restaurant-info"><strong>{restaurant.name}</strong><span>{restaurant.cuisine} · {restaurant.location}</span><small>{restaurant.dishes.length} وجبات · {restaurant.whatsappNumber || 'لم يضف رقم WhatsApp'}</small></div>
    <div className="admin-row-actions"><button className="manage-menu" onClick={() => onMenu(restaurant)}><Utensils size={15} /> الوجبات</button><button aria-label={`تعديل ${restaurant.name}`} onClick={() => onEdit(restaurant)}><Save size={15} /> تعديل</button><button className="danger" aria-label={`حذف ${restaurant.name}`} onClick={() => onDelete(restaurant)}><Trash2 size={15} /> حذف</button></div>
  </article>)}</div> : <div className="admin-empty"><Store size={28} /><strong>لا توجد مطاعم بعد</strong><span>أضف مطعمًا جديدًا للبدء.</span></div>;
}

interface RestaurantEditorProps {
  form: RestaurantFields;
  editing: boolean;
  onChange: (form: RestaurantFields) => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}

function RestaurantEditor({ form, editing, onChange, onSave, onCancel }: RestaurantEditorProps) {
  const field = <K extends keyof RestaurantFields>(key: K, value: RestaurantFields[K]) => onChange({ ...form, [key]: value });
  return <form className="admin-editor" onSubmit={onSave}>
    <div className="admin-editor-heading"><div><span>{editing ? 'تحديث البيانات' : 'مطعم جديد'}</span><strong>{editing ? 'تعديل المطعم' : 'إضافة مطعم'}</strong></div><button type="button" className="admin-close" onClick={onCancel} aria-label="إغلاق"><X size={18} /></button></div>
    <div className="admin-form-grid">
      <label><span>اسم المطعم *</span><input required maxLength={100} value={form.name} onChange={(event) => field('name', event.target.value)} placeholder="مثال: مذاق الدار" /></label>
      <label><span>التصنيف *</span><select value={form.cuisine} onChange={(event) => field('cuisine', event.target.value as RestaurantCategory)}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
      <label><span>المنطقة</span><input maxLength={100} value={form.location} onChange={(event) => field('location', event.target.value)} /></label>
      <label><span>مدة التوصيل</span><input maxLength={40} value={form.deliveryMinutes} onChange={(event) => field('deliveryMinutes', event.target.value)} placeholder="30–45 دقيقة" /></label>
      <label className="wide"><span>وصف المطعم</span><input maxLength={240} value={form.description} onChange={(event) => field('description', event.target.value)} /></label>
      <label><span>رقم WhatsApp الدولي</span><div className="admin-input-with-icon"><MessageCircle size={16} /><input dir="ltr" inputMode="tel" maxLength={24} value={form.whatsappNumber} onChange={(event) => field('whatsappNumber', event.target.value)} placeholder="213555123456" /></div><small>رقم فقط مع رمز البلد. لن ترسل اللوحة رسائل.</small></label>
      <label><span>رابط صورة المطعم</span><input value={form.image} onChange={(event) => field('image', event.target.value)} placeholder="/images/restaurant.jpg أو رابط صورة" /></label>
    </div>
    <div className="admin-editor-actions"><button type="button" className="admin-secondary-button" onClick={onCancel}>إلغاء</button><button className="admin-primary-button" type="submit"><Save size={16} /> حفظ المطعم</button></div>
  </form>;
}

interface DishEditorProps {
  form: DishFields;
  editing: boolean;
  onChange: (form: DishFields) => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}

function DishEditor({ form, editing, onChange, onSave, onCancel }: DishEditorProps) {
  const field = <K extends keyof DishFields>(key: K, value: DishFields[K]) => onChange({ ...form, [key]: value });
  return <form className="admin-editor" onSubmit={onSave}>
    <div className="admin-editor-heading"><div><span>{editing ? 'تحديث البيانات' : 'وجبة جديدة'}</span><strong>{editing ? 'تعديل الوجبة' : 'إضافة وجبة'}</strong></div><button type="button" className="admin-close" onClick={onCancel} aria-label="إغلاق"><X size={18} /></button></div>
    <div className="admin-form-grid">
      <label><span>اسم الوجبة *</span><input required maxLength={100} value={form.name} onChange={(event) => field('name', event.target.value)} placeholder="مثال: كسكس بالخضار" /></label>
      <label><span>السعر بالدينار *</span><input required type="number" min="1" step="1" value={form.price} onChange={(event) => field('price', event.target.value)} placeholder="950" /></label>
      <label className="wide"><span>وصف الوجبة</span><input maxLength={240} value={form.description} onChange={(event) => field('description', event.target.value)} /></label>
      <label><span>رابط الصورة</span><input value={form.image} onChange={(event) => field('image', event.target.value)} placeholder="/images/dish.jpg أو رابط صورة" /></label>
      <label><span>شارة (اختياري)</span><input maxLength={40} value={form.badge} onChange={(event) => field('badge', event.target.value)} placeholder="الأكثر طلبًا" /></label>
    </div>
    <div className="admin-editor-actions"><button type="button" className="admin-secondary-button" onClick={onCancel}>إلغاء</button><button className="admin-primary-button" type="submit"><Save size={16} /> حفظ الوجبة</button></div>
  </form>;
}
