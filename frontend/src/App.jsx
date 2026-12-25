import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  Box,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  Command,
  LogOut,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api, clearSession, readSession, saveSession } from './api/client.js';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function formatDate(value) {
  if (!value) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));
}

function App() {
  const [session, setSession] = useState(readSession);
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(Boolean(readSession()));
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('recent');
  const [authMode, setAuthMode] = useState('login');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [productDialog, setProductDialog] = useState(undefined);
  const [productBusy, setProductBusy] = useState(false);
  const [productError, setProductError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadProducts() {
    setLoadingProducts(true);
    setLoadError('');
    try {
      const result = await api.products.list();
      setProducts(Array.isArray(result.products) ? result.products : []);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoadingProducts(false);
    }
  }

  useEffect(() => {
    if (session?.token) loadProducts();
    else {
      setProducts([]);
      setLoadingProducts(false);
    }
  }, [session?.token]);

  useEffect(() => {
    const onExpired = () => {
      setSession(null);
      setProducts([]);
      setAuthError('Your session expired. Please sign in again.');
    };
    window.addEventListener('session-expired', onExpired);
    return () => window.removeEventListener('session-expired', onExpired);
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const visibleProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = !normalizedQuery ? products : products.filter((product) =>
      [product.title, product.description, product.id].some((value) =>
        String(value ?? '').toLowerCase().includes(normalizedQuery),
      ),
    );
    const sorters = {
      recent: (left, right) => new Date(right.created_at) - new Date(left.created_at) || Number(right.id) - Number(left.id),
      title: (left, right) => String(left.title).localeCompare(String(right.title)),
      'price-low': (left, right) => Number(left.price) - Number(right.price),
      'price-high': (left, right) => Number(right.price) - Number(left.price),
    };
    return [...filtered].sort(sorters[sortOrder]);
  }, [products, query, sortOrder]);

  const inventoryValue = products.reduce((sum, product) => sum + Number(product.price || 0), 0);

  async function handleAuth(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setAuthError('');
    setAuthBusy(true);
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get('email') || '').trim();
    const password = String(formData.get('password') || '');

    try {
      const details = authMode === 'register'
        ? { full_name: String(formData.get('full_name') || '').trim(), email, password }
        : { email, password };
      const result = await api[authMode](details);
      const nextSession = { token: result.token, user: result.user };
      saveSession(nextSession);
      setSession(nextSession);
      setAuthError('');
      form.reset();
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  function signOut() {
    clearSession();
    setSession(null);
    setProducts([]);
    setQuery('');
    setAuthError('');
    setNotice('You have signed out.');
  }

  function openProduct(product = null) {
    setProductError('');
    setProductDialog(product);
  }

  async function saveProduct(event) {
    event.preventDefault();
    setProductError('');
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get('title') || '').trim();
    const price = Number(formData.get('price'));
    const description = String(formData.get('description') || '').trim();

    if (!title || title.length > 150) {
      setProductError('Add a title of 150 characters or fewer.');
      return;
    }
    if (!Number.isFinite(price) || price < 0 || price > 9999999999.99) {
      setProductError('Enter a valid price of $0 or more.');
      return;
    }

    setProductBusy(true);
    const productData = { title, description: description || null, price };
    try {
      if (productDialog) {
        const result = await api.products.update(productDialog.id, productData);
        setProducts((current) => current.map((item) => item.id === productDialog.id ? result.product : item));
        setNotice('Product changes saved.');
      } else {
        const result = await api.products.create(productData);
        setProducts((current) => [result.product, ...current]);
        setNotice('Product added to your catalog.');
      }
      setProductDialog(undefined);
    } catch (error) {
      setProductError(error.message);
    } finally {
      setProductBusy(false);
    }
  }

  async function deleteProduct(product) {
    if (!window.confirm(`Delete “${product.title}”? This cannot be undone.`)) return;
    try {
      await api.products.remove(product.id);
      setProducts((current) => current.filter((item) => item.id !== product.id));
      setNotice('Product removed.');
    } catch (error) {
      setLoadError(error.message);
    }
  }

  if (!session) {
    return (
      <main className="auth-page">
        <div className="auth-aside">
          <div className="brand-lockup"><span className="brand-mark"><Command size={17} strokeWidth={2.5} /></span> FIELDWORK</div>
          <div className="auth-story">
            <p className="eyebrow">A clearer view of your catalog</p>
            <h1>Make room<br />for what’s <em>next.</em></h1>
            <p className="story-copy">A thoughtful little desk for the things you make, source, and bring into the world.</p>
            <div className="story-index"><span>01</span><i /><span>YOUR PRODUCT WORKSPACE</span></div>
          </div>
          <div className="aside-foot"><ShieldCheck size={15} /> Private to your account <span>·</span> Built for focus</div>
          <div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" />
        </div>
        <section className="auth-main">
          <div className="auth-mobile-brand"><span className="brand-mark"><Command size={17} strokeWidth={2.5} /></span> FIELDWORK</div>
          <div className="auth-form-wrap">
            <div className="auth-kicker"><span className="kicker-dot" /> PRODUCT DESK <span className="kicker-rule" /> 2026</div>
            <h2>{authMode === 'login' ? 'Welcome back.' : 'Start your workspace.'}</h2>
            <p className="auth-subtitle">{authMode === 'login' ? 'Sign in to pick up where you left off.' : 'A few details, then your catalog is ready.'}</p>
            <div className="auth-tabs" role="tablist" aria-label="Account access">
              <button type="button" className={authMode === 'login' ? 'active' : ''} onClick={() => { setAuthMode('login'); setAuthError(''); }}>Sign in</button>
              <button type="button" className={authMode === 'register' ? 'active' : ''} onClick={() => { setAuthMode('register'); setAuthError(''); }}>Create account</button>
            </div>
            <form className="auth-form" onSubmit={handleAuth}>
              {authMode === 'register' && <label>Full name<input name="full_name" type="text" autoComplete="name" placeholder="Your name" required maxLength={120} /></label>}
              <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required /></label>
              <label>Password<input name="password" type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} placeholder={authMode === 'register' ? 'At least 8 characters' : 'Your password'} minLength={authMode === 'register' ? 8 : undefined} required /></label>
              {authError && <div className="form-error" role="alert"><CircleAlert size={16} />{authError}</div>}
              <button className="button button-dark auth-submit" disabled={authBusy} type="submit">
                {authBusy ? <span className="spinner" /> : <>{authMode === 'login' ? 'Sign in to workspace' : 'Create my account'}<ArrowRight size={17} /></>}
              </button>
            </form>
            <p className="auth-footnote"><ShieldCheck size={15} /> Your account and catalog stay yours.</p>
          </div>
          <div className="auth-copyright">FIELDWORK STUDIO <span>© 2026</span></div>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand-lockup" href="#home" aria-label="Fieldwork home"><span className="brand-mark"><Command size={17} strokeWidth={2.5} /></span> FIELDWORK</a>
        <div className="workspace-label">WORKSPACE <ChevronDown size={13} /></div>
        <div className="workspace-switcher"><span className="workspace-icon"><Box size={17} /></span><span><b>My workspace</b><small>PERSONAL CATALOG</small></span><ChevronDown size={14} /></div>
        <div className="nav-caption">MANAGE</div>
        <button className="side-nav selected" type="button"><Box size={17} /><span>Products</span><span className="nav-count">{products.length}</span></button>
        <div className="sidebar-bottom">
          <div className="tip-card"><Sparkles size={16} /><p>Your catalog, all in one place.</p><span>Keep the details close.</span></div>
          <div className="profile-row"><div className="avatar">{(session.user.full_name || session.user.email || 'U').charAt(0).toUpperCase()}</div><div className="profile-copy"><b>{session.user.full_name || 'Your account'}</b><span>{session.user.email}</span></div><button className="icon-button signout" type="button" onClick={signOut} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar"><div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><b>Products</b></div><div className="topbar-right"><span className="secure-label"><span className="secure-dot" /> PRIVATE WORKSPACE</span><div className="top-avatar">{(session.user.full_name || session.user.email || 'U').charAt(0).toUpperCase()}</div></div></header>
        <div className="content-wrap">
          <section className="page-heading">
            <div><p className="eyebrow"><span className="heading-spark">✳</span> YOUR CATALOG <span className="heading-line" /></p><h1>Products<span className="heading-period">.</span></h1><p className="page-description">The details behind everything you offer.</p></div>
            <button type="button" className="button button-accent" onClick={() => openProduct()}><Plus size={18} strokeWidth={2.5} /> Add product</button>
          </section>

          <section className="stat-strip" aria-label="Catalog summary">
            <div className="stat-item"><span className="stat-label">IN YOUR CATALOG</span><strong>{products.length.toString().padStart(2, '0')} <small>products</small></strong></div>
            <div className="stat-divider" />
            <div className="stat-item"><span className="stat-label">TOTAL LIST VALUE</span><strong>{currency.format(inventoryValue)}</strong></div>
            <div className="stat-divider" />
            <div className="stat-item stat-status"><span className="status-icon"><Check size={15} /></span><span><b>All yours</b><small>Only you can see these products</small></span></div>
            <div className="stat-watermark">FW<span>.</span></div>
          </section>

          <section className="catalog-section">
            <div className="section-heading"><div><div className="section-title-row"><h2>All products</h2><span className="count-pill">{products.length}</span></div><p>Manage the items in your catalog</p></div><div className="catalog-tools"><label className="search-field"><Search size={17} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products" aria-label="Search products" /></label><label className="filter-button" title="Sort products"><ArrowDownUp size={16} /><select aria-label="Sort products" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}><option value="recent">Recent</option><option value="title">Name A-Z</option><option value="price-low">Price: low</option><option value="price-high">Price: high</option></select><ChevronDown size={13} /></label></div></div>

            {loadError && <div className="inline-error" role="alert"><CircleAlert size={17} /><span>{loadError}</span><button type="button" onClick={loadProducts}>Try again</button></div>}
            {loadingProducts ? <div className="loading-state"><span className="spinner spinner-dark" /><span>Loading your catalog</span></div> : visibleProducts.length ? (
              <div className="product-list">
                <div className="product-list-head"><span>PRODUCT</span><span>DESCRIPTION</span><span>PRICE</span><span>ADDED</span><span className="sr-only">ACTIONS</span></div>
                {visibleProducts.map((product, index) => <article className="product-row" key={product.id}>
                  <div className="product-identity"><div className={`product-glyph glyph-${index % 4}`}><Box size={18} /></div><div className="product-name-wrap"><b>{product.title}</b><small>SKU · {String(product.id).padStart(5, '0')}</small></div></div>
                  <p className="product-description">{product.description || <span className="muted-dash">No description</span>}</p>
                  <strong className="product-price">{currency.format(Number(product.price || 0))}</strong>
                  <span className="product-date"><Clock3 size={14} />{formatDate(product.created_at)}</span>
                  <div className="row-actions"><button className="icon-button" type="button" onClick={() => openProduct(product)} title={`Edit ${product.title}`} aria-label={`Edit ${product.title}`}><Pencil size={16} /></button><button className="icon-button delete-action" type="button" onClick={() => deleteProduct(product)} title={`Delete ${product.title}`} aria-label={`Delete ${product.title}`}><Trash2 size={16} /></button></div>
                </article>)}
              </div>
            ) : query ? (
              <div className="empty-state"><div className="empty-icon"><Search size={22} /></div><h3>No matches found</h3><p>Try a different product name or description.</p><button className="text-button" type="button" onClick={() => setQuery('')}>Clear search <ArrowRight size={15} /></button></div>
            ) : (
              <div className="empty-state"><div className="empty-icon"><PackagePlus size={23} /></div><h3>Your catalog starts here</h3><p>Add your first product and keep its details close at hand.</p><button className="button button-dark" type="button" onClick={() => openProduct()}><Plus size={17} /> Add your first product</button></div>
            )}
            {!loadingProducts && products.length > 0 && <div className="list-footer"><span>Showing <b>{visibleProducts.length}</b> of <b>{products.length}</b> products</span><span>YOUR WORKSPACE <span className="footer-accent">✳</span></span></div>}
          </section>
          <footer className="page-footer"><span>MADE FOR THE WORK IN PROGRESS.</span><span>FIELDWORK <i>·</i> PERSONAL CATALOG</span></footer>
        </div>
      </main>

      {productDialog !== undefined && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !productBusy) setProductDialog(undefined); }}>
        <section className="product-modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
          <div className="modal-header"><div><p className="eyebrow">CATALOG ENTRY</p><h2 id="product-modal-title">{productDialog ? 'Edit product' : 'Add a product'}</h2></div><button className="icon-button" type="button" onClick={() => setProductDialog(undefined)} disabled={productBusy} aria-label="Close dialog"><X size={19} /></button></div>
          <form onSubmit={saveProduct} className="product-form">
            <label>Product name <span>REQUIRED</span><input name="title" type="text" defaultValue={productDialog?.title || ''} placeholder="e.g. Studio chair" maxLength={150} autoFocus required /></label>
            <label>Description <span>OPTIONAL</span><textarea name="description" defaultValue={productDialog?.description || ''} placeholder="A few details about this product" rows={4} /></label>
            <label>Price <span>USD</span><div className="price-input"><span>$</span><input name="price" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={productDialog?.price ?? ''} placeholder="0.00" required /></div></label>
            {productError && <div className="form-error" role="alert"><CircleAlert size={16} />{productError}</div>}
            <div className="modal-actions"><button className="button button-quiet" type="button" onClick={() => setProductDialog(undefined)} disabled={productBusy}>Cancel</button><button className="button button-dark" type="submit" disabled={productBusy}>{productBusy ? <span className="spinner" /> : <>{productDialog ? 'Save changes' : 'Add product'}<ArrowRight size={16} /></>}</button></div>
          </form>
        </section>
      </div>}
      {notice && <div className="toast" role="status"><Check size={16} />{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
    </div>
  );
}

export default App;