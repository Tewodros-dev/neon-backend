import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCheck,
  CircleAlert,
  CircleDashed,
  Clock3,
  Command,
  ImagePlus,
  ListTodo,
  LogOut,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { api, clearSession, readSession, saveSession } from './api/client.js';

const formatTaskTime = (value) => new Intl.DateTimeFormat('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  hour: 'numeric', minute: '2-digit',
}).format(new Date(value));

function localDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function TaskApp() {
  const [session, setSession] = useState(readSession);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(Boolean(readSession()));
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [authMode, setAuthMode] = useState('login');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [taskDialog, setTaskDialog] = useState(undefined);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskError, setTaskError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadTasks() {
    setLoading(true);
    setLoadError('');
    try {
      const result = await api.tasks.list();
      setTasks(Array.isArray(result.tasks) ? result.tasks : []);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session?.token) loadTasks();
    else {
      setTasks([]);
      setLoading(false);
    }
  }, [session?.token]);

  useEffect(() => {
    const onExpired = () => {
      setSession(null);
      setTasks([]);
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

  async function handleAuth(event) {
    event.preventDefault();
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
      event.currentTarget.reset();
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  function signOut() {
    clearSession();
    setSession(null);
    setTasks([]);
    setQuery('');
    setNotice('You have signed out.');
  }

  function openTask(task = null) {
    setTaskError('');
    setTaskDialog(task);
  }

  async function saveTask(event) {
    event.preventDefault();
    setTaskError('');
    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get('name') || '').trim();
    const description = String(formData.get('description') || '').trim();
    const scheduledAt = String(formData.get('scheduled_at') || '');
    const image = formData.get('image');

    if (!name || !description || !scheduledAt) {
      setTaskError('Task name, description, and specific date and time are required.');
      return;
    }
    if (!taskDialog && (!(image instanceof File) || !image.size)) {
      setTaskError('Choose an image before adding this task.');
      return;
    }
    if (image instanceof File && image.size) {
      if (!image.type.startsWith('image/')) {
        setTaskError('Choose a valid image file.');
        return;
      }
      if (image.size > 10 * 1024 * 1024) {
        setTaskError('Image must be 10 MB or smaller.');
        return;
      }
    }

    formData.set('name', name);
    formData.set('description', description);
    formData.set('scheduled_at', new Date(scheduledAt).toISOString());
    setTaskBusy(true);
    try {
      if (taskDialog) {
        const result = await api.tasks.update(taskDialog.id, formData);
        setTasks((current) => current.map((task) => task.id === taskDialog.id ? result.task : task));
        setNotice('Task changes saved.');
      } else {
        const result = await api.tasks.create(formData);
        setTasks((current) => [...current, result.task]);
        setNotice('Task added.');
      }
      setTaskDialog(undefined);
    } catch (error) {
      setTaskError(error.message);
    } finally {
      setTaskBusy(false);
    }
  }

  async function toggleTask(task) {
    try {
      const status = task.status === 'completed' ? 'pending' : 'completed';
      const result = await api.tasks.setStatus(task.id, status);
      setTasks((current) => current.map((item) => item.id === task.id ? result.task : item));
      setNotice(status === 'completed' ? 'Task marked complete.' : 'Task moved back to pending.');
    } catch (error) {
      setLoadError(error.message);
    }
  }

  async function deleteTask(task) {
    if (!window.confirm(`Delete "${task.name}"? This cannot be undone.`)) return;
    try {
      await api.tasks.remove(task.id);
      setTasks((current) => current.filter((item) => item.id !== task.id));
      setNotice('Task deleted.');
    } catch (error) {
      setLoadError(error.message);
    }
  }

  const pendingCount = tasks.filter((task) => task.status === 'pending').length;
  const completedCount = tasks.length - pendingCount;
  const visibleTasks = tasks.filter((task) => {
    const matchesStatus = filter === 'all' || task.status === filter;
    const normalizedQuery = query.trim().toLowerCase();
    const matchesQuery = !normalizedQuery || [task.name, task.description]
      .some((value) => String(value || '').toLowerCase().includes(normalizedQuery));
    return matchesStatus && matchesQuery;
  });

  if (!session) {
    return (
      <main className="auth-page">
        <div className="auth-aside">
          <div className="brand-lockup"><span className="brand-mark"><Command size={17} strokeWidth={2.5} /></span> DAYMARK</div>
          <div className="auth-story">
            <p className="eyebrow">A little more room to think</p>
            <h1>Make time<br />for what’s <em>next.</em></h1>
            <p className="story-copy">A calm place to gather the work in front of you and see it through.</p>
            <div className="story-index"><span>01</span><i /><span>YOUR PERSONAL TASK DESK</span></div>
          </div>
          <div className="aside-foot"><ShieldCheck size={15} /> Private to your account <span>·</span> Built for focus</div>
          <div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" />
        </div>
        <section className="auth-main">
          <div className="auth-mobile-brand"><span className="brand-mark"><Command size={17} strokeWidth={2.5} /></span> DAYMARK</div>
          <div className="auth-form-wrap">
            <div className="auth-kicker"><span className="kicker-dot" /> TASK DESK <span className="kicker-rule" /> 2026</div>
            <h2>{authMode === 'login' ? 'Welcome back.' : 'Make it yours.'}</h2>
            <p className="auth-subtitle">{authMode === 'login' ? 'Sign in to pick up where you left off.' : 'Create an account to start your task desk.'}</p>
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
                {authBusy ? <span className="spinner" /> : <>{authMode === 'login' ? 'Sign in to your desk' : 'Create my account'}<ArrowRight size={17} /></>}
              </button>
            </form>
            <p className="auth-footnote"><ShieldCheck size={15} /> Your tasks stay private to your account.</p>
          </div>
          <div className="auth-copyright">DAYMARK STUDIO <span>© 2026</span></div>
        </section>
      </main>
    );
  }

  const userName = session.user.full_name || session.user.email || 'Your account';
  const initials = userName.charAt(0).toUpperCase();

  return (
    <div className="task-app">
      <aside className="task-sidebar">
        <a className="brand-lockup" href="#tasks" aria-label="Daymark home"><span className="brand-mark"><Command size={17} strokeWidth={2.5} /></span> DAYMARK</a>
        <div className="task-sidebar-caption">YOUR SPACE</div>
        <div className="task-nav-current"><ListTodo size={17} /><span>Tasks</span><span className="task-nav-count">{tasks.length}</span></div>
        <div className="task-sidebar-bottom">
          <div className="task-sidebar-note"><CalendarDays size={16} /><span>Make today count.</span></div>
          <div className="task-profile">
            <div className="avatar">{initials}</div>
            <div className="profile-copy"><b>{userName}</b><span>{session.user.email}</span></div>
            <button className="icon-button" type="button" onClick={signOut} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button>
          </div>
        </div>
      </aside>

      <main className="task-main">
        <header className="topbar"><div className="breadcrumb"><span>My space</span><span className="crumb-slash">/</span><b>Tasks</b></div><div className="topbar-right"><span className="secure-label"><span className="secure-dot" /> PRIVATE WORKSPACE</span><div className="top-avatar">{initials}</div><button className="icon-button task-top-signout" type="button" onClick={signOut} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button></div></header>
        <div className="task-content">
          <section className="task-heading">
            <div><p className="eyebrow"><span className="heading-spark">✳</span> YOUR DAY, IN VIEW <span className="heading-line" /></p><h1>Tasks<span className="heading-period">.</span></h1><p className="page-description">A clear next step makes all the difference.</p></div>
            <button type="button" className="button button-accent" onClick={() => openTask()}><Plus size={18} strokeWidth={2.5} /> Add task</button>
          </section>

          <section className="task-summary" aria-label="Task summary">
            <div><span className="stat-label">ON YOUR LIST</span><strong>{String(tasks.length).padStart(2, '0')} <small>tasks</small></strong></div>
            <div className="summary-divider" />
            <div><span className="stat-label">STILL TO DO</span><strong>{String(pendingCount).padStart(2, '0')} <small>pending</small></strong></div>
            <div className="summary-divider" />
            <div className="summary-progress"><span className="summary-progress-icon"><CheckCheck size={16} /></span><span><b>{completedCount} complete</b><small>{tasks.length ? `${Math.round((completedCount / tasks.length) * 100)}% of your list` : 'Ready when you are'}</small></span></div>
            <div className="summary-watermark">D<span>.</span></div>
          </section>

          <section className="task-section">
            <div className="task-section-heading"><div><div className="section-title-row"><h2>Your list</h2><span className="count-pill">{visibleTasks.length}</span></div><p>Keep the important things moving.</p></div>
              <div className="task-tools"><label className="search-field"><Search size={17} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a task" aria-label="Search tasks" /></label></div>
            </div>
            <div className="task-filters" role="tablist" aria-label="Filter tasks">
              {[['all', 'All tasks', tasks.length], ['pending', 'Pending', pendingCount], ['completed', 'Completed', completedCount]].map(([value, label, count]) => <button key={value} type="button" role="tab" aria-selected={filter === value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}<span>{count}</span></button>)}
            </div>

            {loadError && <div className="inline-error" role="alert"><CircleAlert size={17} /><span>{loadError}</span><button type="button" onClick={loadTasks}>Try again</button></div>}
            {loading ? <div className="loading-state"><span className="spinner spinner-dark" /><span>Loading your tasks</span></div> : visibleTasks.length ? (
              <div className="task-list">
                {visibleTasks.map((task, index) => <article className={`task-card ${task.status === 'completed' ? 'is-completed' : ''}`} key={task.id} style={{ animationDelay: `${Math.min(index, 6) * 35}ms` }}>
                  <img className="task-image" src={task.image_url} alt="" />
                  <div className="task-card-copy"><div className="task-card-meta"><span className={`task-status ${task.status}`}><i />{task.status}</span><span className="task-due"><Clock3 size={14} />{formatTaskTime(task.scheduled_at)}</span></div><h3>{task.name}</h3><p>{task.description}</p></div>
                  <div className="task-card-actions"><button className={`complete-button ${task.status === 'completed' ? 'done' : ''}`} type="button" onClick={() => toggleTask(task)} aria-label={task.status === 'completed' ? `Mark ${task.name} pending` : `Mark ${task.name} complete`} title={task.status === 'completed' ? 'Mark pending' : 'Mark complete'}>{task.status === 'completed' ? <Check size={17} /> : <CircleDashed size={17} />}</button><button className="icon-button" type="button" onClick={() => openTask(task)} title={`Edit ${task.name}`} aria-label={`Edit ${task.name}`}><Pencil size={16} /></button><button className="icon-button task-delete" type="button" onClick={() => deleteTask(task)} title={`Delete ${task.name}`} aria-label={`Delete ${task.name}`}><Trash2 size={16} /></button></div>
                </article>)}
              </div>
            ) : tasks.length ? (
              <div className="task-empty compact-empty"><div className="task-empty-icon"><Search size={21} /></div><h3>No matching tasks</h3><p>Try another search or task filter.</p><button className="text-button" type="button" onClick={() => { setQuery(''); setFilter('all'); }}>Show all tasks <ArrowRight size={15} /></button></div>
            ) : (
              <div className="task-empty"><div className="task-empty-icon"><ImagePlus size={22} /></div><h3>A fresh page.</h3><p>Your next task can start here.</p><button className="button button-dark" type="button" onClick={() => openTask()}><Plus size={17} /> Add your first task</button></div>
            )}
            {!loading && tasks.length > 0 && <div className="task-list-footer"><span>Showing <b>{visibleTasks.length}</b> of <b>{tasks.length}</b></span><span>DAYMARK <i>·</i> PERSONAL TASK DESK</span></div>}
          </section>
          <footer className="page-footer"><span>ONE THING AT A TIME.</span><span>DAYMARK <i>·</i> TASK DESK</span></footer>
        </div>
      </main>

      {taskDialog !== undefined && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !taskBusy) setTaskDialog(undefined); }}>
        <section className="product-modal task-modal" role="dialog" aria-modal="true" aria-labelledby="task-modal-title">
          <div className="modal-header"><div><p className="eyebrow">TASK DETAILS</p><h2 id="task-modal-title">{taskDialog ? 'Edit task' : 'Add a task'}</h2></div><button className="icon-button" type="button" onClick={() => setTaskDialog(undefined)} disabled={taskBusy} aria-label="Close dialog"><X size={19} /></button></div>
          <form onSubmit={saveTask} className="product-form task-form">
            <label>Task name <span>REQUIRED</span><input name="name" type="text" defaultValue={taskDialog?.name || ''} placeholder="e.g. Send the first draft" maxLength={150} autoFocus required /></label>
            <label>Description <span>REQUIRED</span><textarea name="description" defaultValue={taskDialog?.description || ''} placeholder="What needs to get done?" rows={3} maxLength={5000} required /></label>
            <label>Specific date and time <span>REQUIRED</span><input name="scheduled_at" type="datetime-local" defaultValue={localDateTime(taskDialog?.scheduled_at)} required /></label>
            <label className="task-image-label">Image <span>{taskDialog ? 'OPTIONAL TO REPLACE' : 'REQUIRED'}</span>
              {taskDialog?.image_url && <img className="edit-image-preview" src={taskDialog.image_url} alt="Current task attachment" />}
              <span className="file-input-wrap"><ImagePlus size={17} /><span>{taskDialog ? 'Choose a replacement image' : 'Choose an image file'}</span><input name="image" type="file" accept="image/*" required={!taskDialog} /></span>
              <small>Image files up to 10 MB.</small>
            </label>
            {taskError && <div className="form-error" role="alert"><CircleAlert size={16} />{taskError}</div>}
            <div className="modal-actions"><button className="button button-quiet" type="button" onClick={() => setTaskDialog(undefined)} disabled={taskBusy}>Cancel</button><button className="button button-dark" type="submit" disabled={taskBusy}>{taskBusy ? <span className="spinner" /> : <>{taskDialog ? 'Save changes' : 'Add task'}<ArrowRight size={16} /></>}</button></div>
          </form>
        </section>
      </div>}
      {notice && <div className="toast" role="status"><Check size={16} />{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
    </div>
  );
}

export default TaskApp;