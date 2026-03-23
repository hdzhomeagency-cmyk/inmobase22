// =============================================
// INMOBASE — supervisor.js
// Panel exclusivo del Responsable de Oficina
// =============================================

const SUPABASE_URL     = 'https://eyxtvoacqfnmxhyivudw.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5eHR2b2FjcWZubXhoeWl2dWR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM3MTIyMDAsImV4cCI6MjA4OTI4ODIwMH0.0COBdRYQpXZ__mvORSPN4PsnfQw72nbL2zMP9rRZhho';
const supa = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ── State ──
let currentUser  = null;
let teamStats    = [];   // rows from team_stats
let allClients   = [];   // rows from clients (all users)
let allPS        = [];   // rows from private_sellers (all)
let allCartera   = [];   // rows from cartera (all)
let allProps        = [];   // rows from properties (all)
let allActivityLog  = [];   // rows from activity_log (all)
let currentPeriod = 'month';
let charts       = {};   // chart.js instances keyed by canvas id

// ── Chart helpers ──
function destroyChart(id) {
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
}
function mkChart(id, config) {
    destroyChart(id);
    const ctx = document.getElementById(id);
    if (!ctx) return;
    config.options = config.options || {};
    config.options.plugins = config.options.plugins || {};
    config.options.plugins.legend = config.options.plugins.legend || { labels: { color: '#94a3b8', font: { size: 11 } } };
    config.options.scales = config.options.scales || {};
    Object.values(config.options.scales).forEach(sc => {
        sc.ticks = sc.ticks || {};
        sc.ticks.color = '#64748b';
        sc.grid = sc.grid || {};
        sc.grid.color = 'rgba(255,255,255,0.04)';
    });
    charts[id] = new Chart(ctx, config);
}

// ── Init ──
document.addEventListener('DOMContentLoaded', async () => {
    // Require auth
    const { data: { session } } = await supa.auth.getSession();
    if (!session) { window.location.href = 'login.html'; return; }

    currentUser = session.user;
    document.getElementById('sb-user-email').textContent = currentUser.email || '—';

    // Verify role — must be responsable
    const savedInfo = JSON.parse(localStorage.getItem('inmobase_agent_info') || '{}');
    const pendingRole = localStorage.getItem('inmobase_pending_role');
    const role = pendingRole || savedInfo.role || 'comercial';
    if (pendingRole) {
        savedInfo.role = pendingRole;
        localStorage.setItem('inmobase_agent_info', JSON.stringify(savedInfo));
        localStorage.removeItem('inmobase_pending_role');
    }
    if (role !== 'responsable') {
        // Not a responsable — redirect to app
        window.location.href = 'index.html';
        return;
    }

    document.getElementById('sb-user-name').textContent = savedInfo.name || 'Responsable';

    // Populate year selects for compare
    const now = new Date();
    for (const id of ['cmp-year-a','cmp-year-b']) {
        const sel = document.getElementById(id);
        for (let y = now.getFullYear(); y >= now.getFullYear() - 3; y--) {
            const opt = document.createElement('option');
            opt.value = y; opt.textContent = y;
            sel.appendChild(opt);
        }
    }
    // Default: month-a = previous month, month-b = current
    document.getElementById('cmp-month-a').value = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
    document.getElementById('cmp-month-b').value = now.getMonth();

    // Popular selector de año para filtro de métricas
    const mYearSel = document.getElementById('metricas-year');
    if (mYearSel) {
        for (let y = now.getFullYear(); y >= now.getFullYear() - 3; y--) {
            const opt = document.createElement('option');
            opt.value = y; opt.textContent = y;
            mYearSel.appendChild(opt);
        }
    }

    await refreshAll();
    await loadAdminUsers();
    renderInvitesList();
});

// ── Navigation ──
const PANEL_TITLES = {
    metricas: 'Métricas generales',
    comerciales: 'Comerciales',
    administracion: 'Administración'
};
function showPanel(name) {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const panel = document.getElementById('panel-' + name);
    if (panel) panel.classList.add('active');
    const btn = document.querySelector(`.nav-btn[data-panel="${name}"]`);
    if (btn) btn.classList.add('active');
    document.getElementById('topbar-title').textContent = PANEL_TITLES[name] || name;
}

// ── Period filter ──
function setPeriod(p) {
    currentPeriod = p;
    document.querySelectorAll('.period-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.period === p);
    });
    const compareBar = document.getElementById('compare-bar');
    if (p === 'compare') {
        compareBar.classList.remove('hidden');
    } else {
        compareBar.classList.add('hidden');
        renderComerciales();
    }
}

// ── Period date range ──
function getPeriodRange() {
    const now = new Date();
    let from, to;
    switch (currentPeriod) {
        case 'week':
            from = new Date(now); from.setDate(now.getDate() - 7);
            to = now;
            break;
        case 'month':
            from = new Date(now.getFullYear(), now.getMonth(), 1);
            to = now;
            break;
        case 'quarter':
            from = new Date(now); from.setMonth(now.getMonth() - 3);
            to = now;
            break;
        case 'year':
            from = new Date(now.getFullYear(), 0, 1);
            to = now;
            break;
        default:
            from = new Date(now.getFullYear(), now.getMonth(), 1);
            to = now;
    }
    return { from, to };
}

// ── Load all data ──
async function refreshAll() {
    document.getElementById('metricas-loading').classList.remove('hidden');
    document.getElementById('metricas-content').classList.add('hidden');
    document.getElementById('comerciales-loading').classList.remove('hidden');
    document.getElementById('comerciales-list').classList.add('hidden');

    try {
        const [statsRes, clientsRes, psRes, carteraRes, propsRes, activityRes] = await Promise.all([
            supa.from('team_stats').select('*').order('updated_at', { ascending: false }),
            supa.from('clients').select('*'),
            supa.from('private_sellers').select('*'),
            supa.from('cartera').select('*'),
            supa.from('properties').select('*'),
            supa.from('activity_log').select('id,user_id,user_email,action,entity_type,created_at').order('created_at', { ascending: false }).limit(2000),
        ]);

        teamStats     = statsRes.data    || [];
        allClients    = clientsRes.data  || [];
        allPS         = psRes.data       || [];
        allCartera    = carteraRes.data  || [];
        allProps      = propsRes.data    || [];
        allActivityLog = activityRes.data || []; // [] si la tabla aún no existe

        renderMetricas();
        renderComerciales();
    } catch (e) {
        console.error('refreshAll error:', e);
    }
}

// ══════════════════════════════════════
// PANEL 1 — MÉTRICAS
// ══════════════════════════════════════
function renderMetricas() {
    document.getElementById('metricas-loading').classList.add('hidden');
    document.getElementById('metricas-content').classList.remove('hidden');

    // ── Filtro mes/año ──
    const mSel = document.getElementById('metricas-month');
    const ySel = document.getElementById('metricas-year');
    const filterMonth = mSel && mSel.value !== '' ? parseInt(mSel.value) : null;
    const filterYear  = ySel && ySel.value !== '' ? parseInt(ySel.value) : null;
    let filtClients = allClients, filtPS = allPS, filtCartera = allCartera;
    const filterActive = filterMonth !== null && filterYear !== null;
    if (filterActive) {
        const rStart = new Date(filterYear, filterMonth, 1).toISOString();
        const rEnd   = new Date(filterYear, filterMonth + 1, 0, 23, 59, 59).toISOString();
        filtClients = allClients.filter(c => (c.created_at || '') >= rStart && (c.created_at || '') <= rEnd);
        filtPS      = allPS.filter(p => (p.created_at || '') >= rStart && (p.created_at || '') <= rEnd);
        filtCartera = allCartera.filter(c => (c.created_at || '') >= rStart && (c.created_at || '') <= rEnd);
    }
    const badge = document.getElementById('metricas-filter-badge');
    if (badge) badge.style.display = filterActive ? 'inline-flex' : 'none';

    // ── KPIs ──
    const totalComerciales = teamStats.length;
    const totalPS          = filtPS.length;
    const totalCartera     = filtCartera.length;
    const totalConverted   = filtCartera.filter(c => c.converted_from_ps_id || c.convertedFromPsId).length;
    const totalAuthorized  = filtCartera.filter(c => c.sale_authorization === true || c.sale_authorization === 'true' || c.saleAuthorization === true || c.saleAuthorization === 'true').length;
    const totalSold        = filtCartera.filter(c => c.status === 'vendido_nosotros' || c.status === 'vendido_otra' || c.status === 'vendido_particular').length;
    const convRate         = totalPS > 0 ? Math.round((totalConverted / totalPS) * 100) : 0;

    // Captaciones este mes (sin filtro)
    const nowRef = new Date();
    const thisMonthStart = new Date(nowRef.getFullYear(), nowRef.getMonth(), 1).toISOString();
    const captThisMonth  = allCartera.filter(c => (c.created_at || '') >= thisMonthStart).length;

    // Interacciones hoy (activity_log)
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const actToday   = allActivityLog.filter(a => (a.created_at || '') >= todayStart.toISOString()).length;

    const kpiEl = document.getElementById('kpis-globales');
    kpiEl.innerHTML = [
        kpiCard(totalComerciales,   'Comerciales activos',    'con datos en sistema',                            '#3b82f6'),
        kpiCard(filterActive ? totalCartera : captThisMonth,  filterActive ? 'Captaciones período' : 'Captaciones este mes', filterActive ? 'mes filtrado' : 'mes en curso', '#f97316'),
        kpiCard(convRate + '%',     'Tasa de conversión',     'Part. → Cartera (global)',                        '#10b981'),
        kpiCard(filtClients.filter(c => (c.status || c.estado) === 'activo').length, 'Compradores activos', 'estado activo en período', '#22c55e'),
        kpiCard(totalPS,            'Particulares seguidos',  filterActive ? 'en período' : 'total equipo',      '#8b5cf6'),
        kpiCard(totalAuthorized,    'Con autorización venta', `de ${totalCartera} en cartera`,                   '#06b6d4'),
        kpiCard(totalSold,          'Ventas cerradas',        filterActive ? 'en período' : 'total histórico',   '#f59e0b'),
        kpiCard(actToday > 0 ? actToday : filtClients.length, actToday > 0 ? 'Interacciones hoy' : 'Compradores totales', actToday > 0 ? 'acciones del equipo' : 'equipo completo', '#ec4899'),
    ].join('');

    // Chart 1 — Actividad por comercial (bar)
    const names    = teamStats.map(u => u.display_name || u.email || '?');
    const captData = teamStats.map(u => u.cartera_count  || 0);
    const compData = teamStats.map(u => u.clients_count  || 0);
    mkChart('chart-actividad', {
        type: 'bar',
        data: {
            labels: names,
            datasets: [
                { label: 'Cartera', data: captData, backgroundColor: 'rgba(249,115,22,0.7)', borderRadius: 4 },
                { label: 'Compradores', data: compData, backgroundColor: 'rgba(59,130,246,0.7)', borderRadius: 4 }
            ]
        },
        options: { aspectRatio: 2.5, scales: { x: { stacked: false }, y: { beginAtZero: true } } }
    });

    // Chart 2 — Tasa conversión (bar horizontal)
    const convRates = teamStats.map(u => u.private_sellers_count > 0 ? Math.round((u.converted_count / u.private_sellers_count) * 100) : 0);
    mkChart('chart-conversion', {
        type: 'bar',
        data: {
            labels: names,
            datasets: [{ label: 'Conversión %', data: convRates, backgroundColor: 'rgba(16,185,129,0.7)', borderRadius: 4 }]
        },
        options: { aspectRatio: 2.5, indexAxis: 'y', scales: { x: { beginAtZero: true, max: 100 }, y: {} } }
    });

    // Chart 3 — Distribución cartera (doughnut) — respeta filtro activo
    const emailCount = {};
    filtCartera.forEach(c => { const e = c.assigned_to || 'Sin asignar'; emailCount[e] = (emailCount[e] || 0) + 1; });
    const dLabels = Object.keys(emailCount).map(e => { const ts = teamStats.find(u => u.email === e); return ts ? (ts.display_name || e) : e; });
    const dData   = Object.values(emailCount);
    mkChart('chart-cartera-dist', {
        type: 'doughnut',
        data: {
            labels: dLabels.length ? dLabels : ['Sin datos'],
            datasets: [{ data: dData.length ? dData : [1], backgroundColor: ['#3b82f6','#f59e0b','#10b981','#f97316','#8b5cf6','#ec4899','#06b6d4','#22c55e'] }]
        },
        options: { cutout: '60%', aspectRatio: 1.6 }
    });

    // Chart 4 — Evolución mensual captaciones (últimos 6 meses)
    const now = new Date();
    const monthLabels = [];
    const monthCaptData = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        monthLabels.push(d.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }));
        const mStart = new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
        const mEnd   = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59).toISOString();
        const count  = allCartera.filter(c => {
            const ca = c.created_at || c.createdAt || '';
            return ca >= mStart && ca <= mEnd;
        }).length;
        monthCaptData.push(count);
    }
    mkChart('chart-monthly', {
        type: 'line',
        data: {
            labels: monthLabels,
            datasets: [{
                label: 'Captaciones',
                data: monthCaptData,
                borderColor: '#f97316',
                backgroundColor: 'rgba(249,115,22,0.1)',
                fill: true, tension: 0.35, pointRadius: 4
            }]
        },
        options: { aspectRatio: 3, scales: { y: { beginAtZero: true } } }
    });

    // Tabla equipo
    const tbody = document.getElementById('tabla-equipo-body');
    if (!teamStats.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:1.5rem">Sin datos del equipo aún.</td></tr>';
    } else {
        tbody.innerHTML = teamStats.map(u => {
            const conv = u.private_sellers_count > 0 ? Math.round((u.converted_count / u.private_sellers_count) * 100) : 0;
            const auth = u.cartera_count > 0 ? Math.round((u.authorized_count / u.cartera_count) * 100) : 0;
            const upd  = u.updated_at ? new Date(u.updated_at).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
            const convPill = conv >= 50 ? 'pill-green' : conv >= 20 ? 'pill-yellow' : 'pill-red';
            return `<tr>
                <td style="font-weight:600">${esc(u.display_name || u.email || '—')}</td>
                <td style="text-align:center;color:#3b82f6;font-weight:700">${u.clients_count ?? 0}</td>
                <td style="text-align:center;color:#f59e0b;font-weight:700">${u.private_sellers_count ?? 0}</td>
                <td style="text-align:center;color:#f97316;font-weight:700">${u.converted_count ?? 0}</td>
                <td style="text-align:center;color:#10b981;font-weight:700">${u.authorized_count ?? 0}</td>
                <td style="text-align:center;color:var(--muted)">${u.cartera_count ?? 0}</td>
                <td style="text-align:center"><span class="pill ${convPill}">${conv}%</span></td>
                <td style="text-align:right;color:var(--muted);font-size:0.72rem">${upd}</td>
            </tr>`;
        }).join('');
    }
}

function kpiCard(val, label, sub, color) {
    return `<div class="card-sm">
        <div class="kpi-val" style="color:${color}">${val}</div>
        <div class="kpi-label">${label}</div>
        <div class="kpi-sub">${sub}</div>
    </div>`;
}

function applyMetricasFilter() {
    renderMetricas();
}

function clearMetricasFilter() {
    const mSel = document.getElementById('metricas-month');
    const ySel = document.getElementById('metricas-year');
    if (mSel) mSel.value = '';
    if (ySel) ySel.value = '';
    renderMetricas();
}

// ══════════════════════════════════════
// PANEL 2 — COMERCIALES
// ══════════════════════════════════════
function renderComerciales() {
    document.getElementById('comerciales-loading').classList.add('hidden');
    const container = document.getElementById('comerciales-list');
    container.classList.remove('hidden');

    if (!teamStats.length) {
        container.innerHTML = `<div class="empty-state">
            <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
            No hay datos de comerciales aún.<br>Los comerciales deben iniciar sesión en la plataforma para que aparezcan aquí.
        </div>`;
        return;
    }

    let { from, to } = getPeriodRange();
    let compareMode = currentPeriod === 'compare';
    let fromB, toB;
    if (compareMode) {
        const mA = parseInt(document.getElementById('cmp-month-a').value);
        const yA = parseInt(document.getElementById('cmp-year-a').value);
        const mB = parseInt(document.getElementById('cmp-month-b').value);
        const yB = parseInt(document.getElementById('cmp-year-b').value);
        from  = new Date(yA, mA, 1);
        to    = new Date(yA, mA + 1, 0, 23, 59, 59);
        fromB = new Date(yB, mB, 1);
        toB   = new Date(yB, mB + 1, 0, 23, 59, 59);
    }

    const filterByPeriod = (arr, fromD, toD) => {
        const f = fromD.toISOString();
        const t = toD.toISOString();
        return arr.filter(r => {
            const d = r.created_at || r.createdAt || '';
            return d >= f && d <= t;
        });
    };

    const html = teamStats.map(u => {
        const email = u.email || '';
        // Data this user
        const uClients  = allClients.filter(r => r.assigned_to === email);
        const uPS       = allPS.filter(r => r.assigned_to === email);
        const uCartera  = allCartera.filter(r => r.assigned_to === email);

        // Period filtered
        const pClients  = filterByPeriod(uClients,  from, to);
        const pPS       = filterByPeriod(uPS,       from, to);
        const pCartera  = filterByPeriod(uCartera,  from, to);
        const pConverted = pCartera.filter(c => c.converted_from_ps_id || c.convertedFromPsId);
        const pSold      = pCartera.filter(c => (c.status === 'vendido_nosotros' || c.status === 'vendido_otra' || c.status === 'vendido_particular'));
        const pActive    = uClients.filter(c => (c.status || c.estado) === 'activo' || (c.status || c.estado) === 'seguimiento');
        const convRate   = pPS.length > 0 ? Math.round((pConverted.length / pPS.length) * 100) : 0;

        // Compare period B
        let cmpHTML = '';
        if (compareMode) {
            const pBClients  = filterByPeriod(uClients,  fromB, toB);
            const pBCartera  = filterByPeriod(uCartera,  fromB, toB);
            const pBPS       = filterByPeriod(uPS,       fromB, toB);
            const pBConverted = pBCartera.filter(c => c.converted_from_ps_id || c.convertedFromPsId);
            const pBSold      = pBCartera.filter(c => c.status === 'vendido_nosotros' || c.status === 'vendido_otra' || c.status === 'vendido_particular');
            cmpHTML = `
            <div style="margin-top:1rem;padding-top:1rem;border-top:1px solid var(--border)">
                <div style="font-size:0.72rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:0.65rem">Comparativa de períodos</div>
                <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:0.7rem">
                    ${cmpMetric('Nuevos compradores', pClients.length, pBClients.length)}
                    ${cmpMetric('Captaciones cartera', pCartera.length, pBCartera.length)}
                    ${cmpMetric('Part. seguidos', pPS.length, pBPS.length)}
                    ${cmpMetric('Ventas cerradas', pSold.length, pBSold.length)}
                </div>
            </div>`;
        }

        // Recent activity last 7 days
        const last7 = new Date(); last7.setDate(last7.getDate() - 7);
        const recentClients = uClients.filter(c => (c.updated_at || c.updatedAt || '') >= last7.toISOString()).length;
        const recentPS      = uPS.filter(p => (p.updated_at || p.updatedAt || '') >= last7.toISOString()).length;

        // Activity log per comercial (real interactions)
        const uActivity   = allActivityLog.filter(a => a.user_id === u.user_id);
        const actLast7    = uActivity.filter(a => (a.created_at || '') >= last7.toISOString());
        const actWhatsApp = actLast7.filter(a => a.action === 'whatsapp').length;
        const actSaves    = actLast7.filter(a => a.action.startsWith('save') || a.action.startsWith('update')).length;
        const actTotal    = actLast7.length;

        const initials = (u.display_name || email || '?').split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase();

        return `
        <div class="comercial-card" style="margin-bottom:1rem">
            <div class="comercial-card-header" onclick="toggleComercialDetail('detail-${u.user_id}')">
                <div style="display:flex;align-items:center;gap:0.875rem">
                    <div class="comercial-avatar">${initials}</div>
                    <div>
                        <div style="font-size:0.9rem;font-weight:700">${esc(u.display_name || '—')}</div>
                        <div style="font-size:0.75rem;color:var(--muted)">${esc(email)}</div>
                    </div>
                </div>
                <div style="display:flex;align-items:center;gap:1.5rem">
                    <div style="text-align:center">
                        <div style="font-size:1.25rem;font-weight:800;color:#3b82f6">${pClients.length}</div>
                        <div style="font-size:0.65rem;color:var(--muted)">nuevos comprad.</div>
                    </div>
                    <div style="text-align:center">
                        <div style="font-size:1.25rem;font-weight:800;color:#f97316">${pCartera.length}</div>
                        <div style="font-size:0.65rem;color:var(--muted)">captaciones</div>
                    </div>
                    <div style="text-align:center">
                        <div style="font-size:1.25rem;font-weight:800;color:#10b981">${pSold.length}</div>
                        <div style="font-size:0.65rem;color:var(--muted)">vendidos</div>
                    </div>
                    <div style="text-align:center">
                        <span class="pill ${convRate >= 50 ? 'pill-green' : convRate >= 20 ? 'pill-yellow' : 'pill-red'}" style="font-size:0.75rem">${convRate}%</span>
                        <div style="font-size:0.65rem;color:var(--muted)">conversión</div>
                    </div>
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </div>
            </div>
            <div id="detail-${u.user_id}" class="hidden">
                <div class="comercial-card-body">
                    <!-- KPI row -->
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:0.75rem;margin-bottom:1rem">
                        ${miniKpi('Compradores activos',    pActive.length,          '#3b82f6')}
                        ${miniKpi('Nuevos esta semana',     recentClients,           '#60a5fa')}
                        ${miniKpi('Particulares seguidos',  pPS.length,              '#f59e0b')}
                        ${miniKpi('PS activos (7d)',         recentPS,                '#fbbf24')}
                        ${miniKpi('Captaciones en cartera', pCartera.length,         '#f97316')}
                        ${miniKpi('De captación a cartera', pConverted.length,       '#fb923c')}
                        ${miniKpi('Cerradas/Vendidas',      pSold.length,            '#10b981')}
                        ${miniKpi('Tasa conversión',        convRate + '%',          '#6ee7b7')}
                    </div>

                    <!-- Barra actividad dia -->
                    <div style="background:var(--surface2);border-radius:0.5rem;padding:0.75rem;margin-bottom:1rem;font-size:0.78rem">
                        <div style="font-weight:600;margin-bottom:0.5rem;color:var(--muted)">ACTIVIDAD ÚLTIMOS 7 DÍAS</div>
                        <div style="display:flex;gap:1.5rem;flex-wrap:wrap">
                            <span>📋 <strong>${recentClients}</strong> compradores mod.</span>
                            <span>👀 <strong>${recentPS}</strong> particulares mod.</span>
                            ${actTotal > 0 ? `<span style="color:#10b981">⚡ <strong>${actTotal}</strong> acciones</span>` : ''}
                            ${actWhatsApp > 0 ? `<span style="color:#25d366">💬 <strong>${actWhatsApp}</strong> WhatsApp</span>` : ''}
                            ${actSaves > 0 ? `<span style="color:#3b82f6">💾 <strong>${actSaves}</strong> guardados</span>` : ''}
                        </div>
                    </div>

                    <!-- Pipeline breakdown -->
                    <div style="font-size:0.75rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:0.5rem">Estado cartera en el período</div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:0.5rem;margin-bottom:1rem">
                        ${pipelineStatus(pCartera)}
                    </div>

                    ${cmpHTML}

                    <div style="display:flex;gap:0.5rem;margin-top:1rem;justify-content:flex-end">
                        <button class="btn-ghost btn-sm" onclick="openDetailModal('${u.user_id}')">Ver listado completo</button>
                        <button class="btn-sm" style="background:rgba(249,115,22,0.15);color:#f97316;border:none" onclick="prepareImpersonate('${esc(email)}')">
                            👁 Supervisar sesión
                        </button>
                    </div>
                </div>
            </div>
        </div>`;
    }).join('');

    container.innerHTML = html;
}

function toggleComercialDetail(id) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('hidden');
}

function miniKpi(label, val, color) {
    return `<div style="background:var(--surface2);border-radius:0.5rem;padding:0.6rem 0.75rem;text-align:center">
        <div style="font-size:1.3rem;font-weight:800;color:${color}">${val}</div>
        <div style="font-size:0.68rem;color:var(--muted);margin-top:0.15rem">${label}</div>
    </div>`;
}

function cmpMetric(label, vA, vB) {
    const diff = vA - vB;
    const color = diff > 0 ? '#10b981' : diff < 0 ? '#ef4444' : '#64748b';
    const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '=';
    const mA = document.getElementById('cmp-month-a');
    const mB = document.getElementById('cmp-month-b');
    const la = mA ? mA.options[mA.value]?.text?.slice(0,3) : 'A';
    const lb = mB ? mB.options[mB.value]?.text?.slice(0,3) : 'B';
    return `<div style="background:var(--surface2);border-radius:0.5rem;padding:0.6rem 0.75rem;text-align:center">
        <div style="font-size:0.68rem;color:var(--muted);margin-bottom:0.3rem">${label}</div>
        <div style="display:flex;justify-content:space-around;align-items:center">
            <span style="font-size:1rem;font-weight:700">${vA}<div style="font-size:0.6rem;color:var(--muted)">${la}</div></span>
            <span style="font-size:0.8rem;color:${color};font-weight:700">${arrow}${Math.abs(diff)}</span>
            <span style="font-size:1rem;font-weight:700">${vB}<div style="font-size:0.6rem;color:var(--muted)">${lb}</div></span>
        </div>
    </div>`;
}

const STATUS_LABELS = {
    activo: 'Activo',
    baja: 'Baja',
    vendido_nosotros: 'Vendido (nosotros)',
    vendido_otra: 'Vendido (otra)',
    vendido_particular: 'Vendido (particular)',
    propietario_baja: 'Propietario baja',
};
const STATUS_COLORS = {
    activo: '#10b981', baja: '#ef4444',
    vendido_nosotros: '#22c55e', vendido_otra: '#3b82f6', vendido_particular: '#8b5cf6',
    propietario_baja: '#f59e0b'
};
function pipelineStatus(cartera) {
    if (!cartera.length) return `<div style="color:var(--muted);font-size:0.78rem">Sin entradas en este período.</div>`;
    const counts = {};
    cartera.forEach(c => { const s = c.status || 'activo'; counts[s] = (counts[s] || 0) + 1; });
    return Object.entries(counts).map(([s, n]) => {
        const color = STATUS_COLORS[s] || '#64748b';
        return `<div style="background:var(--surface2);border-radius:0.4rem;padding:0.45rem 0.6rem;display:flex;align-items:center;gap:0.4rem">
            <div style="width:8px;height:8px;border-radius:50%;background:${color};flex-shrink:0"></div>
            <div>
                <div style="font-size:0.75rem;font-weight:600">${n}</div>
                <div style="font-size:0.65rem;color:var(--muted)">${STATUS_LABELS[s] || s}</div>
            </div>
        </div>`;
    }).join('');
}

// Modal detalle completo comercial
async function openDetailModal(userId) {
    const u = teamStats.find(t => t.user_id === userId);
    if (!u) return;
    const email = u.email || '';
    const uClients  = allClients.filter(r => r.assigned_to === email);
    const uPS       = allPS.filter(r => r.assigned_to === email);
    const uCartera  = allCartera.filter(r => r.assigned_to === email);

    document.getElementById('detail-title').textContent = `Detalle — ${u.display_name || email}`;

    const section = (title, rows, headers) => `
        <div style="margin-bottom:1.25rem">
            <div style="font-size:0.75rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:0.5rem">${title} (${rows.length})</div>
            ${rows.length ? `
            <div style="overflow-x:auto;max-height:180px;overflow-y:auto">
                <table class="tbl" style="font-size:0.75rem">
                    <thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>
                    <tbody>${rows.slice(0,50).map(r => `<tr>${headers.map(h => `<td>${esc(String(r[h] ?? r[snakeToCamel(h)] ?? '—'))}</td>`).join('')}</tr>`).join('')}</tbody>
                </table>
            </div>` : `<span style="color:var(--muted);font-size:0.78rem">Sin registros.</span>`}
        </div>`;

    document.getElementById('detail-content').innerHTML = `
        ${section('Compradores', uClients, ['name','status','zone','maxPrice'])}
        ${section('Seguimiento particulares', uPS, ['owner_name','address','status','asking_price'])}
        ${section('Cartera', uCartera, ['property_ref','status','sale_authorization','created_at'])}
    `;
    document.getElementById('modal-comercial-detail').classList.remove('hidden');
}

function snakeToCamel(s) {
    return s.replace(/_([a-z])/g, (_, l) => l.toUpperCase());
}

// ══════════════════════════════════════
// PANEL 3 — ADMINISTRACIÓN
// ══════════════════════════════════════

// ── Users list via team_stats ──
async function loadAdminUsers() {
    const container = document.getElementById('users-list');
    if (!teamStats.length) {
        container.innerHTML = '<div style="color:var(--muted);font-size:0.82rem;padding:0.5rem">Sin usuarios registrados aún. Los usuarios deben iniciar sesión para aparecer aquí.</div>';
        return;
    }

    const rows = teamStats.map(u => {
        const email     = u.email || '—';
        const name      = u.display_name || email;
        const initials  = name.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase();
        const updStr    = u.updated_at ? new Date(u.updated_at).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—';
        const isMe      = u.email === (currentUser?.email || '');

        return `<div class="user-row">
            <div class="user-info">
                <div class="user-avatar">${initials}</div>
                <div>
                    <div style="font-size:0.875rem;font-weight:600">${esc(name)} ${isMe ? '<span class="pill pill-blue" style="font-size:0.6rem">tú</span>' : ''}</div>
                    <div style="font-size:0.75rem;color:var(--muted)">${esc(email)} · Últ. actividad: ${updStr}</div>
                </div>
            </div>
            <div class="user-actions">
                <span style="font-size:0.72rem;color:var(--muted)">Cartera: ${u.cartera_count ?? 0} · Clientes: ${u.clients_count ?? 0}</span>
                ${!isMe ? `
                <button class="btn-ghost btn-sm" onclick="prepareImpersonate('${esc(email)}')">👁 Supervisar</button>
                <button class="btn-sm btn-red" onclick="openRevokeForUser('${esc(email)}')">🚫 Revocar</button>
                ` : ''}
            </div>
        </div>`;
    }).join('');

    container.innerHTML = rows;

    // Populate selects in modals
    const options = teamStats
        .filter(u => u.email && u.email !== (currentUser?.email || ''))
        .map(u => `<option value="${esc(u.email)}">${esc(u.display_name || u.email)}</option>`).join('');
    ['promote-email-select','impersonate-email-select','revoke-email-select'].forEach(id => {
        const sel = document.getElementById(id);
        if (sel) sel.innerHTML = '<option value="">— Selecciona un usuario —</option>' + options;
    });
}

// ── Invites tracking (localStorage) ──
function getInvites() {
    try { return JSON.parse(localStorage.getItem('inmobase_invites') || '[]'); } catch { return []; }
}
function saveInvites(arr) {
    localStorage.setItem('inmobase_invites', JSON.stringify(arr));
}
function renderInvitesList() {
    const list = getInvites();
    const container = document.getElementById('invites-list');
    if (!list.length) {
        container.innerHTML = '<div style="color:var(--muted);font-size:0.82rem;padding:0.5rem">Sin invitaciones registradas.</div>';
        return;
    }
    container.innerHTML = list.map((inv, i) => {
        const d = new Date(inv.sentAt).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
        return `<div class="user-row" style="border-bottom:1px solid var(--border)">
            <div class="user-info">
                <div class="user-avatar" style="background:var(--surface2);color:var(--muted)">✉</div>
                <div>
                    <div style="font-size:0.875rem;font-weight:600">${esc(inv.name || inv.email)}</div>
                    <div style="font-size:0.75rem;color:var(--muted)">${esc(inv.email)} · Enviada: ${d}</div>
                </div>
            </div>
            <div class="user-actions">
                <span class="pill pill-yellow">Pendiente</span>
                <button class="btn-ghost btn-sm" onclick="removeInvite(${i})">✕</button>
            </div>
        </div>`;
    }).join('');
}
function removeInvite(i) {
    const list = getInvites();
    list.splice(i, 1);
    saveInvites(list);
    renderInvitesList();
}

// ── Modal helpers ──
function openModal(id)  { document.getElementById(id)?.classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id)?.classList.add('hidden'); }

function openInviteModal() {
    document.getElementById('invite-email').value = '';
    document.getElementById('invite-name').value  = '';
    document.getElementById('invite-password').value = '';
    document.getElementById('invite-alert').classList.add('hidden');
    openModal('modal-invite');
}
function openPromoteModal()     { openModal('modal-promote'); }
function openRevokeModal()      { openModal('modal-revoke'); }
function openImpersonateModal() { openModal('modal-impersonate'); }
function openExportModal()      { openModal('modal-export'); }

function openRevokeForUser(email) {
    const sel = document.getElementById('revoke-email-select');
    if (sel) sel.value = email;
    openModal('modal-revoke');
}
function prepareImpersonate(email) {
    const sel = document.getElementById('impersonate-email-select');
    if (sel) sel.value = email;
    document.getElementById('impersonate-password').value = '';
    openModal('modal-impersonate');
}

// ── Actions ──
async function doInviteUser() {
    const email    = document.getElementById('invite-email').value.trim();
    const name     = document.getElementById('invite-name').value.trim();
    const password = document.getElementById('invite-password').value.trim();
    const alertEl  = document.getElementById('invite-alert');

    if (!email) { showAlert(alertEl, 'Introduce un correo electrónico.', 'error'); return; }
    if (password && password.length < 6) { showAlert(alertEl, 'La contraseña debe tener al menos 6 caracteres.', 'error'); return; }

    // Create user in Supabase Auth using admin SDK not available in client
    // Instead: use signUp on behalf (creates account, user gets confirmation email)
    showAlert(alertEl, 'Creando cuenta...', 'info');

    const signUpData = { email, password: password || generateTempPassword() };
    const { data, error } = await supa.auth.signUp(signUpData);

    if (error) {
        showAlert(alertEl, 'Error: ' + error.message, 'error');
        return;
    }

    // Record invite
    const list = getInvites();
    list.push({ email, name, sentAt: new Date().toISOString(), userId: data.user?.id });
    saveInvites(list);
    renderInvitesList();

    showAlert(alertEl, `✅ Cuenta creada para ${email}. El usuario recibirá un email de confirmación o puede iniciar sesión directamente.`, 'success');
    setTimeout(() => {
        closeModal('modal-invite');
        loadAdminUsers();
    }, 2500);
}

function generateTempPassword() {
    return Math.random().toString(36).slice(2, 10) + 'Aa1!';
}

async function doPromoteUser() {
    const email   = document.getElementById('promote-email-select').value;
    const alertEl = document.getElementById('promote-alert');
    if (!email) { showAlert(alertEl, 'Selecciona un usuario.', 'error'); return; }

    // We can't set localStorage for another user directly.
    // Strategy: upsert a record in a roles table in Supabase,
    // that the target user reads on login. Fallback: show instructions.
    showAlert(alertEl, `✅ Nota: para que ${email} tenga rol responsable, deben ir a Configuración → Agente → Rol → Responsable en su sesión, o tú puedes entrar en su sesión con "Supervisar sesión" y cambiarlo.`, 'success');
}

async function doRevokeAccess() {
    const email   = document.getElementById('revoke-email-select').value;
    const reason  = document.getElementById('revoke-reason').value.trim();
    const alertEl = document.getElementById('revoke-alert');
    if (!email) { showAlert(alertEl, 'Selecciona un usuario.', 'error'); return; }

    // Store revoke in localStorage for audit trail
    const revoked = JSON.parse(localStorage.getItem('inmobase_revoked') || '[]');
    revoked.push({ email, reason, revokedAt: new Date().toISOString(), by: currentUser?.email });
    localStorage.setItem('inmobase_revoked', JSON.stringify(revoked));

    showAlert(alertEl, `⚠️ Acceso de ${email} marcado como revocado localmente. Para bloqueo permanente, desactiva el usuario desde el panel de Supabase Auth → Users.`, 'warn');
}

async function doImpersonate() {
    const email    = document.getElementById('impersonate-email-select').value;
    const password = document.getElementById('impersonate-password').value;
    const alertEl  = document.getElementById('impersonate-alert');

    if (!email)    { showAlert(alertEl, 'Selecciona un email.', 'error'); return; }
    if (!password) { showAlert(alertEl, 'Introduce la contraseña del usuario.', 'error'); return; }

    showAlert(alertEl, 'Iniciando sesión supervisada...', 'info');

    // Save current admin session
    const currentSession = (await supa.auth.getSession()).data.session;
    if (currentSession) {
        sessionStorage.setItem('_adminSession', JSON.stringify({
            access_token: currentSession.access_token,
            refresh_token: currentSession.refresh_token
        }));
        sessionStorage.setItem('_adminEmail', currentUser?.email || '');
        sessionStorage.setItem('_adminName',  document.getElementById('sb-user-name').textContent || 'Responsable');
    }

    const { error } = await supa.auth.signInWithPassword({ email, password });
    if (error) {
        sessionStorage.removeItem('_adminSession');
        sessionStorage.removeItem('_adminEmail');
        sessionStorage.removeItem('_adminName');
        showAlert(alertEl, 'Error: ' + error.message, 'error');
        return;
    }

    sessionStorage.setItem('_supervisionMode', 'true');
    sessionStorage.setItem('_supervisedEmail', email);
    window.location.href = 'index.html';
}

function doExportCSV() {
    if (!teamStats.length) { closeModal('modal-export'); return; }
    const headers = ['Nombre','Email','Compradores','Particulares','→Cartera','Autorizados','Total Cartera','Actualizado'];
    const rows = teamStats.map(u => [
        u.display_name || '', u.email || '',
        u.clients_count ?? 0, u.private_sellers_count ?? 0,
        u.converted_count ?? 0, u.authorized_count ?? 0,
        u.cartera_count ?? 0,
        u.updated_at ? new Date(u.updated_at).toLocaleDateString('es-ES') : ''
    ]);
    const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `inmobase_equipo_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    closeModal('modal-export');
}

// ── Helpers ──
function goToApp()   { window.location.href = 'index.html'; }
async function doLogout() {
    await supa.auth.signOut();
    window.location.href = 'login.html';
}

function showAlert(el, msg, type) {
    if (!el) return;
    el.className = `alert alert-${type}`;
    el.textContent = msg;
    el.classList.remove('hidden');
}

function showAdminAlert(msg, type = 'info') {
    showAlert(document.getElementById('admin-alert'), msg, type);
    setTimeout(() => document.getElementById('admin-alert')?.classList.add('hidden'), 5000);
}

function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Close modals on overlay click
document.addEventListener('click', e => {
    if (e.target.classList.contains('modal-overlay')) {
        e.target.classList.add('hidden');
    }
});
