import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft, ArrowRight, Check, ChevronDown, Clock3, MapPin, Minus, Plus,
  Search, ShoppingBag, ShieldCheck, Soup, UtensilsCrossed, X
} from 'lucide-react';
import AdminDashboard from './components/AdminDashboard';
import { loadRestaurantCatalog, subscribeToRestaurantCatalog } from './utils/restaurant-catalog';
import type { CartLine, CustomerDetails, Dish, Restaurant } from './types';

const categories = ['الكل', 'تقليدي', 'مشاوي', 'وجبات سريعة', 'حلويات'] as const;
const emptyCustomer: CustomerDetails = { name: '', phone: '', address: '', note: '', consent: false };
const formatDzd = (amount: number) => `${new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 }).format(amount)} دج`;
const restaurantIdFromPath = () => window.location.pathname.match(/^\/restaurant\/([^/]+)\/?$/)?.[1] ?? null;
const isAdminPath = () => window.location.pathname.replace(/\/+$/, '') === '/admin';
const normalizeWhatsAppNumber = (raw: string) => {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `213${digits.slice(1)}`;
  return digits;
};

export default function App() {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<(typeof categories)[number]>('الكل');
  const [catalog, setCatalog] = useState<Restaurant[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [isAdminRoute, setIsAdminRoute] = useState(() => isAdminPath());
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(() => restaurantIdFromPath());
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [success, setSuccess] = useState<{ reference: string; restaurantName: string; waUrl: string } | null>(null);
  const [customer, setCustomer] = useState<CustomerDetails>(emptyCustomer);
  const [error, setError] = useState('');

  const selectedRestaurant = catalog.find((item) => item.id === selectedRestaurantId) ?? null;
  const cartRestaurant = catalog.find((item) => item.id === cart[0]?.restaurantId) ?? null;
  const filteredRestaurants = useMemo(() => catalog.filter((restaurant) => {
    const matchesCategory = activeCategory === 'الكل' || restaurant.cuisine === activeCategory;
    const query = search.trim().toLocaleLowerCase('ar');
    const matchesSearch = !query || `${restaurant.name} ${restaurant.cuisine} ${restaurant.location} ${restaurant.dishes.map((dish) => dish.name).join(' ')}`.toLocaleLowerCase('ar').includes(query);
    return matchesCategory && matchesSearch;
  }), [activeCategory, catalog, search]);

  const cartItems = useMemo(() => cart.flatMap((line) => {
    const dish = cartRestaurant?.dishes.find((item) => item.id === line.dishId);
    return dish ? [{ ...line, dish }] : [];
  }), [cart, cartRestaurant]);
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = cartItems.reduce((sum, line) => sum + line.dish.price * line.quantity, 0);

  useEffect(() => {
    let active = true;
    const refreshCatalog = async () => {
      try {
        const nextCatalog = await loadRestaurantCatalog();
        if (active) { setCatalog(nextCatalog); setCatalogError(''); }
      } catch {
        if (active) setCatalogError('تعذر تحميل المطاعم الآن. تحقق من اتصال الإنترنت وحاول تحديث الصفحة.');
      } finally { if (active) setCatalogLoading(false); }
    };
    const unsubscribe = subscribeToRestaurantCatalog(() => { void refreshCatalog(); });
    void refreshCatalog();
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminRoute(isAdminPath());
      setSelectedRestaurantId(isAdminPath() ? null : restaurantIdFromPath());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  useEffect(() => {
    document.title = isAdminRoute ? 'لوحة الإدارة | فريحة' : selectedRestaurant ? `${selectedRestaurant.name} | فريحة` : 'فريحة | مطاعم وطلبات';
  }, [isAdminRoute, selectedRestaurant]);

  function goHome(anchorId?: string, replaceCurrent = false) {
    const destination = anchorId ? `/#${anchorId}` : '/';
    if (replaceCurrent) window.history.replaceState({}, '', destination);
    else window.history.pushState({}, '', destination);
    setIsAdminRoute(false);
    setSelectedRestaurantId(null);
    window.setTimeout(() => {
      if (anchorId) document.getElementById(anchorId)?.scrollIntoView({ behavior: 'smooth' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 60);
  }

  function chooseRestaurant(restaurant: Restaurant) {
    if (cart.length && cart[0].restaurantId !== restaurant.id) {
      const continueSwitch = window.confirm('السلة تحتوي وجبات من مطعم آخر. هل تريد إفراغها والانتقال لهذا المطعم؟');
      if (!continueSwitch) return;
      setCart([]);
    }
    window.history.pushState({ restaurantId: restaurant.id }, '', `/restaurant/${restaurant.id}`);
    setIsAdminRoute(false);
    setSelectedRestaurantId(restaurant.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function changeQuantity(restaurant: Restaurant, dish: Dish, delta: number) {
    setCart((current) => {
      const existing = current.find((line) => line.dishId === dish.id && line.restaurantId === restaurant.id);
      if (!existing && delta > 0) return [...current, { restaurantId: restaurant.id, dishId: dish.id, quantity: 1 }];
      return current
        .map((line) => line.dishId === dish.id ? { ...line, quantity: line.quantity + delta } : line)
        .filter((line) => line.quantity > 0);
    });
  }

  function quantityFor(dishId: string) {
    return cart.find((line) => line.dishId === dishId)?.quantity ?? 0;
  }

  function openCheckout() {
    setError('');
    setCartOpen(false);
    setCheckoutOpen(true);
  }

  function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!cartRestaurant || !customer.consent || !cartItems.length) return;
    const phone = normalizeWhatsAppNumber(cartRestaurant.whatsappNumber);
    if (phone.length < 9 || phone.length > 15) {
      setError('لم يضف المطعم رقم WhatsApp دوليًا صحيحًا بعد. اختر مطعمًا آخر أو حاول لاحقًا.');
      return;
    }
    const reference = `FR-${Date.now().toString().slice(-7)}`;
    const itemsText = cartItems.map(({ dish, quantity }) => `• ${dish.name} × ${quantity} — ${formatDzd(dish.price * quantity)}`).join('\n');
    const message = [
      `طلب جديد من موقع فريحة`,
      `رقم الطلب: ${reference}`,
      `المطعم: ${cartRestaurant.name}`,
      '',
      'تفاصيل الطلب:',
      itemsText,
      '',
      `المجموع: ${formatDzd(subtotal)}`,
      `اسم الزبون: ${customer.name.trim()}`,
      `رقم الهاتف: ${customer.phone.trim()}`,
      `العنوان: ${customer.address.trim()}`,
      customer.note.trim() ? `ملاحظة: ${customer.note.trim()}` : ''
    ].filter(Boolean).join('\n');
    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    setCheckoutOpen(false);
    setCart([]);
    setCustomer(emptyCustomer);
    setSuccess({ reference, restaurantName: cartRestaurant.name, waUrl });
  }

  if (isAdminRoute) return <AdminDashboard onExit={() => goHome()} />;

  return (
    <div className="site-shell">
      <header className="topbar">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); goHome(); }} aria-label="فريحة - الصفحة الرئيسية">
          <span className="brand-mark"><Soup size={25} strokeWidth={2.5} /></span>
          <span className="brand-word">فريحة<span className="brand-dot">.</span><small>مطاعم قريبة، أكل يفرّح</small></span>
        </a>
        <nav className="desktop-nav" aria-label="التنقل الرئيسي">
          <a className="nav-active" href="/" onClick={(event) => { event.preventDefault(); goHome(); }}>الرئيسية</a>
          <a href="/#restaurants" onClick={(event) => { event.preventDefault(); goHome('restaurants'); }}>المطاعم</a>
          <a href="/#how-it-works" onClick={(event) => { event.preventDefault(); goHome('how-it-works'); }}>كيف تطلب؟</a>
        </nav>
        <div className="topbar-actions">
          <span className="location-pill"><MapPin size={15} /> الجزائر العاصمة <ChevronDown size={14} /></span>
          <button className="cart-trigger" onClick={() => setCartOpen(true)} aria-label={`السلة، ${cartCount} وجبات`}>
            <ShoppingBag size={19} /><span>السلة</span>{cartCount > 0 && <b>{cartCount}</b>}
          </button>
        </div>
      </header>

      <main id="home">
        {selectedRestaurant ? (
          <section className="menu-section wrap menu-page" id="menu">
            <div className="menu-header">
              <button className="back-button" onClick={() => goHome('restaurants', true)}><ArrowRight size={17} /> رجوع للمطاعم</button>
              <span className="section-kicker">قائمة المطعم</span>
              <h2>{selectedRestaurant.name}</h2>
              <p>{selectedRestaurant.description}</p>
              {selectedRestaurant.demo && <span className="demo-note"><span /> بيانات عرض تجريبية</span>}
            </div>
            <div className="dish-grid">
              {selectedRestaurant.dishes.map((dish) => {
                const quantity = quantityFor(dish.id);
                return <article className="dish-card" key={dish.id}>
                  <div className="dish-image"><img src={dish.image} alt={dish.name} loading="lazy" />{dish.badge && <span className="dish-badge">{dish.badge}</span>}</div>
                  <div className="dish-content"><div className="dish-title-line"><h3>{dish.name}</h3><strong>{formatDzd(dish.price)}</strong></div><p>{dish.description}</p>
                    <div className="dish-action">{quantity === 0 ? <button className="add-dish" onClick={() => changeQuantity(selectedRestaurant, dish, 1)}><Plus size={17} /> أضف للطلب</button> : <div className="quantity-stepper"><button onClick={() => changeQuantity(selectedRestaurant, dish, -1)} aria-label="تقليل الكمية"><Minus size={15} /></button><b>{quantity}</b><button onClick={() => changeQuantity(selectedRestaurant, dish, 1)} aria-label="زيادة الكمية"><Plus size={15} /></button></div>}</div>
                  </div>
                </article>;
              })}
            </div>
            {cartCount > 0 && <button className="sticky-cart" onClick={() => setCartOpen(true)}><span><ShoppingBag size={19} /> عرض الطلب <b>{cartCount}</b></span><strong>{formatDzd(subtotal)} <ArrowLeft size={17} /></strong></button>}
          </section>
        ) : (
          <>
        <section className="hero wrap">
          <div className="hero-copy">
            <span className="eyebrow"><span className="eyebrow-dot" /> مطاعم من حومتك، على ذوقك</span>
            <h1>الجوع ما يستناش.<br /><em>اختار واش تحب.</em></h1>
            <p>أطباق طازجة من مطاعم قريبة منك. اختار وجباتك، اكتب عنوانك، وخلي علينا الباقي.</p>
            <a className="primary-link" href="#restaurants">اكتشف المطاعم <ArrowLeft size={18} /></a>
            <div className="hero-trust"><span><span className="trust-icon"><Check size={13} /></span> طلب سهل وسريع</span><i /> <span>الدفع عند الاستلام</span></div>
          </div>
          <div className="hero-visual">
            <img src="/images/couscous.webp" alt="طبق كسكس جزائري بالخضار" />
            <div className="hero-sticker"><span>مذاق</span><strong>الدار</strong><small>كل لقمة تحكي حكاية</small></div>
            <div className="hero-caption"><span className="caption-dot" /> أطباق محضّرة بحب</div>
          </div>
          <span className="hero-decoration decor-one" /><span className="hero-decoration decor-two" />
        </section>

        <section className="search-strip wrap" aria-label="البحث عن مطعم أو وجبة">
          <label className="search-box"><Search size={19} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث عن مطعم أو وجبة..." /><kbd>⌘ K</kbd></label>
          <div className="search-hint"><span className="hint-spark">✳</span> واش تشتهي اليوم؟</div>
        </section>

        <section className="section-block wrap" id="restaurants">
          <div className="section-heading">
            <div><span className="section-kicker">مختارين ليك</span><h2>مطاعم <em>تستاهل التجربة</em></h2><p>اختار مطعمك المفضل واكتشف قائمته</p></div>
            <div className="heading-badge"><UtensilsCrossed size={18} /><span>{filteredRestaurants.length} مطاعم</span></div>
          </div>
          <div className="category-row" role="tablist" aria-label="تصنيف المطاعم">
            {categories.map((category) => <button key={category} className={`category-chip ${activeCategory === category ? 'selected' : ''}`} onClick={() => setActiveCategory(category)} role="tab" aria-selected={activeCategory === category}>{category}</button>)}
          </div>
          {catalogError && <div className="catalog-error" role="alert">{catalogError}</div>}
          {catalogLoading && !catalog.length && <div className="empty-state" role="status">جارٍ تحميل المطاعم…</div>}
          <div className="restaurant-grid">
            {filteredRestaurants.map((restaurant, index) => (
              <article className="restaurant-card" key={restaurant.id}>
                <button className="restaurant-image-button" onClick={() => chooseRestaurant(restaurant)} aria-label={`عرض قائمة ${restaurant.name}`}>
                  <img src={restaurant.image} alt={`وجبة من ${restaurant.name}`} loading="lazy" />
                  <span className="image-index">0{index + 1}</span>
                  {restaurant.demo && <span className="demo-tag">مثال تجريبي</span>}
                  <span className="image-open"><ArrowLeft size={18} /></span>
                </button>
                <div className="restaurant-card-body">
                  <div className="restaurant-title-row"><span className="cuisine-label">{restaurant.cuisine}</span><span className="delivery-time"><Clock3 size={14} /> {restaurant.deliveryMinutes}</span></div>
                  <h3>{restaurant.name}</h3>
                  <p>{restaurant.description}</p>
                  <div className="restaurant-footer"><span><MapPin size={14} /> {restaurant.location}</span><button onClick={() => chooseRestaurant(restaurant)}>شوف القائمة <ArrowLeft size={15} /></button></div>
                </div>
              </article>
            ))}
            {!filteredRestaurants.length && <div className="empty-state"><Search size={26} /><strong>ما لقيناش نتائج</strong><span>جرّب كلمة أو تصنيف آخر.</span></div>}
          </div>
        </section>

        <section className="how-section" id="how-it-works"><div className="wrap how-inner"><div><span className="section-kicker">بلا تعقيد</span><h2>طلبك يوصل <em>بثلاث خطوات</em></h2></div><div className="steps-grid"><div className="step-card"><span>01</span><h3>اختار مطعمك</h3><p>تصفح الأقسام وقائمة كل مطعم.</p></div><div className="step-card"><span>02</span><h3>عمّر السلة</h3><p>اختار وجبة ولا أكثر، كيما تحب.</p></div><div className="step-card"><span>03</span><h3>أكد الطلب</h3><p>دخل معلوماتك، والمطعم يستقبل طلبك.</p></div></div></div></section>
          </>
        )}
      </main>

      <footer className="footer"><div className="wrap footer-inner"><a className="brand footer-brand" href="/" onClick={(event) => { event.preventDefault(); goHome(); }}><span className="brand-mark"><Soup size={23} /></span><span className="brand-word">فريحة<span className="brand-dot">.</span><small>مطاعم قريبة، أكل يفرّح</small></span></a><p>مذاقات من حومتك، تجمعنا على مائدة وحدة.</p><small>© {new Date().getFullYear()} فريحة — نموذج أولي</small></div></footer>

      {cartOpen && <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}><aside className="cart-drawer" aria-label="سلة الطلب">
        <div className="drawer-heading"><div><span className="section-kicker">طلبك</span><h2>سلة المشتريات <span>({cartCount})</span></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="إغلاق"><X /></button></div>
        {cartItems.length ? <>
          <div className="cart-restaurant"><span className="cart-restaurant-icon"><UtensilsCrossed size={17} /></span><div><small>الطلب من</small><strong>{cartRestaurant?.name}</strong></div><button onClick={() => setCart([])}>إفراغ</button></div>
          <div className="cart-lines">{cartItems.map(({ dish, quantity }) => <div className="cart-line" key={dish.id}><img src={dish.image} alt="" /><div className="cart-line-main"><strong>{dish.name}</strong><small>{formatDzd(dish.price)}</small><div className="mini-stepper"><button onClick={() => cartRestaurant && changeQuantity(cartRestaurant, dish, -1)} aria-label="تقليل"><Minus size={13} /></button><b>{quantity}</b><button onClick={() => cartRestaurant && changeQuantity(cartRestaurant, dish, 1)} aria-label="زيادة"><Plus size={13} /></button></div></div><strong className="line-total">{formatDzd(dish.price * quantity)}</strong></div>)}</div>
          <div className="cart-summary"><div><span>المجموع</span><strong>{formatDzd(subtotal)}</strong></div><small>تكلفة التوصيل يحددها المطعم عند تأكيد الطلب.</small><button className="checkout-button" onClick={openCheckout}>أكمل الطلب <ArrowLeft size={18} /></button></div>
        </> : <div className="empty-cart"><span><ShoppingBag size={29} /></span><h3>السلة مازالت فارغة</h3><p>اختار وجبة من أحد المطاعم وابدأ طلبك.</p><button onClick={() => { setCartOpen(false); goHome('restaurants', true); }}>تصفح المطاعم</button></div>}
      </aside></div>}

      {checkoutOpen && cartRestaurant && <div className="overlay modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setCheckoutOpen(false); }}><section className="checkout-modal" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
        <div className="modal-head"><div><span className="section-kicker">خطوة أخيرة</span><h2 id="checkout-title">معلومات التوصيل</h2><p>طلبك من {cartRestaurant.name}</p></div><button className="icon-button" onClick={() => setCheckoutOpen(false)} aria-label="إغلاق"><X /></button></div>
        <form className="checkout-form" onSubmit={submitOrder}>
          <label>الاسم الكامل<input required minLength={2} maxLength={100} value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="مثال: محمد بن سالم" autoComplete="name" /></label>
          <label>رقم الهاتف<input required type="tel" inputMode="tel" dir="ltr" maxLength={32} value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} placeholder="05 55 12 34 56" autoComplete="tel" /></label>
          <label>عنوان التوصيل<input required minLength={5} maxLength={220} value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} placeholder="الحي، الشارع، رقم المنزل..." autoComplete="street-address" /></label>
          <label>ملاحظة للمطعم <span className="optional">اختياري</span><textarea rows={2} maxLength={400} value={customer.note} onChange={(e) => setCustomer({ ...customer, note: e.target.value })} placeholder="أي تفاصيل إضافية؟" /></label>
          <div className="privacy-note"><ShieldCheck size={18} /><span>سيُجهّز الموقع رسالة ببياناتك والوجبات المختارة إلى المطعم. لن تُرسل الرسالة إلا بعد ضغطك «إرسال» داخل WhatsApp.</span></div>
          <label className="consent-row"><input type="checkbox" checked={customer.consent} onChange={(e) => setCustomer({ ...customer, consent: e.target.checked })} /><span>أوافق على مشاركة بيانات الطلب مع هذا المطعم.</span></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="checkout-total"><span>الإجمالي التقريبي</span><strong>{formatDzd(subtotal)}</strong></div>
          <button className="checkout-button submit-order" type="submit" disabled={!customer.consent}>اطلب الآن <ArrowLeft size={18} /></button>
          <small className="payment-note">الدفع عند الاستلام — المطعم يؤكد تكلفة التوصيل.</small>
        </form>
      </section></div>}

      {success && <div className="overlay modal-overlay"><section className="success-modal" role="dialog" aria-modal="true" aria-labelledby="success-title">
        <button className="icon-button success-close" onClick={() => setSuccess(null)} aria-label="إغلاق"><X /></button>
        <div className="success-icon"><Check size={32} /></div>
        <span className="section-kicker">الخطوة الأخيرة</span>
        <h2 id="success-title">طلبك جاهز للإرسال</h2>
        <p>فتحنا رسالة جاهزة إلى {success.restaurantName}. اضغط «إرسال» داخل WhatsApp لإتمام الطلب.</p>
        <div className="reference-box"><small>رقم الطلب</small><strong>{success.reference}</strong></div>
        <a className="checkout-button" href={success.waUrl} target="_blank" rel="noreferrer">فتح الرسالة في WhatsApp <ArrowLeft size={18} /></a>
        <button className="return-link" onClick={() => { setSuccess(null); goHome('restaurants', true); }}>العودة للمطاعم</button>
      </section></div>}
    </div>
  );
}
