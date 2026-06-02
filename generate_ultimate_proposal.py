import json

html_template = """<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Rivelis Pro Max - 19 Vistas Completas</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Outfit:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
  <script src="https://unpkg.com/lucide@latest"></script>
  <style>
    :root {
      --bg-sidebar: #07101A; --bg-main: #F2F5F8; --bg-card: #FFFFFF;
      --border: #E2E8F0; --text-primary: #0F172A; --text-secondary: #475569; --text-muted: #94A3B8;
      --accent-teal: #0D9488; --accent-blue: #2563EB; --accent-purple: #7C3AED;
      --success: #10B981; --warning: #F59E0B; --error: #EF4444; --info: #0EA5E9;
      --sidebar-text: #94A3B8; --sidebar-active: #FFFFFF; --sidebar-hover: #1E293B;
      --spring: cubic-bezier(0.175, 0.885, 0.32, 1.275);
      --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
      --shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
      --shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
      --shadow-xl: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Manrope', sans-serif; background-color: var(--bg-main); color: var(--text-primary);
      font-size: 14px; line-height: 1.5; -webkit-font-smoothing: antialiased; overflow-x: hidden;
      background-image: 
        radial-gradient(at 0% 0%, rgba(13,148,136,0.04) 0px, transparent 50%),
        radial-gradient(at 100% 0%, rgba(37,99,235,0.04) 0px, transparent 50%);
      background-attachment: fixed;
    }
    /* UI Selector flotante */
    #proposal-ui {
      position: fixed; bottom: 24px; right: 24px; background: rgba(255, 255, 255, 0.85); backdrop-filter: blur(24px);
      padding: 24px; border-radius: 24px; box-shadow: var(--shadow-xl), 0 0 0 1px rgba(255,255,255,0.6) inset;
      z-index: 9999; display: flex; flex-direction: column; gap: 16px; border: 1px solid rgba(226, 232, 240, 0.6); width: 340px;
      transition: transform 0.4s var(--spring);
    }
    #proposal-ui:hover { transform: translateY(-4px); }
    select { padding: 14px 16px; border-radius: 12px; border: 2px solid var(--border); width: 100%; outline: none; font-family: 'Manrope'; font-size: 14px; font-weight: 700; background: var(--bg-card); cursor: pointer; color: var(--text-primary); box-shadow: var(--shadow-sm); transition: all 0.2s; }
    select:focus { border-color: var(--accent-teal); box-shadow: 0 0 0 4px rgba(13,148,136,0.1); }
    
    /* Device wrappers */
    #device-wrapper { transition: all 0.6s var(--spring); margin: 0 auto; overflow-x: hidden; overflow-y: auto; position: relative; }
    .device-desktop { width: 100vw; height: 100vh; }
    .device-mobile { 
      width: 390px !important; height: 844px !important; margin: 40px auto; 
      border: 12px solid #0F172A; border-radius: 48px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); 
      background: var(--bg-main); overflow-x: hidden; overflow-y: auto; position: relative; 
    }
    .device-mobile::-webkit-scrollbar { display:none; }
    .device-mobile::after {
      content: ''; position: fixed; top: 40px; left: 50%; transform: translateX(-50%);
      width: 120px; height: 30px; background: #0F172A; border-bottom-left-radius: 18px; border-bottom-right-radius: 18px; z-index:9999;
    }

    /* Typos */
    .page-title { font-family: 'Outfit'; font-size: 36px; font-weight: 800; color: var(--text-primary); letter-spacing: -0.03em; line-height:1.1; }
    .page-desc { font-size: 15px; color: var(--text-secondary); margin-top: 6px; font-weight: 500; }
    .section-title { font-family: 'Outfit'; font-size: 20px; font-weight: 800; color: var(--text-primary); letter-spacing: -0.02em; margin-bottom: 20px; display:flex; align-items:center; gap:8px;}

    /* Layout Base Desktop */
    .sidebar { position: fixed; left: 0; top: 0; bottom: 0; width: 260px; background: var(--bg-sidebar); display: flex; flex-direction: column; z-index: 100; }
    .device-mobile .sidebar { display: none; }
    .sidebar-logo { padding: 32px 24px; color: white; font-family: 'Outfit'; font-weight: 800; font-size: 28px; display: flex; align-items: center; gap: 12px; }
    .sidebar-logo-icon { width: 32px; height: 32px; background: linear-gradient(135deg, var(--accent-teal), var(--accent-blue)); border-radius: 8px; }
    .sidebar-nav { flex: 1; padding: 0 16px; overflow-y: auto; }
    .nav-item { display: flex; align-items: center; padding: 12px 16px; color: var(--sidebar-text); border-radius: 12px; margin-bottom: 4px; transition: all 0.2s; cursor: pointer; font-weight: 600; font-size: 14px; position: relative; }
    .nav-item:hover { background: var(--sidebar-hover); color: var(--sidebar-active); transform: translateX(4px); }
    .nav-item.active { background: rgba(255,255,255,0.1); color: var(--sidebar-active); }
    .nav-item.active::before { content:''; position:absolute; left:-16px; top:10px; bottom:10px; width:4px; background:var(--accent-teal); border-radius:0 4px 4px 0; }
    .nav-item i { margin-right: 12px; width: 18px; height: 18px; }
    
    .main-content { margin-left: 260px; padding: 40px; min-height: 100vh; position: relative; }
    .device-mobile .main-content { margin-left: 0; padding: 24px; padding-top:60px; padding-bottom: 100px; min-height: auto; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 24px; margin-bottom: 32px; }

    /* Bento Cards & Components */
    .card { background: var(--bg-card); border-radius: 24px; padding: 24px; border: 1px solid rgba(226, 232, 240, 0.8); box-shadow: var(--shadow-sm); position: relative; overflow: hidden; transition: all 0.4s var(--spring); }
    .card-hover:hover { transform: translateY(-4px); box-shadow: var(--shadow-lg); border-color: rgba(13, 148, 136, 0.3); }
    
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 24px; }
    .gap-section { margin-top: 32px; }

    .metric-label { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: var(--text-muted); margin-bottom: 8px;}
    .metric-val { font-family: 'Outfit'; font-size: 36px; font-weight: 800; color: var(--text-primary); line-height: 1; letter-spacing:-0.03em;}

    /* Buttons & Inputs */
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 0 20px; height: 44px; border-radius: 12px; font-family: 'Manrope'; font-weight: 700; font-size: 14px; cursor: pointer; border: none; transition: all 0.3s var(--spring); }
    .btn i { width: 18px; height: 18px; }
    .btn-primary { background: var(--text-primary); color: white; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.15); }
    .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 8px 16px rgba(15, 23, 42, 0.25); background: #000; }
    .btn-secondary { background: white; border: 1px solid var(--border); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .btn-secondary:hover { background: #F8FAFC; border-color: #CBD5E1; }
    
    .input { height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 12px; font-family: 'Manrope'; font-size: 14px; font-weight: 600; width: 100%; transition: all 0.2s; background:#F8FAFC;}
    .input:focus { border-color: var(--accent-teal); box-shadow: 0 0 0 3px rgba(13,148,136,0.1); outline: none; background:white;}
    
    /* Badges */
    .badge { display: inline-flex; align-items: center; padding: 4px 12px; border-radius: 8px; font-size: 12px; font-weight: 800; letter-spacing: 0.02em; }
    .bg-success { background: rgba(16, 185, 129, 0.1); color: var(--success); }
    .bg-warning { background: rgba(245, 158, 11, 0.1); color: var(--warning); }
    .bg-error { background: rgba(239, 68, 68, 0.1); color: var(--error); }
    .bg-info { background: rgba(14, 165, 233, 0.1); color: var(--info); }
    .bg-teal { background: rgba(13, 148, 136, 0.1); color: var(--accent-teal); }

    /* Tables */
    .table-wrapper { background: white; border-radius: 20px; border: 1px solid var(--border); box-shadow: var(--shadow-sm); overflow:hidden;}
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: var(--text-muted); padding: 16px 24px; background: #F8FAFC; border-bottom: 1px solid var(--border); }
    td { padding: 16px 24px; font-size: 14px; font-weight: 600; border-bottom: 1px solid var(--border); vertical-align: middle; color:var(--text-secondary);}
    tbody tr:hover { background: #F8FAFC; }
    
    /* Utils */
    .avatar { width: 40px; height: 40px; border-radius: 12px; background: var(--accent-teal); color: white; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 16px; flex-shrink: 0;}
    .flex-between { display: flex; justify-content: space-between; align-items: center; }
    .flex-center { display: flex; align-items: center; gap: 12px; }
    
    /* Animations */
    @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
    .animate-in { animation: fadeIn 0.5s var(--spring) forwards; opacity: 0; }
    .d-1 { animation-delay: 0.05s; } .d-2 { animation-delay: 0.1s; } .d-3 { animation-delay: 0.15s; } .d-4 { animation-delay: 0.2s; }
  </style>
</head>
<body>
  <!-- Floating UI -->
  <div id="proposal-ui">
    <div>
      <div class="ui-header">Rivelis Pro Max ✨</div>
      <div style="font-size:13px; color:var(--text-secondary); margin-top:2px; font-weight:600">19 Vistas Completas con Datos</div>
    </div>
    <select id="page-select" onchange="switchPage(this.value)">
      <optgroup label="Dashboard & Analytics">
        <option value="Dashboard">1. Dashboard</option>
        <option value="Analytics">2. Analytics</option>
      </optgroup>
      <optgroup label="Operación">
        <option value="OperationsHub">3. Operations Hub</option>
        <option value="Orders">4. Orders (Kanban)</option>
        <option value="DeliveryPortal">5. Delivery Portal</option>
        <option value="Kitchen">6. Kitchen (KDS)</option>
      </optgroup>
      <optgroup label="Puntos de Venta (POS)">
        <option value="WaiterPOS">7. Waiter POS</option>
        <option value="WaiterPortal">8. Waiter Portal (Mobile)</option>
        <option value="PublicMenu">9. Public Menu (Mobile)</option>
      </optgroup>
      <optgroup label="Inventario">
        <option value="Products">10. Products</option>
        <option value="Ingredients">11. Ingredients</option>
      </optgroup>
      <optgroup label="Finanzas">
        <option value="FinancesHub">12. Finances Hub</option>
        <option value="Finances">13. Finances (Cajas)</option>
        <option value="Sales">14. Sales History</option>
        <option value="Expenses">15. Expenses</option>
      </optgroup>
      <optgroup label="Gestión">
        <option value="Customers">16. Customers</option>
        <option value="Staff">17. Staff</option>
        <option value="Restaurant">18. Restaurant Settings</option>
        <option value="Login">19. Login</option>
      </optgroup>
    </select>
  </div>

  <div id="device-wrapper" class="device-desktop"><div id="app-root"></div></div>

  <script>
    const icon = (n) => `<i data-lucide="${n}"></i>`;
    const sb = `
      <div class="sidebar">
        <div class="sidebar-logo"><div class="sidebar-logo-icon"></div> Rivelis.</div>
        <div class="sidebar-nav">
          <div class="metric-label" style="padding:16px; margin:0">Operación</div>
          <div class="nav-item">${icon('layout-dashboard')} Dashboard</div>
          <div class="nav-item">${icon('activity')} Analytics</div>
          <div class="nav-item">${icon('shopping-bag')} Órdenes</div>
          <div class="nav-item">${icon('truck')} Delivery</div>
          <div class="nav-item">${icon('chef-hat')} Cocina</div>
          <div class="nav-item">${icon('monitor')} POS</div>
          <div class="metric-label" style="padding:24px 16px 16px; margin:0">Catálogo</div>
          <div class="nav-item">${icon('package')} Productos</div>
          <div class="nav-item">${icon('carrot')} Ingredientes</div>
          <div class="metric-label" style="padding:24px 16px 16px; margin:0">Gestión</div>
          <div class="nav-item">${icon('pie-chart')} Finanzas</div>
          <div class="nav-item">${icon('receipt')} Gastos</div>
          <div class="nav-item">${icon('users')} Clientes & Staff</div>
          <div class="nav-item">${icon('settings')} Ajustes</div>
        </div>
        <div style="padding:20px; border-top:1px solid rgba(255,255,255,0.05); display:flex; gap:12px; align-items:center; cursor:pointer">
          <div class="avatar" style="width:36px; height:36px; font-size:14px">FV</div>
          <div><div style="color:white; font-weight:700; font-size:14px">Fahida Vivas</div><div style="color:var(--sidebar-text); font-size:12px">Administrador</div></div>
        </div>
      </div>
    `;

    const pages = {
      // 1. DASHBOARD
      Dashboard: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1">
            <div><h1 class="page-title">Dashboard</h1><p class="page-desc">Resumen operativo y financiero en tiempo real.</p></div>
            <div style="display:flex; gap:12px">
              <button class="btn btn-secondary">${icon('calendar')} Hoy, 01 Jun</button>
              <button class="btn btn-primary">${icon('download')} Reporte PDF</button>
            </div>
          </div>
          <div class="grid-4 animate-in d-2">
            <div class="card card-hover" style="background:var(--text-primary); color:white; border:none">
              <div class="metric-label" style="color:#94A3B8">Ventas Brutas</div>
              <div class="metric-val" style="color:white">$4,850,200</div>
              <div class="badge bg-success" style="margin-top:16px">${icon('trending-up')} +18% vs ayer</div>
            </div>
            <div class="card card-hover"><div class="metric-label">Órdenes</div><div class="metric-val">142</div><div style="margin-top:16px; font-weight:700; color:var(--text-secondary); font-size:13px">12 Canceladas</div></div>
            <div class="card card-hover"><div class="metric-label">Ticket Promedio</div><div class="metric-val">$34,156</div><div style="margin-top:16px; font-weight:700; color:var(--text-secondary); font-size:13px">Meta: $40,000</div></div>
            <div class="card card-hover"><div class="metric-label">Pendiente Cobro</div><div class="metric-val" style="color:var(--warning)">$180,500</div><div style="margin-top:16px; font-weight:700; color:var(--text-secondary); font-size:13px">5 Mesas abiertas</div></div>
          </div>
          <div class="grid-2 gap-section animate-in d-3">
            <div class="card">
              <h3 class="section-title">${icon('bar-chart-2')} Ventas por Hora</h3>
              <div style="height:250px; display:flex; align-items:flex-end; gap:8px; padding-top:20px">
                ${[20,40,60,30,80,100,70,50].map((h, i) => `<div style="flex:1; background:${h==100?'var(--accent-teal)':'rgba(13,148,136,0.2)'}; height:${h}%; border-radius:8px 8px 0 0; position:relative" title="${h}%"><div style="position:absolute; bottom:-25px; width:100%; text-align:center; font-size:12px; font-weight:700; color:var(--text-muted)">${12+i}h</div></div>`).join('')}
              </div>
            </div>
            <div class="card">
              <h3 class="section-title">${icon('star')} Top Productos (Hoy)</h3>
              <div style="display:flex; flex-direction:column; gap:12px">
                <div class="flex-between" style="background:#F8FAFC; padding:16px; border-radius:12px; border:1px solid var(--border)"><div class="flex-center"><img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=100" style="width:40px;height:40px;border-radius:8px;object-fit:cover"><div style="font-weight:700">Hamb. Clásica<div style="font-size:12px; color:var(--text-muted)">45 unidades</div></div></div><div style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--accent-teal)">$810K</div></div>
                <div class="flex-between" style="background:#F8FAFC; padding:16px; border-radius:12px; border:1px solid var(--border)"><div class="flex-center"><img src="https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?w=100" style="width:40px;height:40px;border-radius:8px;object-fit:cover"><div style="font-weight:700">Pizza Pepperoni<div style="font-size:12px; color:var(--text-muted)">32 unidades</div></div></div><div style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--accent-teal)">$768K</div></div>
                <div class="flex-between" style="background:#F8FAFC; padding:16px; border-radius:12px; border:1px solid var(--border)"><div class="flex-center"><img src="https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=100" style="width:40px;height:40px;border-radius:8px;object-fit:cover"><div style="font-weight:700">Costillas BBQ<div style="font-size:12px; color:var(--text-muted)">20 unidades</div></div></div><div style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--accent-teal)">$600K</div></div>
              </div>
            </div>
          </div>
        </div>`
      },

      // 2. ANALYTICS
      Analytics: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1">
            <div><h1 class="page-title">Analytics Avanzado</h1><p class="page-desc">Métricas a profundidad para tomar decisiones.</p></div>
            <select style="width:200px"><option>Este Mes (Junio)</option><option>Mes Pasado</option></select>
          </div>
          <div class="grid-3 animate-in d-2">
            <div class="card card-hover"><div class="metric-label">Costo de Mercancía (COGS)</div><div class="metric-val" style="color:var(--error)">$12.5M</div><div class="badge bg-error" style="margin-top:12px">28% de Ingresos</div></div>
            <div class="card card-hover"><div class="metric-label">Margen Bruto</div><div class="metric-val" style="color:var(--success)">72%</div><div class="badge bg-success" style="margin-top:12px">Saludable</div></div>
            <div class="card card-hover"><div class="metric-label">Retorno Clientes</div><div class="metric-val">45%</div><div class="badge bg-info" style="margin-top:12px">+5% vs Mes Anterior</div></div>
          </div>
          <div class="grid-2 gap-section animate-in d-3">
            <div class="card">
              <h3 class="section-title">${icon('pie-chart')} Ventas por Canal</h3>
              <div style="display:flex; justify-content:center; padding:20px 0; position:relative">
                <div style="width:200px; height:200px; border-radius:50%; border:24px solid var(--accent-teal); border-right-color:var(--info); border-bottom-color:var(--warning)"></div>
                <div style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); font-family:'Outfit'; font-weight:800; font-size:24px">100%</div>
              </div>
              <div style="display:flex; justify-content:center; gap:24px; margin-top:20px">
                <div class="flex-center" style="font-weight:700"><div style="width:12px;height:12px;background:var(--accent-teal);border-radius:4px"></div>POS (60%)</div>
                <div class="flex-center" style="font-weight:700"><div style="width:12px;height:12px;background:var(--info);border-radius:4px"></div>Delivery (25%)</div>
                <div class="flex-center" style="font-weight:700"><div style="width:12px;height:12px;background:var(--warning);border-radius:4px"></div>Web (15%)</div>
              </div>
            </div>
            <div class="card">
              <h3 class="section-title">${icon('activity')} Tráfico Semanal (Heatmap)</h3>
              <div style="display:grid; grid-template-columns:auto repeat(7, 1fr); gap:4px; margin-top:20px; font-size:12px; font-weight:700; color:var(--text-secondary); text-align:center">
                <div></div><div>Lun</div><div>Mar</div><div>Mie</div><div>Jue</div><div>Vie</div><div>Sab</div><div>Dom</div>
                <div style="text-align:right; padding-right:8px; line-height:30px">Mañana</div> <div style="background:rgba(13,148,136,0.1); border-radius:4px; height:30px"></div><div style="background:rgba(13,148,136,0.2); border-radius:4px"></div><div style="background:rgba(13,148,136,0.2); border-radius:4px"></div><div style="background:rgba(13,148,136,0.3); border-radius:4px"></div><div style="background:rgba(13,148,136,0.4); border-radius:4px"></div><div style="background:rgba(13,148,136,0.6); border-radius:4px"></div><div style="background:rgba(13,148,136,0.5); border-radius:4px"></div>
                <div style="text-align:right; padding-right:8px; line-height:30px">Tarde</div> <div style="background:rgba(13,148,136,0.3); border-radius:4px; height:30px"></div><div style="background:rgba(13,148,136,0.3); border-radius:4px"></div><div style="background:rgba(13,148,136,0.4); border-radius:4px"></div><div style="background:rgba(13,148,136,0.6); border-radius:4px"></div><div style="background:rgba(13,148,136,0.8); border-radius:4px"></div><div style="background:rgba(13,148,136,1); border-radius:4px"></div><div style="background:rgba(13,148,136,0.9); border-radius:4px"></div>
                <div style="text-align:right; padding-right:8px; line-height:30px">Noche</div> <div style="background:rgba(13,148,136,0.2); border-radius:4px; height:30px"></div><div style="background:rgba(13,148,136,0.2); border-radius:4px"></div><div style="background:rgba(13,148,136,0.3); border-radius:4px"></div><div style="background:rgba(13,148,136,0.5); border-radius:4px"></div><div style="background:rgba(13,148,136,1); border-radius:4px"></div><div style="background:rgba(13,148,136,1); border-radius:4px"></div><div style="background:rgba(13,148,136,0.8); border-radius:4px"></div>
              </div>
            </div>
          </div>
        </div>`
      },

      // 3. OPERATIONS HUB
      OperationsHub: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1"><div><h1 class="page-title">Operations Hub</h1><p class="page-desc">Lanzador rápido para tu equipo operativo.</p></div></div>
          <div class="grid-3 animate-in d-2">
            <div class="card card-hover" style="text-align:center; padding:48px; cursor:pointer" onclick="switchPage('Orders')">
              <div style="width:80px; height:80px; border-radius:24px; background:rgba(37,99,235,0.1); color:#2563EB; display:flex; align-items:center; justify-content:center; margin:0 auto 24px; box-shadow:0 10px 20px rgba(37,99,235,0.1)">${icon('shopping-bag')}</div>
              <h3 style="font-family:'Outfit'; font-size:28px; font-weight:800; color:var(--text-primary)">Kanban Órdenes</h3>
              <p style="color:var(--text-secondary); margin-top:8px; font-weight:600">15 Activas • 3 Retrasadas</p>
            </div>
            <div class="card card-hover" style="text-align:center; padding:48px; cursor:pointer" onclick="switchPage('DeliveryPortal')">
              <div style="width:80px; height:80px; border-radius:24px; background:rgba(13,148,136,0.1); color:#0D9488; display:flex; align-items:center; justify-content:center; margin:0 auto 24px; box-shadow:0 10px 20px rgba(13,148,136,0.1)">${icon('truck')}</div>
              <h3 style="font-family:'Outfit'; font-size:28px; font-weight:800; color:var(--text-primary)">Delivery Portal</h3>
              <p style="color:var(--text-secondary); margin-top:8px; font-weight:600">4 En Ruta • 2 Por Asignar</p>
            </div>
            <div class="card card-hover" style="text-align:center; padding:48px; cursor:pointer" onclick="switchPage('Kitchen')">
              <div style="width:80px; height:80px; border-radius:24px; background:rgba(220,38,38,0.1); color:#DC2626; display:flex; align-items:center; justify-content:center; margin:0 auto 24px; box-shadow:0 10px 20px rgba(220,38,38,0.1)">${icon('chef-hat')}</div>
              <h3 style="font-family:'Outfit'; font-size:28px; font-weight:800; color:var(--text-primary)">Kitchen KDS</h3>
              <p style="color:var(--text-secondary); margin-top:8px; font-weight:600">Modo oscuro • 12 Tickets</p>
            </div>
          </div>
        </div>`
      },

      // 4. ORDERS (KANBAN)
      Orders: { dev: 'desktop', html: `${sb}
        <div class="main-content" style="height:100vh; display:flex; flex-direction:column; overflow:hidden; padding-bottom:0">
          <div class="page-header animate-in d-1" style="padding-bottom:16px; margin-bottom:24px">
            <div><h1 class="page-title">Órdenes</h1></div>
            <div class="flex-center"><input class="input" placeholder="Buscar ticket..." style="width:250px"><button class="btn btn-primary">${icon('plus')} Crear</button></div>
          </div>
          <div style="display:flex; gap:24px; flex:1; overflow-x:auto; padding-bottom:24px" class="animate-in d-2">
            <!-- Nuevas -->
            <div style="flex:0 0 340px; background:rgba(14,165,233,0.05); padding:20px; border-radius:24px; border:2px dashed rgba(14,165,233,0.2); display:flex; flex-direction:column">
              <h3 style="font-family:'Outfit'; font-size:18px; font-weight:800; margin-bottom:20px; display:flex; align-items:center; gap:12px"><div style="width:12px;height:12px;background:var(--info);border-radius:50%"></div> Nuevas (3)</h3>
              <div style="flex:1; overflow-y:auto; padding-right:8px; display:flex; flex-direction:column; gap:16px">
                <div class="card card-hover" style="padding:20px; cursor:grab; border-top:4px solid var(--info)">
                  <div class="flex-between" style="margin-bottom:12px"><span class="badge bg-info">Mesa 4</span><span style="font-weight:800; color:var(--text-muted)">#1030</span></div>
                  <div style="font-size:15px; font-weight:700; line-height:1.5">2x Hamb. Clásica<br>1x Gaseosa</div>
                  <div class="flex-between" style="margin-top:16px; border-top:1px solid var(--border); padding-top:12px">
                    <div class="flex-center" style="font-size:13px; font-weight:700; color:var(--text-secondary)">${icon('clock')} 2 min</div>
                    <button class="btn btn-primary" style="height:32px; padding:0 12px; font-size:12px">Confirmar</button>
                  </div>
                </div>
                <div class="card card-hover" style="padding:20px; cursor:grab; border-top:4px solid var(--info)">
                  <div class="flex-between" style="margin-bottom:12px"><span class="badge bg-warning">Delivery</span><span style="font-weight:800; color:var(--text-muted)">#1031</span></div>
                  <div style="font-size:15px; font-weight:700; line-height:1.5">1x Pizza Familiar<br>1x Alitas x12</div>
                  <div class="flex-between" style="margin-top:16px; border-top:1px solid var(--border); padding-top:12px">
                    <div class="flex-center" style="font-size:13px; font-weight:700; color:var(--text-secondary)">${icon('clock')} 1 min</div>
                    <button class="btn btn-primary" style="height:32px; padding:0 12px; font-size:12px">Confirmar</button>
                  </div>
                </div>
              </div>
            </div>
            <!-- Cocina -->
            <div style="flex:0 0 340px; background:rgba(245,158,11,0.05); padding:20px; border-radius:24px; border:2px dashed rgba(245,158,11,0.2); display:flex; flex-direction:column">
              <h3 style="font-family:'Outfit'; font-size:18px; font-weight:800; margin-bottom:20px; display:flex; align-items:center; gap:12px"><div style="width:12px;height:12px;background:var(--warning);border-radius:50%"></div> En Cocina (2)</h3>
              <div style="flex:1; overflow-y:auto; padding-right:8px; display:flex; flex-direction:column; gap:16px">
                <div class="card card-hover" style="padding:20px; cursor:grab; border-top:4px solid var(--warning)">
                  <div class="flex-between" style="margin-bottom:12px"><span class="badge bg-warning">Delivery</span><span style="font-weight:800; color:var(--text-muted)">#1028</span></div>
                  <div style="font-size:15px; font-weight:700; line-height:1.5">1x Ensalada César</div>
                  <div style="color:var(--error); font-weight:800; font-size:13px; margin-top:8px">Sin crutones, extra queso</div>
                  <div class="flex-between" style="margin-top:16px; border-top:1px solid var(--border); padding-top:12px">
                    <div class="flex-center" style="font-size:13px; font-weight:700; color:var(--error)">${icon('alert-circle')} 18 min</div>
                    <button class="btn btn-primary" style="height:32px; padding:0 12px; font-size:12px; background:var(--warning)">Listo</button>
                  </div>
                </div>
              </div>
            </div>
            <!-- Listas -->
            <div style="flex:0 0 340px; background:rgba(16,185,129,0.05); padding:20px; border-radius:24px; border:2px dashed rgba(16,185,129,0.2); display:flex; flex-direction:column">
              <h3 style="font-family:'Outfit'; font-size:18px; font-weight:800; margin-bottom:20px; display:flex; align-items:center; gap:12px"><div style="width:12px;height:12px;background:var(--success);border-radius:50%"></div> Listas (1)</h3>
              <div style="flex:1; overflow-y:auto; padding-right:8px; display:flex; flex-direction:column; gap:16px">
                <div class="card card-hover" style="padding:20px; cursor:grab; border-top:4px solid var(--success)">
                  <div class="flex-between" style="margin-bottom:12px"><span class="badge bg-success">Mesa 2</span><span style="font-weight:800; color:var(--text-muted)">#1025</span></div>
                  <div style="font-size:15px; font-weight:700; line-height:1.5">2x Cerveza Artesanal<br>1x Nachos</div>
                  <div class="flex-between" style="margin-top:16px; border-top:1px solid var(--border); padding-top:12px">
                    <span class="badge" style="background:rgba(13,148,136,0.1); color:var(--accent-teal)">Pendiente Cobro</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>`
      },

      // 5. DELIVERY PORTAL
      DeliveryPortal: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1"><div><h1 class="page-title">Delivery Portal</h1><p class="page-desc">Asignación de mensajeros y tracking.</p></div></div>
          <div class="grid-2 animate-in d-2">
            <div class="card" style="padding:0; overflow:hidden; display:flex; flex-direction:column; height:500px">
              <div style="padding:24px; border-bottom:1px solid var(--border); background:#F8FAFC"><h3 class="section-title" style="margin:0">${icon('map')} Rutas Activas</h3></div>
              <div style="flex:1; background:#E2E8F0; position:relative">
                <!-- Fake Map -->
                <img src="https://images.unsplash.com/photo-1524661135-423995f22d0b?w=800&q=50" style="width:100%; height:100%; object-fit:cover; opacity:0.6">
                <div style="position:absolute; top:40%; left:40%; width:20px; height:20px; background:var(--accent-blue); border-radius:50%; border:4px solid white; box-shadow:var(--shadow-md)"></div>
                <div style="position:absolute; top:30%; left:60%; width:20px; height:20px; background:var(--success); border-radius:50%; border:4px solid white; box-shadow:var(--shadow-md)"></div>
              </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:24px">
              <div class="card">
                <h3 class="section-title">En espera de asignación (2)</h3>
                <div class="card hoverable" style="background:#F8FAFC; box-shadow:none; border:1px solid var(--border); padding:20px">
                  <div class="flex-between" style="margin-bottom:12px"><b style="font-size:18px; font-family:'Outfit'">#1031</b><span class="badge bg-success">Listo en cocina</span></div>
                  <p style="font-weight:600; color:var(--text-secondary)">${icon('map-pin')} Calle 123 #45-67, Apto 402<br><b>Cliente:</b> Luis G. (300 123 4567)</p>
                  <div style="display:flex; gap:12px; margin-top:20px">
                    <button class="btn btn-primary" style="flex:1; background:var(--accent-blue)">Asignar Propio</button>
                    <button class="btn btn-secondary" style="flex:1">Pedir Rappi Favor</button>
                  </div>
                </div>
              </div>
              <div class="card">
                <h3 class="section-title">Motorizados</h3>
                <div class="flex-between" style="padding:12px 0; border-bottom:1px solid var(--border)">
                  <div class="flex-center"><div class="avatar" style="background:var(--success)">CA</div><div><div style="font-weight:800; font-size:16px">Carlos (Interno)</div><div style="color:var(--success); font-weight:700; font-size:13px">Disponible</div></div></div>
                </div>
                <div class="flex-between" style="padding:12px 0">
                  <div class="flex-center"><div class="avatar" style="background:var(--warning)">MA</div><div><div style="font-weight:800; font-size:16px">Mario (Interno)</div><div style="color:var(--warning); font-weight:700; font-size:13px">En ruta (ETA 10 min)</div></div></div>
                </div>
              </div>
            </div>
          </div>
        </div>`
      },

      // 6. KITCHEN
      Kitchen: { dev: 'desktop', html: `
        <div style="background:#0F172A; min-height:100vh; padding:40px; color:white; overflow-x:auto">
          <div class="flex-between" style="margin-bottom:40px; border-bottom:2px solid #1E293B; padding-bottom:24px">
            <h1 style="font-family:'Outfit'; font-size:48px; font-weight:800; margin:0">KDS <span style="color:#3B82F6">• Estación Caliente</span></h1>
            <div style="font-size:36px; font-family:'Outfit'; font-weight:800; color:#94A3B8; background:#1E293B; padding:8px 24px; border-radius:16px">12:45 PM</div>
          </div>
          <div style="display:flex; gap:32px; width:max-content">
            <!-- Ticket 1 -->
            <div style="width:420px; background:#1E293B; border-radius:32px; overflow:hidden; border:2px solid #334155; box-shadow:0 25px 50px -12px rgba(0,0,0,0.5); display:flex; flex-direction:column">
              <div class="flex-between" style="padding:24px 32px; background:#0F172A; border-bottom:2px solid #334155">
                <div><div style="font-family:'Outfit'; font-size:48px; font-weight:800; line-height:1">#1030</div><div style="color:#94A3B8; font-weight:700; font-size:16px; margin-top:4px">Delivery • Hace 5 min</div></div>
                <div style="background:rgba(220,38,38,0.2); color:#EF4444; padding:8px 20px; border-radius:16px; font-weight:800; font-size:24px; border:2px solid rgba(239,68,68,0.4)">14:20</div>
              </div>
              <div style="padding:32px; font-size:28px; font-weight:700; line-height:1.6; flex:1">
                <div style="margin-bottom:24px; padding-bottom:24px; border-bottom:1px dashed #334155"><span style="color:#3B82F6; font-weight:900; margin-right:12px">2x</span> Hamb. Clásica</div>
                <div style="color:#FCD34D"><span style="color:#F59E0B; font-weight:900; margin-right:12px">1x</span> Hamb. Clásica <br><span style="font-size:22px; margin-left:54px; color:#EF4444; background:rgba(239,68,68,0.1); padding:4px 12px; border-radius:8px">↳ SIN CEBOLLA</span></div>
              </div>
              <div style="padding:32px; background:#0F172A; border-top:2px solid #334155">
                <button style="width:100%; height:80px; background:#22C55E; color:white; font-family:'Outfit'; font-weight:800; font-size:28px; border:none; border-radius:20px; cursor:pointer; box-shadow:0 10px 20px rgba(34,197,94,0.2)">MARCAR LISTO</button>
              </div>
            </div>
            <!-- Ticket 2 -->
            <div style="width:420px; background:#1E293B; border-radius:32px; overflow:hidden; border:2px solid #334155; box-shadow:0 25px 50px -12px rgba(0,0,0,0.5); display:flex; flex-direction:column">
              <div class="flex-between" style="padding:24px 32px; background:#0F172A; border-bottom:2px solid #334155">
                <div><div style="font-family:'Outfit'; font-size:48px; font-weight:800; line-height:1">#1032</div><div style="color:#94A3B8; font-weight:700; font-size:16px; margin-top:4px">Mesa 2 • Hace 1 min</div></div>
                <div style="background:rgba(34,197,94,0.1); color:#4ADE80; padding:8px 20px; border-radius:16px; font-weight:800; font-size:24px">00:45</div>
              </div>
              <div style="padding:32px; font-size:28px; font-weight:700; line-height:1.6; flex:1">
                <div><span style="color:#3B82F6; font-weight:900; margin-right:12px">1x</span> Pizza Margarita</div>
              </div>
              <div style="padding:32px; background:#0F172A; border-top:2px solid #334155">
                <button style="width:100%; height:80px; background:#22C55E; color:white; font-family:'Outfit'; font-weight:800; font-size:28px; border:none; border-radius:20px; cursor:pointer; box-shadow:0 10px 20px rgba(34,197,94,0.2)">MARCAR LISTO</button>
              </div>
            </div>
          </div>
        </div>`
      },

      // 7. WAITER POS
      WaiterPOS: { dev: 'desktop', html: `${sb}
        <div class="main-content" style="padding-top:24px; padding-bottom:0; height:100vh; overflow:hidden; display:flex; flex-direction:column">
          <div class="page-header animate-in d-1" style="padding-bottom:16px; margin-bottom:24px">
            <div><h1 class="page-title">POS: Mesa 4</h1><p class="page-desc">Mozo: Fahida V.</p></div>
            <div class="flex-center"><button class="btn btn-secondary">${icon('user')} Asignar Cliente</button><button class="btn btn-secondary">${icon('more-horizontal')}</button></div>
          </div>
          <div style="display:flex; gap:32px; height:100%" class="animate-in d-2">
            <div style="flex:1; overflow-y:auto; padding-right:8px; padding-bottom:40px">
              <div style="display:flex; gap:12px; margin-bottom:24px; overflow-x:auto; padding-bottom:8px">
                <button class="btn btn-primary" style="border-radius:24px">🍔 Populares</button>
                <button class="btn btn-secondary" style="border-radius:24px">🍕 Pizzas</button>
                <button class="btn btn-secondary" style="border-radius:24px">🥤 Bebidas</button>
                <button class="btn btn-secondary" style="border-radius:24px">🍰 Postres</button>
              </div>
              <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:24px">
                <div class="card card-hover" style="padding:16px; text-align:center; cursor:pointer">
                  <img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300" style="width:100%; height:140px; border-radius:16px; object-fit:cover; margin-bottom:16px">
                  <div style="font-family:'Outfit'; font-size:18px; font-weight:800">Hamb. Clásica</div>
                  <div style="color:var(--accent-teal); font-weight:800; font-size:18px; margin-top:4px">$18,000</div>
                </div>
                <div class="card card-hover" style="padding:16px; text-align:center; cursor:pointer">
                  <img src="https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?w=300" style="width:100%; height:140px; border-radius:16px; object-fit:cover; margin-bottom:16px">
                  <div style="font-family:'Outfit'; font-size:18px; font-weight:800">Pizza Pepperoni</div>
                  <div style="color:var(--accent-teal); font-weight:800; font-size:18px; margin-top:4px">$24,000</div>
                </div>
                <div class="card card-hover" style="padding:16px; text-align:center; cursor:pointer">
                  <img src="https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300" style="width:100%; height:140px; border-radius:16px; object-fit:cover; margin-bottom:16px">
                  <div style="font-family:'Outfit'; font-size:18px; font-weight:800">Costillas BBQ</div>
                  <div style="color:var(--accent-teal); font-weight:800; font-size:18px; margin-top:4px">$32,000</div>
                </div>
              </div>
            </div>
            
            <div style="width:420px; background:white; border-radius:32px 32px 0 0; border:1px solid var(--border); box-shadow:-10px 0 30px rgba(0,0,0,0.05); display:flex; flex-direction:column">
              <div class="flex-between" style="padding:24px 32px; background:#F8FAFC; border-bottom:1px solid var(--border); border-radius:32px 32px 0 0">
                <h3 style="font-family:'Outfit'; font-size:24px; font-weight:800; margin:0">Orden #1030</h3>
                <span class="badge bg-info">Editando</span>
              </div>
              <div style="flex:1; padding:24px 32px; overflow-y:auto; display:flex; flex-direction:column; gap:24px">
                <!-- Item -->
                <div class="flex-between" style="align-items:flex-start">
                  <div>
                    <div style="font-family:'Outfit'; font-size:18px; font-weight:800">2x Hamb. Clásica</div>
                    <div style="display:inline-flex; align-items:center; gap:16px; margin-top:12px; background:#F8FAFC; padding:8px; border-radius:12px; border:1px solid var(--border)">
                      <button style="width:32px; height:32px; border-radius:8px; border:none; background:white; font-weight:800; cursor:pointer; box-shadow:var(--shadow-sm)">-</button>
                      <span style="font-weight:800; font-size:16px">2</span>
                      <button style="width:32px; height:32px; border-radius:8px; border:none; background:white; font-weight:800; cursor:pointer; box-shadow:var(--shadow-sm)">+</button>
                    </div>
                  </div>
                  <div style="font-weight:800; font-size:18px">$36,000</div>
                </div>
                <!-- Item -->
                <div class="flex-between" style="align-items:flex-start">
                  <div>
                    <div style="font-family:'Outfit'; font-size:18px; font-weight:800">1x Gaseosa</div>
                    <div style="font-size:13px; color:var(--text-secondary); margin-top:4px">Coca Cola Zero</div>
                  </div>
                  <div style="font-weight:800; font-size:18px">$4,500</div>
                </div>
              </div>
              <div style="padding:32px; background:#F8FAFC; border-top:1px dashed var(--border)">
                <div class="flex-between" style="margin-bottom:12px; color:var(--text-secondary); font-weight:700"><span>Subtotal</span><span>$40,500</span></div>
                <div class="flex-between" style="margin-bottom:24px; color:var(--text-secondary); font-weight:700"><span>Propina (10%)</span><span>$4,050</span></div>
                <div class="flex-between" style="margin-bottom:24px"><span style="font-family:'Outfit'; font-size:32px; font-weight:800">Total</span><span style="font-family:'Outfit'; font-size:36px; font-weight:800; color:var(--accent-teal)">$44,550</span></div>
                <div style="display:flex; gap:12px">
                  <button class="btn btn-secondary" style="height:64px; border-radius:20px; font-size:16px; flex:1">Guardar</button>
                  <button class="btn btn-primary" style="height:64px; border-radius:20px; font-size:20px; background:var(--success); flex:2; box-shadow:0 10px 20px rgba(16,185,129,0.2)">Cobrar</button>
                </div>
              </div>
            </div>
          </div>
        </div>`
      },

      // 8. WAITER PORTAL (Mobile)
      WaiterPortal: { dev: 'mobile', html: `
        <div style="background:var(--accent-teal); padding:48px 24px 32px; color:white; border-radius:0 0 40px 40px; box-shadow:0 10px 30px rgba(13,148,136,0.2)">
          <div class="flex-between" style="margin-bottom:24px">
            <h1 style="font-family:'Outfit'; font-size:36px; font-weight:800; margin:0">Mesa 4</h1>
            <div class="avatar" style="background:rgba(0,0,0,0.2); color:white">FV</div>
          </div>
          <input class="input" placeholder="Buscar producto..." style="background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.2); color:white; height:48px; border-radius:16px">
        </div>
        <div style="padding:24px; padding-bottom:120px">
          <div style="display:flex; gap:12px; overflow-x:auto; padding-bottom:16px; margin-bottom:16px">
            <div style="background:var(--text-primary); color:white; padding:8px 20px; border-radius:20px; font-weight:800; font-size:14px; white-space:nowrap">🍔 Platos Fuertes</div>
            <div style="background:white; border:1px solid var(--border); color:var(--text-primary); padding:8px 20px; border-radius:20px; font-weight:800; font-size:14px; white-space:nowrap">🥤 Bebidas</div>
          </div>
          <div class="card" style="margin-bottom:16px; padding:16px; display:flex; justify-content:space-between; align-items:center; border-radius:20px">
            <div><div style="font-family:'Outfit'; font-size:20px; font-weight:800">Hamb. Clásica</div><div style="color:var(--accent-teal); font-weight:800; font-size:16px; margin-top:4px">$18,000</div></div>
            <button style="width:48px; height:48px; border-radius:16px; background:var(--text-primary); color:white; border:none; font-size:20px; display:flex; align-items:center; justify-content:center; box-shadow:0 8px 16px rgba(0,0,0,0.1)">${icon('plus')}</button>
          </div>
          <div class="card" style="margin-bottom:16px; padding:16px; display:flex; justify-content:space-between; align-items:center; border-radius:20px">
            <div><div style="font-family:'Outfit'; font-size:20px; font-weight:800">Pizza Pepperoni</div><div style="color:var(--accent-teal); font-weight:800; font-size:16px; margin-top:4px">$24,000</div></div>
            <button style="width:48px; height:48px; border-radius:16px; background:var(--text-primary); color:white; border:none; font-size:20px; display:flex; align-items:center; justify-content:center; box-shadow:0 8px 16px rgba(0,0,0,0.1)">${icon('plus')}</button>
          </div>
        </div>
        <div style="position:fixed; bottom:40px; left:24px; right:24px; background:var(--text-primary); color:white; padding:20px 24px; border-radius:24px; display:flex; justify-content:space-between; align-items:center; box-shadow:0 20px 40px rgba(0,0,0,0.3)">
          <div><div style="font-weight:700; color:var(--text-muted); font-size:13px">3 Items</div><div style="font-family:'Outfit'; font-weight:800; font-size:24px">$40,500</div></div>
          <div style="font-weight:800; font-size:16px; background:var(--accent-teal); padding:10px 20px; border-radius:12px">Ver Orden</div>
        </div>
      `},

      // 9. PUBLIC MENU (Mobile)
      PublicMenu: { dev: 'mobile', html: `
        <div style="height:320px; background:linear-gradient(to bottom, transparent, #0F172A), url('https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600') center/cover; padding:40px 24px; display:flex; flex-direction:column; justify-content:flex-end">
          <h1 style="font-family:'Outfit'; font-size:56px; font-weight:900; color:white; line-height:1; letter-spacing:-0.04em">Rivelis</h1>
          <div style="color:white; font-weight:600; font-size:16px; margin-top:12px; opacity:0.9">Café & Brunch • Abierto hasta 10pm</div>
        </div>
        <div style="padding:24px; background:white; border-radius:32px 32px 0 0; margin-top:-32px; position:relative; min-height:600px">
          <input class="input" placeholder="¿Qué se te antoja?" style="height:56px; border-radius:20px; margin-bottom:32px; font-size:16px; box-shadow:var(--shadow-sm); border:2px solid var(--border)">
          
          <h2 style="font-family:'Outfit'; font-size:28px; font-weight:800; margin-bottom:20px">Recomendados</h2>
          
          <div style="background:white; border-radius:24px; padding:16px; display:flex; gap:20px; margin-bottom:20px; box-shadow:var(--shadow-md); border:1px solid var(--border)">
            <img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200" style="width:120px; height:120px; border-radius:16px; object-fit:cover">
            <div style="flex:1; display:flex; flex-direction:column; justify-content:center">
              <div style="font-family:'Outfit'; font-size:22px; font-weight:800; color:var(--text-primary); line-height:1.2">Hamb. Clásica</div>
              <div style="font-size:14px; color:var(--text-secondary); font-weight:500; margin-top:8px; line-height:1.4">Pan brioche, 150g res, queso, vegetales.</div>
              <div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center">
                <div style="font-family:'Outfit'; font-size:22px; font-weight:800; color:var(--accent-teal)">$18,000</div>
                <button style="width:40px; height:40px; border-radius:12px; background:var(--text-primary); color:white; border:none; display:flex; align-items:center; justify-content:center">${icon('plus')}</button>
              </div>
            </div>
          </div>
          
          <div style="background:white; border-radius:24px; padding:16px; display:flex; gap:20px; margin-bottom:20px; box-shadow:var(--shadow-md); border:1px solid var(--border)">
            <img src="https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?w=200" style="width:120px; height:120px; border-radius:16px; object-fit:cover">
            <div style="flex:1; display:flex; flex-direction:column; justify-content:center">
              <div style="font-family:'Outfit'; font-size:22px; font-weight:800; color:var(--text-primary); line-height:1.2">Pizza Pepperoni</div>
              <div style="font-size:14px; color:var(--text-secondary); font-weight:500; margin-top:8px; line-height:1.4">Masa artesanal, mozzarella, pepperoni.</div>
              <div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center">
                <div style="font-family:'Outfit'; font-size:22px; font-weight:800; color:var(--accent-teal)">$24,000</div>
                <button style="width:40px; height:40px; border-radius:12px; background:var(--text-primary); color:white; border:none; display:flex; align-items:center; justify-content:center">${icon('plus')}</button>
              </div>
            </div>
          </div>
        </div>`
      },

      // 10. PRODUCTS
      Products: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1">
            <div><h1 class="page-title">Catálogo de Productos</h1><p class="page-desc">Platos finales, precios y configuración de recetas.</p></div>
            <button class="btn btn-primary">${icon('plus')} Nuevo Producto</button>
          </div>
          <div class="grid-4 animate-in d-2">
            <div class="card"><div class="metric-label">Total Productos</div><div class="metric-val">45</div></div>
            <div class="card"><div class="metric-label">Categorías</div><div class="metric-val">8</div></div>
            <div class="card"><div class="metric-label">Sin Receta</div><div class="metric-val" style="color:var(--error)">3</div></div>
            <div class="card"><div class="metric-label">Stock Crítico</div><div class="metric-val" style="color:var(--warning)">2</div></div>
          </div>
          <div class="table-wrapper gap-section animate-in d-3">
            <table>
              <thead><tr><th>Producto</th><th>Categoría</th><th>Precio Venta</th><th>Costo / Margen</th><th>Stock (Porciones)</th><th>Acciones</th></tr></thead>
              <tbody>
                <tr>
                  <td><div class="flex-center"><img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=100" style="width:48px;height:48px;border-radius:12px;object-fit:cover"><div style="font-weight:800; font-size:16px; color:var(--text-primary)">Hamb. Clásica</div></div></td>
                  <td>Platos Fuertes</td>
                  <td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--text-primary)">$18,000</td>
                  <td><div style="font-weight:700; color:var(--text-secondary)">$6,500 <span class="badge bg-success" style="margin-left:8px">64%</span></div></td>
                  <td><div style="font-family:'Outfit'; font-weight:800; font-size:20px; color:var(--text-primary)">45</div></td>
                  <td><button class="btn btn-secondary" style="height:36px; padding:0 12px; font-size:13px">Editar</button></td>
                </tr>
                <tr>
                  <td><div class="flex-center"><img src="https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?w=100" style="width:48px;height:48px;border-radius:12px;object-fit:cover"><div style="font-weight:800; font-size:16px; color:var(--text-primary)">Pizza Pepperoni</div></div></td>
                  <td>Pizzas</td>
                  <td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--text-primary)">$24,000</td>
                  <td><div style="font-weight:700; color:var(--text-secondary)">$8,000 <span class="badge bg-success" style="margin-left:8px">66%</span></div></td>
                  <td><div style="font-family:'Outfit'; font-weight:800; font-size:20px; color:var(--text-primary)">32</div></td>
                  <td><button class="btn btn-secondary" style="height:36px; padding:0 12px; font-size:13px">Editar</button></td>
                </tr>
                <tr>
                  <td><div class="flex-center"><img src="https://images.unsplash.com/photo-1544145945-f90425340c7e?w=100" style="width:48px;height:48px;border-radius:12px;object-fit:cover"><div style="font-weight:800; font-size:16px; color:var(--text-primary)">Café Americano</div></div></td>
                  <td>Bebidas Calientes</td>
                  <td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--text-primary)">$4,500</td>
                  <td><div style="font-weight:700; color:var(--error)">Sin receta <span class="badge bg-error" style="margin-left:8px">--</span></div></td>
                  <td><div style="font-family:'Outfit'; font-weight:800; font-size:20px; color:var(--warning)">--</div></td>
                  <td><button class="btn btn-secondary" style="height:36px; padding:0 12px; font-size:13px; border-color:var(--error); color:var(--error)">Fijar Receta</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>`
      },

      // 11. INGREDIENTS
      Ingredients: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1">
            <div><h1 class="page-title">Materia Prima</h1><p class="page-desc">Inventario base e insumos.</p></div>
            <button class="btn btn-primary">${icon('plus')} Nuevo Insumo</button>
          </div>
          <div class="grid-4 animate-in d-2">
            <div class="card card-hover" style="border-left:4px solid var(--success)"><div class="metric-label">Tomate Chonto</div><div class="metric-val">$4,000<span style="font-size:14px; color:var(--text-muted)">/kg</span></div><div style="margin-top:16px; font-weight:800; color:var(--success)">12 kg disp.</div></div>
            <div class="card card-hover" style="border-left:4px solid var(--warning)"><div class="metric-label">Pan Brioche</div><div class="metric-val">$1,200<span style="font-size:14px; color:var(--text-muted)">/un</span></div><div style="margin-top:16px; font-weight:800; color:var(--warning)">15 un disp. (Bajo)</div></div>
            <div class="card card-hover" style="border-left:4px solid var(--error)"><div class="metric-label">Queso Mozzarella</div><div class="metric-val">$18,000<span style="font-size:14px; color:var(--text-muted)">/kg</span></div><div style="margin-top:16px; font-weight:800; color:var(--error)">0 kg disp. (Agotado)</div></div>
            <div class="card card-hover" style="border-left:4px solid var(--success)"><div class="metric-label">Carne Molida</div><div class="metric-val">$22,000<span style="font-size:14px; color:var(--text-muted)">/kg</span></div><div style="margin-top:16px; font-weight:800; color:var(--success)">8 kg disp.</div></div>
          </div>
          <div class="table-wrapper gap-section animate-in d-3">
            <table>
              <thead><tr><th>Insumo</th><th>Unidad Medida</th><th>Costo Unitario</th><th>Stock Actual</th><th>Acciones</th></tr></thead>
              <tbody>
                <tr><td style="font-weight:800; font-size:16px; color:var(--text-primary)">Tomate Chonto</td><td>Kilogramos (kg)</td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">$4,000</td><td><span class="badge bg-success">12</span></td><td><button class="btn btn-secondary" style="height:32px; padding:0 12px; font-size:12px">Ajustar Stock</button></td></tr>
                <tr><td style="font-weight:800; font-size:16px; color:var(--text-primary)">Pan Brioche</td><td>Unidad (un)</td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">$1,200</td><td><span class="badge bg-warning">15</span></td><td><button class="btn btn-secondary" style="height:32px; padding:0 12px; font-size:12px">Ajustar Stock</button></td></tr>
                <tr><td style="font-weight:800; font-size:16px; color:var(--text-primary)">Queso Mozzarella</td><td>Kilogramos (kg)</td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">$18,000</td><td><span class="badge bg-error">0</span></td><td><button class="btn btn-secondary" style="height:32px; padding:0 12px; font-size:12px">Ajustar Stock</button></td></tr>
              </tbody>
            </table>
          </div>
        </div>`
      },

      // 12. FINANCES HUB
      FinancesHub: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1"><div><h1 class="page-title">Centro Financiero</h1><p class="page-desc">Auditoría, cajas y rentabilidad.</p></div></div>
          <div class="grid-3 animate-in d-2">
            <div class="card card-hover" style="text-align:center; padding:48px; cursor:pointer" onclick="switchPage('Finances')">
              <div style="width:80px; height:80px; border-radius:24px; background:rgba(16,185,129,0.1); color:#10B981; display:flex; align-items:center; justify-content:center; margin:0 auto 24px">${icon('dollar-sign')}</div>
              <h3 style="font-family:'Outfit'; font-size:28px; font-weight:800; color:var(--text-primary)">Cajas y Turnos</h3><p style="color:var(--text-secondary); margin-top:8px; font-weight:600">Caja Activa • $1.5M Recaudado</p>
            </div>
            <div class="card card-hover" style="text-align:center; padding:48px; cursor:pointer" onclick="switchPage('Sales')">
              <div style="width:80px; height:80px; border-radius:24px; background:rgba(14,165,233,0.1); color:#0EA5E9; display:flex; align-items:center; justify-content:center; margin:0 auto 24px">${icon('history')}</div>
              <h3 style="font-family:'Outfit'; font-size:28px; font-weight:800; color:var(--text-primary)">Historial de Ventas</h3><p style="color:var(--text-secondary); margin-top:8px; font-weight:600">Facturas, cobros y métodos</p>
            </div>
            <div class="card card-hover" style="text-align:center; padding:48px; cursor:pointer" onclick="switchPage('Expenses')">
              <div style="width:80px; height:80px; border-radius:24px; background:rgba(239,68,68,0.1); color:#EF4444; display:flex; align-items:center; justify-content:center; margin:0 auto 24px">${icon('credit-card')}</div>
              <h3 style="font-family:'Outfit'; font-size:28px; font-weight:800; color:var(--text-primary)">Egresos y Gastos</h3><p style="color:var(--text-secondary); margin-top:8px; font-weight:600">Nómina, insumos, arriendos</p>
            </div>
          </div>
        </div>`
      },

      // 13. FINANCES (CAJAS)
      Finances: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1"><div><h1 class="page-title">Turno de Caja</h1><p class="page-desc">Monitoreo y cierre de la sesión actual.</p></div></div>
          <div class="grid-2 animate-in d-2">
            <div class="card" style="background:var(--text-primary); color:white; border:none; padding:40px">
              <div class="flex-between"><h3 style="font-family:'Outfit'; font-size:28px; font-weight:800">Caja Actual</h3><span class="badge" style="background:rgba(16,185,129,0.2); color:#10B981; font-size:14px">Abierta</span></div>
              <div style="margin-top:32px; padding-bottom:32px; border-bottom:1px solid rgba(255,255,255,0.1)">
                <div style="font-size:14px; color:#94A3B8; font-weight:800; letter-spacing:0.1em; text-transform:uppercase">Monto Esperado en Físico</div>
                <div style="font-family:'Outfit'; font-size:56px; font-weight:800; margin-top:8px; color:white; line-height:1">$1,550,000</div>
              </div>
              <div class="flex-between" style="margin-top:24px">
                <div><div style="font-size:12px; color:#94A3B8; font-weight:700">Base Apertura</div><div style="font-family:'Outfit'; font-size:24px; font-weight:800">$100,000</div></div>
                <div><div style="font-size:12px; color:#4ADE80; font-weight:700">Recaudos Efectivo</div><div style="font-family:'Outfit'; font-size:24px; font-weight:800; color:#4ADE80">+$1,450,000</div></div>
              </div>
              <button class="btn btn-primary" style="width:100%; height:56px; font-size:18px; margin-top:40px; background:var(--error); box-shadow:0 10px 20px rgba(239,68,68,0.2)">Cerrar Caja Físicamente</button>
            </div>
            <div class="card" style="padding:40px">
              <h3 class="section-title">Desglose de Todos los Recaudos</h3>
              <p style="color:var(--text-secondary); font-weight:600; margin-bottom:32px">Dinero ingresado por todos los canales en este turno.</p>
              <div style="display:flex; flex-direction:column; gap:20px">
                <div class="flex-between"><div class="flex-center"><div style="width:16px;height:16px;border-radius:6px;background:#10B981"></div><span style="font-weight:800; font-size:16px; color:var(--text-primary)">Efectivo</span></div><div style="font-family:'Outfit'; font-size:24px; font-weight:800; color:var(--text-primary)">$1,450,000</div></div>
                <div class="flex-between"><div class="flex-center"><div style="width:16px;height:16px;border-radius:6px;background:#3B82F6"></div><span style="font-weight:800; font-size:16px; color:var(--text-primary)">Tarjeta (Datafono)</span></div><div style="font-family:'Outfit'; font-size:24px; font-weight:800; color:var(--text-primary)">$600,000</div></div>
                <div class="flex-between"><div class="flex-center"><div style="width:16px;height:16px;border-radius:6px;background:#8B5CF6"></div><span style="font-weight:800; font-size:16px; color:var(--text-primary)">Transferencia / Nequi</span></div><div style="font-family:'Outfit'; font-size:24px; font-weight:800; color:var(--text-primary)">$400,000</div></div>
                <div class="flex-between"><div class="flex-center"><div style="width:16px;height:16px;border-radius:6px;background:#F59E0B"></div><span style="font-weight:800; font-size:16px; color:var(--text-primary)">Rappi / Uber</span></div><div style="font-family:'Outfit'; font-size:24px; font-weight:800; color:var(--text-primary)">$250,000</div></div>
              </div>
              <div class="flex-between" style="margin-top:32px; padding-top:24px; border-top:1px dashed var(--border)">
                <span style="font-weight:800; font-size:18px; color:var(--text-primary)">Total Ingresos</span>
                <span style="font-family:'Outfit'; font-size:32px; font-weight:800; color:var(--accent-teal)">$2,700,000</span>
              </div>
            </div>
          </div>
        </div>`
      },

      // 14. SALES HISTORY
      Sales: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1"><div><h1 class="page-title">Historial de Ventas</h1><p class="page-desc">Registro detallado de facturación.</p></div><button class="btn btn-primary">${icon('download')} Exportar CSV</button></div>
          <div class="table-wrapper animate-in d-2">
            <table>
              <thead><tr><th>Factura</th><th>Fecha</th><th>Cliente</th><th>Total</th><th>Medio de Pago</th><th>Estado</th></tr></thead>
              <tbody>
                <tr><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">#1030</td><td>Hoy, 14:20</td><td style="font-weight:700; color:var(--text-primary)">Carlos M.</td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">$36,000</td><td><span class="badge" style="background:#F1F5F9; color:var(--text-primary)">Efectivo</span></td><td><span class="badge bg-success">Cobrada</span></td></tr>
                <tr><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">#1029</td><td>Hoy, 14:05</td><td style="font-weight:700; color:var(--text-primary)">María P.</td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">$24,000</td><td><span class="badge" style="background:#F1F5F9; color:var(--text-primary)">Tarjeta</span></td><td><span class="badge bg-success">Cobrada</span></td></tr>
                <tr><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">#1028</td><td>Hoy, 13:45</td><td style="font-weight:700; color:var(--text-primary)">General</td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">$18,000</td><td><span class="badge" style="background:#F1F5F9; color:var(--text-primary)">Nequi</span></td><td><span class="badge bg-warning">Pendiente</span></td></tr>
                <tr><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">#1027</td><td>Hoy, 13:10</td><td style="font-weight:700; color:var(--text-primary)">Luis G.</td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--text-primary)">$42,000</td><td><span class="badge" style="background:#F1F5F9; color:var(--text-primary)">Rappi</span></td><td><span class="badge bg-success">Cobrada</span></td></tr>
              </tbody>
            </table>
          </div>
        </div>`
      },

      // 15. EXPENSES
      Expenses: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1"><div><h1 class="page-title">Egresos</h1><p class="page-desc">Registro de salidas de dinero operativas.</p></div><button class="btn btn-primary" style="background:var(--error); box-shadow:0 4px 12px rgba(239,68,68,0.2)">${icon('minus')} Registrar Gasto</button></div>
          <div class="grid-3 animate-in d-2">
            <div class="card card-hover" style="border-left:4px solid var(--error)"><div class="metric-label">Total Egresos (Mes)</div><div class="metric-val" style="color:var(--error)">$1,250,000</div></div>
            <div class="card card-hover"><div class="metric-label">Categoría Mayor Gasto</div><div class="metric-val" style="font-size:28px">Insumos (60%)</div></div>
            <div class="card card-hover"><div class="metric-label">Cantidad Transacciones</div><div class="metric-val">12</div></div>
          </div>
          <div class="table-wrapper gap-section animate-in d-3">
            <table>
              <thead><tr><th>Fecha</th><th>Descripción</th><th>Categoría</th><th>Monto</th></tr></thead>
              <tbody>
                <tr><td>Hoy, 09:00</td><td style="font-weight:800; color:var(--text-primary)">Compra Empaques (Cartón)</td><td><span class="badge" style="background:#F1F5F9; color:var(--text-primary)">Insumos</span></td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--error)">-$120,000</td></tr>
                <tr><td>Ayer, 18:30</td><td style="font-weight:800; color:var(--text-primary)">Pago Nómina Semanal (Carlos)</td><td><span class="badge" style="background:#F1F5F9; color:var(--text-primary)">Nómina</span></td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--error)">-$450,000</td></tr>
                <tr><td>May 28</td><td style="font-weight:800; color:var(--text-primary)">Servicio de Luz</td><td><span class="badge" style="background:#F1F5F9; color:var(--text-primary)">Servicios</span></td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--error)">-$280,000</td></tr>
              </tbody>
            </table>
          </div>
        </div>`
      },

      // 16. CUSTOMERS
      Customers: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1"><div><h1 class="page-title">Clientes (CRM)</h1><p class="page-desc">Directorio y valor del cliente a lo largo del tiempo (LTV).</p></div></div>
          <div class="grid-3 animate-in d-2">
            <div class="card card-hover"><div class="metric-label">Clientes Registrados</div><div class="metric-val">450</div></div>
            <div class="card card-hover"><div class="metric-label">Top Cliente (LTV)</div><div class="metric-val" style="color:var(--accent-teal)">$1.2M</div></div>
            <div class="card card-hover"><div class="metric-label">Frecuencia Promedio</div><div class="metric-val">2.5<span style="font-size:16px; color:var(--text-muted)"> visitas/mes</span></div></div>
          </div>
          <div class="table-wrapper gap-section animate-in d-3">
            <table>
              <thead><tr><th>Cliente</th><th>Teléfono / Contacto</th><th>Órdenes Totales</th><th>Total Gastado (LTV)</th><th>Última Visita</th></tr></thead>
              <tbody>
                <tr><td><div class="flex-center"><div class="avatar" style="background:var(--accent-teal)">MP</div><div style="font-weight:800; font-size:16px; color:var(--text-primary)">María Pérez <span class="badge bg-success" style="font-size:10px; margin-left:8px">VIP</span></div></div></td><td>+57 300 123 4567</td><td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--text-primary)">14</td><td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--accent-teal)">$450,000</td><td>Hoy</td></tr>
                <tr><td><div class="flex-center"><div class="avatar" style="background:var(--accent-blue)">LG</div><div style="font-weight:800; font-size:16px; color:var(--text-primary)">Luis González</div></div></td><td>+57 310 987 6543</td><td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--text-primary)">8</td><td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--accent-teal)">$220,000</td><td>Hace 2 días</td></tr>
                <tr><td><div class="flex-center"><div class="avatar" style="background:var(--accent-purple)">AR</div><div style="font-weight:800; font-size:16px; color:var(--text-primary)">Ana Ramírez</div></div></td><td>+57 315 555 1234</td><td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--text-primary)">3</td><td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--accent-teal)">$85,000</td><td>Hace 1 mes</td></tr>
              </tbody>
            </table>
          </div>
        </div>`
      },

      // 17. STAFF
      Staff: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1"><div><h1 class="page-title">Equipo (Staff)</h1><p class="page-desc">Gestión de roles y accesos.</p></div><button class="btn btn-primary">${icon('user-plus')} Nuevo Empleado</button></div>
          <div class="grid-3 animate-in d-2">
            <div class="card card-hover">
              <div class="flex-between" style="margin-bottom:20px"><div class="avatar" style="background:var(--text-primary)">FV</div><span class="badge" style="background:#F1F5F9; color:var(--text-primary)">Administrador</span></div>
              <div style="font-family:'Outfit'; font-size:24px; font-weight:800; color:var(--text-primary)">Fahida Vivas</div>
              <div style="font-size:14px; color:var(--text-muted); font-weight:700; margin-top:4px">Acceso total</div>
              <button class="btn btn-secondary" style="width:100%; margin-top:20px">Editar Rol</button>
            </div>
            <div class="card card-hover">
              <div class="flex-between" style="margin-bottom:20px"><div class="avatar" style="background:var(--accent-teal)">CA</div><span class="badge bg-teal">Mesero</span></div>
              <div style="font-family:'Outfit'; font-size:24px; font-weight:800; color:var(--text-primary)">Carlos A.</div>
              <div style="font-size:14px; color:var(--text-muted); font-weight:700; margin-top:4px">PIN POS: ****</div>
              <button class="btn btn-secondary" style="width:100%; margin-top:20px">Editar Rol</button>
            </div>
            <div class="card card-hover">
              <div class="flex-between" style="margin-bottom:20px"><div class="avatar" style="background:var(--error)">MA</div><span class="badge bg-error">Cocinero</span></div>
              <div style="font-family:'Outfit'; font-size:24px; font-weight:800; color:var(--text-primary)">Mario C.</div>
              <div style="font-size:14px; color:var(--text-muted); font-weight:700; margin-top:4px">Acceso a KDS</div>
              <button class="btn btn-secondary" style="width:100%; margin-top:20px">Editar Rol</button>
            </div>
          </div>
        </div>`
      },

      // 18. RESTAURANT SETTINGS
      Restaurant: { dev: 'desktop', html: `${sb}
        <div class="main-content">
          <div class="page-header animate-in d-1"><div><h1 class="page-title">Ajustes del Restaurante</h1><p class="page-desc">Configuración general y perfil del negocio.</p></div><button class="btn btn-primary" style="background:var(--success); box-shadow:0 4px 12px rgba(16,185,129,0.2)">Guardar Cambios</button></div>
          <div class="grid-2 animate-in d-2">
            <div class="card" style="display:flex; flex-direction:column; gap:20px">
              <h3 class="section-title">Información Básica</h3>
              <div><label style="font-weight:800; font-size:12px; color:var(--text-secondary); margin-bottom:8px; display:block; text-transform:uppercase; letter-spacing:0.1em">Nombre Comercial</label><input class="input" value="Rivelis"></div>
              <div><label style="font-weight:800; font-size:12px; color:var(--text-secondary); margin-bottom:8px; display:block; text-transform:uppercase; letter-spacing:0.1em">Razón Social / NIT</label><input class="input" value="NIT: 900.123.456-7"></div>
              <div><label style="font-weight:800; font-size:12px; color:var(--text-secondary); margin-bottom:8px; display:block; text-transform:uppercase; letter-spacing:0.1em">Dirección</label><input class="input" value="Calle 123 #45-67"></div>
            </div>
            <div class="card" style="display:flex; flex-direction:column; gap:20px">
              <h3 class="section-title">Configuración Operativa</h3>
              <div><label style="font-weight:800; font-size:12px; color:var(--text-secondary); margin-bottom:8px; display:block; text-transform:uppercase; letter-spacing:0.1em">Número de Mesas Totales</label><input class="input" type="number" value="24"></div>
              <div><label style="font-weight:800; font-size:12px; color:var(--text-secondary); margin-bottom:8px; display:block; text-transform:uppercase; letter-spacing:0.1em">Moneda Principal</label><select class="input" style="width:100%"><option>COP ($)</option><option>USD ($)</option></select></div>
              <div><label style="font-weight:800; font-size:12px; color:var(--text-secondary); margin-bottom:8px; display:block; text-transform:uppercase; letter-spacing:0.1em">% Impuesto Pordefecto</label><input class="input" value="8%"></div>
            </div>
          </div>
        </div>`
      },

      // 19. LOGIN
      Login: { dev: 'desktop', html: `
        <div style="height:100vh; display:flex; align-items:center; justify-content:center; background:linear-gradient(135deg, #07101A, #0F172A)">
          <div class="card animate-in d-1" style="width:480px; padding:56px 48px; border-radius:40px; box-shadow:0 25px 50px rgba(0,0,0,0.5); text-align:center; background:rgba(255,255,255,0.95); backdrop-filter:blur(20px); border:1px solid rgba(255,255,255,0.2)">
            <div style="width:72px; height:72px; background:linear-gradient(135deg, var(--accent-teal), var(--accent-blue)); border-radius:20px; margin:0 auto 32px; box-shadow:0 10px 20px rgba(13,148,136,0.3)"></div>
            <h1 style="font-family:'Outfit'; font-size:40px; font-weight:900; margin-bottom:8px; color:var(--text-primary); letter-spacing:-0.04em">Rivelis.</h1>
            <p style="color:var(--text-secondary); font-weight:600; font-size:16px; margin-bottom:40px">Inicia sesión en tu dashboard operativo</p>
            
            <div style="display:flex; flex-direction:column; gap:16px; text-align:left">
              <div><label style="font-weight:800; font-size:12px; color:var(--text-secondary); margin-bottom:8px; display:block; text-transform:uppercase; letter-spacing:0.1em">Correo Electrónico</label><input class="input" placeholder="admin@rivelis.com" style="height:56px; border-radius:16px"></div>
              <div><label style="font-weight:800; font-size:12px; color:var(--text-secondary); margin-bottom:8px; display:block; text-transform:uppercase; letter-spacing:0.1em">Contraseña</label><input class="input" type="password" placeholder="••••••••" style="height:56px; border-radius:16px"></div>
            </div>
            
            <button class="btn btn-primary" style="width:100%; height:64px; border-radius:20px; font-size:18px; margin-top:40px; box-shadow:0 10px 20px rgba(15,23,42,0.15)">Ingresar al sistema</button>
            <div style="margin-top:24px; color:var(--accent-teal); font-weight:700; cursor:pointer">¿Olvidaste tu contraseña?</div>
          </div>
        </div>`
      }
    };

    function switchPage(pageId) {
      const page = pages[pageId];
      const wrapper = document.getElementById('device-wrapper');
      const root = document.getElementById('app-root');
      wrapper.className = page.dev === 'mobile' ? 'device-mobile' : 'device-desktop';
      root.style.opacity = 0;
      setTimeout(() => {
        root.innerHTML = page.html;
        if (window.lucide) lucide.createIcons();
        root.style.transition = 'opacity 0.4s ease';
        root.style.opacity = 1;
      }, 300);
    }
    window.onload = () => switchPage(document.getElementById('page-select').value);
  </script>
</body>
</html>
"""

with open("design-proposal.html", "w", encoding="utf-8") as f:
    f.write(html_template)

print("design-proposal.html generated with 19 ultra high-fidelity mockups and fake data.")
