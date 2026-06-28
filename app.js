// ====== CONFIG ======
// If the frontend is served by the same Flask app, leave BACKEND = "".
// If you host the HTML on InfinityFree and run Flask elsewhere, set BACKEND
// to the full Flask URL, e.g. "https://your-flask-host.example.com".
const BACKEND = "";

let SESSION = null;
const $ = id => document.getElementById(id);
const fmtMB = b => (b / 1048576).toFixed(1) + " MB";

function showErr(el, msg) { el.textContent = msg; el.classList.remove('hidden'); }

// ====== LOGIN ======
$('loginBtn').onclick = async () => {
  const err = $('loginErr'); err.classList.add('hidden');
  const u = $('user').value.trim(), p = $('pass').value;
  if (!u || !p) return showErr(err, "Fill in username and password.");
  try {
    const r = await fetch(BACKEND + "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: u, password: p })
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || ("Login failed (" + r.status + ")"));
    SESSION = data.session;
    $('login').classList.add('hidden');
    $('dash').classList.remove('hidden');
    const today = new Date(), wk = new Date(Date.now() - 6 * 864e5);
    $('to').value = today.toISOString().slice(0, 10);
    $('from').value = wk.toISOString().slice(0, 10);
    loadData();
  } catch (e) { showErr(err, e.message); }
};

$('logoutBtn').onclick = async () => {
  try { await fetch(BACKEND + "/api/logout", { method: "POST", headers: { "X-Session": SESSION } }); } catch (e) {}
  location.reload();
};
$('refreshBtn').onclick = loadData;

const api = qs => fetch(BACKEND + "/api/datausage?" + qs, { headers: { "X-Session": SESSION } })
  .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || ("API error " + r.status)); return d; });

// ====== LOAD TOP APPS ======
let appChart = null;
async function loadData() {
  const err = $('dashErr'); err.classList.add('hidden');
  const from = $('from').value, to = $('to').value, n = +$('topN').value;
  try {
    const raw = await api(`fromDate=${from}&toDate=${to}&groupBy=application`);
    const apps = (Array.isArray(raw) ? raw : raw.value || [])
      .map(a => ({ name: a.application || a.name, wifi: +a.wifiBytes || 0, cell: +a.cellularBytes || 0 }))
      .map(a => ({ ...a, total: a.wifi + a.cell }))
      .sort((x, y) => y.total - x.total).slice(0, n);
    renderApps(apps);
    showAppView();
  } catch (e) { showErr(err, e.message); }
}

function renderApps(apps) {
  const tb = $('appTable').querySelector('tbody'); tb.innerHTML = "";
  apps.forEach((a, i) => {
    const tr = document.createElement('tr'); tr.className = "app-row";
    tr.innerHTML = `<td>${i + 1}</td><td>${a.name}</td><td>${fmtMB(a.total)}</td>
      <td class="net-wifi">${fmtMB(a.wifi)}</td><td class="net-cell">${fmtMB(a.cell)}</td>`;
    tr.onclick = () => drill(a.name);
    tb.appendChild(tr);
  });
  if (appChart) appChart.destroy();
  appChart = new Chart($('appChart'), {
    type: 'bar',
    data: {
      labels: apps.map(a => a.name), datasets: [
        { label: 'Wi-Fi', data: apps.map(a => a.wifi / 1048576), backgroundColor: '#38bdf8' },
        { label: 'Cellular', data: apps.map(a => a.cell / 1048576), backgroundColor: '#fbbf24' }]
    },
    options: {
      responsive: true, plugins: { legend: { labels: { color: '#94a3b8' } } },
      scales: {
        x: { stacked: true, ticks: { color: '#94a3b8' }, grid: { color: '#334155' } },
        y: { stacked: true, ticks: { color: '#94a3b8' }, grid: { color: '#334155' }, title: { display: true, text: 'MB', color: '#64748b' } }
      },
      onClick: (e, el) => { if (el.length) drill(apps[el[0].index].name); }
    }
  });
}

// ====== DRILLDOWN ======
async function drill(appName) {
  const err = $('dashErr'); err.classList.add('hidden');
  try {
    const raw = await api(`fromDate=${$('from').value}&toDate=${$('to').value}&application=${encodeURIComponent(appName)}&groupBy=device`);
    const rows = (Array.isArray(raw) ? raw : raw.value || [])
      .map(d => ({ who: d.deviceName || d.userName || d.device, wifi: +d.wifiBytes || 0, cell: +d.cellularBytes || 0 }))
      .map(d => ({ ...d, total: d.wifi + d.cell }))
      .sort((a, b) => b.total - a.total);
    $('drillApp').textContent = appName;
    const tb = $('drillTable').querySelector('tbody'); tb.innerHTML = "";
    rows.forEach(d => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${d.who}</td><td class="net-wifi">${fmtMB(d.wifi)}</td>
        <td class="net-cell">${fmtMB(d.cell)}</td><td>${fmtMB(d.total)}</td>`;
      tb.appendChild(tr);
    });
    showDrillView();
  } catch (e) { showErr(err, e.message); }
}

$('backBtn').onclick = showAppView;
function showAppView() { $('appView').classList.remove('hidden'); $('drillView').classList.add('hidden'); }
function showDrillView() { $('appView').classList.add('hidden'); $('drillView').classList.remove('hidden'); }
