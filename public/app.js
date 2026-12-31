let USER_ID = localStorage.getItem('grolisto_user_id') || 'joe';
let TOKEN = localStorage.getItem('grolisto_token') || '';
let AUTH_USER = null;
try {
  AUTH_USER = JSON.parse(localStorage.getItem('grolisto_user') || 'null');
} catch {
  AUTH_USER = null;
}
if (!localStorage.getItem('grolisto_user_id')) localStorage.setItem('grolisto_user_id', USER_ID);

const els = {
  form: document.getElementById('plan-form'),
  budget: document.getElementById('budget'),
  days: document.getElementById('days'),
  zip: document.getElementById('zip'),
  allergies: document.getElementById('allergies'),
  likes: document.getElementById('likes'),
  notes: document.getElementById('notes'),
  storeId: document.getElementById('storeId'),
  reloadStores: document.getElementById('reload-stores'),
  generateBtn: document.getElementById('generate-btn'),
  planStatus: document.getElementById('plan-status'),
  planResult: document.getElementById('plan-result'),
  chatForm: document.getElementById('chat-form'),
  chatInput: document.getElementById('chat-input'),
  chatLog: document.getElementById('chat-log'),
  weekSelect: document.getElementById('week-select'),
  authToggle: document.getElementById('auth-toggle'),
  authDrawer: document.getElementById('auth-drawer'),
  authForm: document.getElementById('auth-form'),
  authEmail: document.getElementById('auth-email'),
  authPassword: document.getElementById('auth-password'),
  authName: document.getElementById('auth-name'),
  authStatus: document.getElementById('auth-status'),
  authUserLabel: document.getElementById('auth-user-label'),
  authLogout: document.getElementById('auth-logout'),
  authModeLogin: document.getElementById('auth-mode-login'),
  authModeSignup: document.getElementById('auth-mode-signup'),
};

let sessionId = localStorage.getItem('grolisto_chat_session') || null;
let lastPlan = null;
let authMode = 'login';
let selectedWeekId = localStorage.getItem('grolisto_week_id') || '';

function splitList(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function selectedMeals() {
  return [...document.querySelectorAll('input[name="meal"]:checked')].map((el) => el.value);
}

function setStatus(msg, isError = false) {
  els.planStatus.textContent = msg || '';
  els.planStatus.classList.toggle('error', Boolean(isError));
}

function money(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return `$${Number(n).toFixed(2)}`;
}

function kcal(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return `${Math.round(Number(n))} kcal`;
}

function persistAuth() {
  if (TOKEN) localStorage.setItem('grolisto_token', TOKEN);
  else localStorage.removeItem('grolisto_token');
  if (AUTH_USER) localStorage.setItem('grolisto_user', JSON.stringify(AUTH_USER));
  else localStorage.removeItem('grolisto_user');
  localStorage.setItem('grolisto_user_id', USER_ID);
}

function renderAuthChrome() {
  if (els.authUserLabel) {
    els.authUserLabel.textContent = AUTH_USER
      ? AUTH_USER.name || AUTH_USER.email
      : `Guest · ${USER_ID}`;
  }
  if (els.authLogout) els.authLogout.hidden = !AUTH_USER;
}

function authHeaders() {
  const h = { 'Content-Type': 'application/json' };
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`;
  return h;
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { ...authHeaders(), ...(options.headers || {}) },
    ...options,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Invalid response' };
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function workingMemory(extra = {}) {
  return {
    budget: Number(els.budget.value),
    days: Number(els.days.value),
    meals: selectedMeals(),
    allergies: splitList(els.allergies.value),
    likes: splitList(els.likes.value),
    storeId: els.storeId.value || null,
    zip: els.zip.value || undefined,
    notes: els.notes.value.trim(),
    activePlan: lastPlan,
    ...extra,
  };
}

async function ensureSession() {
  if (sessionId) {
    try {
      await api(`/api/chat/sessions/${encodeURIComponent(sessionId)}`);
      return sessionId;
    } catch {
      sessionId = null;
      localStorage.removeItem('grolisto_chat_session');
    }
  }
  const data = await api('/api/chat/sessions', {
    method: 'POST',
    body: JSON.stringify({ userId: USER_ID, workingMemory: workingMemory() }),
  });
  sessionId = data.session.id;
  localStorage.setItem('grolisto_chat_session', sessionId);
  return sessionId;
}

async function syncSessionContext() {
  const id = await ensureSession();
  await api(`/api/chat/sessions/${encodeURIComponent(id)}/context`, {
    method: 'PATCH',
    body: JSON.stringify({ userId: USER_ID, workingMemory: workingMemory() }),
  });
}

function appendBubble(role, content, meta) {
  const div = document.createElement('div');
  div.className = `bubble ${role}`;
  div.textContent = content;
  if (meta?.intent) {
    const tag = document.createElement('span');
    tag.className = 'intent-tag';
    tag.textContent = meta.intent;
    div.appendChild(document.createElement('br'));
    div.appendChild(tag);
  }
  els.chatLog.appendChild(div);
  els.chatLog.scrollTop = els.chatLog.scrollHeight;
  return div;
}

function setSelectMessage(text) {
  els.storeId.replaceChildren();
  const opt = document.createElement('option');
  opt.value = '';
  opt.textContent = text;
  els.storeId.appendChild(opt);
}

async function loadStores() {
  const zip = els.zip.value.trim();
  setSelectMessage('Loading…');
  try {
    const qs = zip ? `?zip=${encodeURIComponent(zip)}` : '';
    const data = await api(`/api/stores${qs}`);
    const stores = data.stores || [];
    if (!stores.length) {
      setSelectMessage('No stores found');
      return;
    }
    els.storeId.replaceChildren();
    for (const s of stores) {
      const id = s.id || s.storeId;
      const label = [
        s.name || s.chain || id,
        s.address || s.zip,
        s.distanceMiles != null ? `${Number(s.distanceMiles).toFixed(1)} mi` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      const opt = document.createElement('option');
      opt.value = String(id);
      opt.textContent = label;
      els.storeId.appendChild(opt);
    }
  } catch (err) {
    setSelectMessage('Failed to load stores');
    setStatus(err.message, true);
  }
}

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderPlan(payload) {
  lastPlan = payload;
  const plan = payload.plan || payload;
  const allocation = payload.allocation || {};
  const nutrition = payload.nutrition || null;
  const days = plan.days || [];
  const totals = plan.totals || {};

  const dayHtml = days
    .map((d) => {
      const meals = (d.meals || [])
        .map((m) => {
          const nut = (nutrition?.meals || []).find(
            (row) => row.day === d.day && row.meal === m.meal,
          );
          const nutLabel = nut?.nutrition?.perServingKcal != null
            ? ` · ${kcal(nut.nutrition.perServingKcal)}/serv`
            : '';
          return `<li>
            <span class="meal">${escapeHtml(m.meal || '')}</span>
            <span>${escapeHtml(m.title || m.recipeId || 'Meal')}${escapeHtml(nutLabel)}</span>
            <span class="cost">${money(m.estCost)}</span>
          </li>`;
        })
        .join('');
      return `<div class="day-block"><h4>Day ${escapeHtml(String(d.day ?? ''))}</h4><ul>${meals}</ul></div>`;
    })
    .join('');

  const grocery = (plan.groceryList || [])
    .slice(0, 24)
    .map(
      (g) =>
        `<li><span class="meal">item</span><span>${escapeHtml(g.ingredient || g.name || '')}</span><span class="cost">${money(g.estPrice ?? g.price)}</span></li>`,
    )
    .join('');

  els.planResult.hidden = false;
  els.planResult.innerHTML = `
    <h3>Your week</h3>
    <p class="section-lede">
      ${allocation.slotCount ?? '—'} slots · ~${money(allocation.perMealBudget)} per meal · budget ${money(allocation.budget ?? totals.budget)}
    </p>
    ${dayHtml || '<p class="status">No days returned.</p>'}
    ${
      grocery
        ? `<div class="day-block"><h4>Grocery sketch</h4><ul>${grocery}</ul></div>`
        : ''
    }
    <div class="totals">
      <span>Spend <strong>${money(totals.estimatedSpend)}</strong></span>
      <span>Slack <strong>${money(totals.slack)}</strong></span>
      <span>κ <strong>${totals.kappa != null ? Number(totals.kappa).toFixed(2) : '—'}</strong></span>
      ${
        nutrition
          ? `<span>Daily avg <strong>${kcal(nutrition.avgDailyKcal)}</strong></span>`
          : ''
      }
    </div>
    ${plan.notes ? `<p class="section-lede">${escapeHtml(plan.notes)}</p>` : ''}
  `;
}

els.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const meals = selectedMeals();
  if (!meals.length) {
    setStatus('Select at least one meal.', true);
    return;
  }
  if (!els.storeId.value) {
    setStatus('Pick a neighboring store.', true);
    return;
  }

  els.generateBtn.disabled = true;
  setStatus('Allocating meals…');
  try {
    const body = {
      budget: Number(els.budget.value),
      days: Number(els.days.value),
      meals,
      allergies: splitList(els.allergies.value),
      likes: splitList(els.likes.value),
      storeId: els.storeId.value,
      zip: els.zip.value.trim() || undefined,
      notes: els.notes.value.trim(),
      userId: USER_ID,
    };
    const data = await api('/api/plan', { method: 'POST', body: JSON.stringify(body) });
    renderPlan(data);
    setStatus('Plan ready.');
    await syncSessionContext();
    appendBubble(
      'assistant',
      `Plan locked into this chat session — ask for swaps and I’ll keep budget, store, and allergies in working memory.`,
    );
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    els.generateBtn.disabled = false;
  }
});

async function streamChat(session, content) {
  const res = await fetch(`/api/chat/sessions/${encodeURIComponent(session)}/messages/stream`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      userId: USER_ID,
      content,
      workingMemory: workingMemory(),
    }),
  });
  if (!res.ok || !res.body) {
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text };
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  const bubble = appendBubble('assistant', '');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let reply = '';
  let donePayload = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      const lines = part.split('\n');
      let event = 'message';
      let dataLine = '';
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      let data;
      try {
        data = JSON.parse(dataLine);
      } catch {
        continue;
      }
      if (event === 'token' && data.t) {
        reply += data.t;
        bubble.textContent = reply;
        els.chatLog.scrollTop = els.chatLog.scrollHeight;
      } else if (event === 'done') {
        donePayload = data;
      } else if (event === 'error') {
        throw new Error(data.error || 'stream failed');
      }
    }
  }
  if (donePayload?.reply) {
    bubble.textContent = donePayload.reply;
    if (donePayload.intent) {
      const tag = document.createElement('span');
      tag.className = 'intent-tag';
      tag.textContent = donePayload.intent;
      bubble.appendChild(document.createElement('br'));
      bubble.appendChild(tag);
    }
  } else if (!reply) {
    bubble.textContent = '(empty reply)';
  }
}

els.chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const content = els.chatInput.value.trim();
  if (!content) return;

  els.chatInput.value = '';
  appendBubble('user', content);
  els.chatForm.querySelector('button').disabled = true;

  try {
    const id = await ensureSession();
    try {
      await streamChat(id, content);
    } catch {
      const data = await api(`/api/chat/sessions/${encodeURIComponent(id)}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          userId: USER_ID,
          content,
          workingMemory: workingMemory(),
        }),
      });
      appendBubble('assistant', data.reply || '(empty reply)', {
        intent: data.intent,
      });
    }
  } catch (err) {
    appendBubble('assistant', `Sorry — ${err.message}`);
  } finally {
    els.chatForm.querySelector('button').disabled = false;
  }
});

els.reloadStores.addEventListener('click', () => loadStores());
els.zip.addEventListener('change', () => loadStores());

function renderWeekCard(week, box) {
  if (!week) {
    box.innerHTML = '<p class="status">No week card seeded yet.</p>';
    return;
  }
  const meals = (week.meals || [])
    .map(
      (m) => `<li>
        <span class="meal">${escapeHtml(m.day)} · ${escapeHtml(m.slot)}</span>
        <span>${escapeHtml(m.title)}</span>
      </li>`,
    )
    .join('');
  box.innerHTML = `
    <p><strong>${escapeHtml(week.label || week.id)}</strong> — ${escapeHtml(week.notes || '')}</p>
    <ul class="day-meals">${meals}</ul>
    <p class="mute">Open the full card for photos, quantities, and recipes.</p>
  `;
}

async function loadKustieWeek() {
  const box = document.getElementById('kustie-card');
  if (!box) return;
  try {
    const listed = await api('/api/weeks');
    const weeks = listed.weeks || [];
    if (els.weekSelect) {
      els.weekSelect.replaceChildren();
      const auto = document.createElement('option');
      auto.value = '';
      auto.textContent = 'Active week';
      els.weekSelect.appendChild(auto);
      for (const week of weeks) {
        const opt = document.createElement('option');
        opt.value = week.id;
        opt.textContent = week.label || week.id;
        els.weekSelect.appendChild(opt);
      }
      if (selectedWeekId) els.weekSelect.value = selectedWeekId;
    }
    let week = null;
    if (selectedWeekId) {
      try {
        week = (await api(`/api/weeks/${encodeURIComponent(selectedWeekId)}`)).week;
      } catch {
        week = null;
      }
    }
    if (!week) week = (await api('/api/weeks/current')).week;
    renderWeekCard(week, box);
  } catch (err) {
    box.innerHTML = `<p class="status error">${escapeHtml(err.message)}</p>`;
  }
}

if (els.weekSelect) {
  els.weekSelect.addEventListener('change', () => {
    selectedWeekId = els.weekSelect.value;
    if (selectedWeekId) localStorage.setItem('grolisto_week_id', selectedWeekId);
    else localStorage.removeItem('grolisto_week_id');
    loadKustieWeek();
  });
}

async function hydratePrefs() {
  try {
    const prefs = await api(`/api/prefs/${encodeURIComponent(USER_ID)}`);
    if (prefs.likes?.length && !els.likes.value.trim()) {
      els.likes.value = prefs.likes.join(', ');
    }
    if (prefs.allergies?.length && !els.allergies.value.trim()) {
      els.allergies.value = prefs.allergies.join(', ');
    }
  } catch {
    /* prefs optional before seed */
  }
}

function setAuthMode(mode) {
  authMode = mode;
  if (els.authModeLogin) els.authModeLogin.classList.toggle('active', mode === 'login');
  if (els.authModeSignup) els.authModeSignup.classList.toggle('active', mode === 'signup');
  if (els.authName) els.authName.hidden = mode !== 'signup';
}

if (els.authToggle && els.authDrawer) {
  els.authToggle.addEventListener('click', () => {
    els.authDrawer.hidden = !els.authDrawer.hidden;
  });
}
if (els.authModeLogin) els.authModeLogin.addEventListener('click', () => setAuthMode('login'));
if (els.authModeSignup) els.authModeSignup.addEventListener('click', () => setAuthMode('signup'));

if (els.authForm) {
  els.authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.authStatus.textContent = authMode === 'signup' ? 'Creating account…' : 'Signing in…';
    try {
      const path = authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const body = {
        email: els.authEmail.value.trim(),
        password: els.authPassword.value,
      };
      if (authMode === 'signup' && els.authName.value.trim()) body.name = els.authName.value.trim();
      const data = await api(path, { method: 'POST', body: JSON.stringify(body) });
      TOKEN = data.token;
      AUTH_USER = data.user;
      USER_ID = data.user.id;
      sessionId = null;
      localStorage.removeItem('grolisto_chat_session');
      persistAuth();
      renderAuthChrome();
      els.authStatus.textContent = 'Signed in.';
      els.authDrawer.hidden = true;
      await hydratePrefs();
      await ensureSession();
    } catch (err) {
      els.authStatus.textContent = err.message;
    }
  });
}

if (els.authLogout) {
  els.authLogout.addEventListener('click', () => {
    TOKEN = '';
    AUTH_USER = null;
    USER_ID = 'joe';
    sessionId = null;
    localStorage.removeItem('grolisto_chat_session');
    persistAuth();
    renderAuthChrome();
  });
}

async function restoreAuth() {
  if (!TOKEN) {
    renderAuthChrome();
    return;
  }
  try {
    const data = await api('/api/auth/me');
    AUTH_USER = data.user;
    USER_ID = data.user.id;
    persistAuth();
  } catch {
    TOKEN = '';
    AUTH_USER = null;
    persistAuth();
  }
  renderAuthChrome();
}

setAuthMode('login');
restoreAuth().then(() => {
  loadStores();
  loadKustieWeek();
  hydratePrefs();
  ensureSession()
    .then(() =>
      appendBubble(
        'assistant',
        AUTH_USER
          ? `Session ready as ${AUTH_USER.name || AUTH_USER.email}. Ask what to cook or generate a priced plan.`
          : 'Session ready as user joe. I know your staples + the active week card — ask what to cook or generate a priced plan.',
      ),
    )
    .catch((err) => appendBubble('assistant', `Could not start chat session: ${err.message}`));
});
