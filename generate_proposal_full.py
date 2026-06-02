import json

html_template = """<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Rivelis Pro Max - 19 Views</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <script src="https://unpkg.com/lucide@latest"></script>
  <style>
    :root {
      --bg-sidebar: #07101A; --bg-main: #F2F5F8; --bg-card: #FFFFFF;
      --border: #E2E8F0; --text-primary: #0F172A; --text-secondary: #64748B; --text-muted: #94A3B8;
      --accent-teal: #0D9488; --accent-blue: #2563EB;
      --success: #16A34A; --warning: #D97706; --error: #DC2626; --info: #0EA5E9;
      --sidebar-text: #CBD5E1; --sidebar-active: #FFFFFF; --sidebar-hover: #0F2236;
      --spring: cubic-bezier(0.175, 0.885, 0.32, 1.275);
      --shadow-sm: 0 2px 4px rgba(15, 23, 42, 0.04);
      --shadow-md: 0 4px 6px -1px rgba(15, 23, 42, 0.06), 0 2px 4px -1px rgba(15, 23, 42, 0.04);
      --shadow-lg: 0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -2px rgba(15, 23, 42, 0.04);
      --shadow-xl: 0 20px 25px -5px rgba(15, 23, 42, 0.1), 0 10px 10px -5px rgba(15, 23, 42, 0.04);
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Manrope', sans-serif; background-color: var(--bg-main); color: var(--text-primary);
      font-size: 14px; line-height: 1.5; -webkit-font-smoothing: antialiased; overflow-x: hidden;
      background-image: radial-gradient(at 0% 0%, rgba(13,148,136,0.03) 0px, transparent 50%), radial-gradient(at 100% 0%, rgba(37,99,235,0.03) 0px, transparent 50%); background-attachment: fixed;
    }
    #proposal-ui {
      position: fixed; bottom: 24px; right: 24px; background: rgba(255, 255, 255, 0.9); backdrop-filter: blur(20px);
      padding: 24px; border-radius: 20px; box-shadow: var(--shadow-xl), 0 0 0 1px rgba(255,255,255,0.8) inset;
      z-index: 9999; display: flex; flex-direction: column; gap: 16px; border: 1px solid rgba(226, 232, 240, 0.8); width: 320px;
      transition: transform 0.4s var(--spring);
    }
    #proposal-ui:hover { transform: translateY(-8px); }
    .ui-header { font-family: 'Outfit'; font-weight: 800; font-size: 18px; color: var(--text-primary); letter-spacing:-0.02em;}
    select { padding: 14px; border-radius: 12px; border: 2px solid var(--border); width: 100%; outline: none; font-family: 'Manrope'; font-size: 14px; font-weight: 600; background: var(--bg-card); cursor: pointer; transition: all 0.2s; color: var(--text-primary); box-shadow: var(--shadow-sm); }
    #device-wrapper { transition: all 0.6s var(--spring); position: relative; margin: 0 auto; overflow-x: hidden; overflow-y: auto; }
    .device-desktop { width: 100vw; height: 100vh; }
    .device-mobile { width: 390px !important; height: 844px !important; margin: 40px auto; border: 14px solid #0F172A; border-radius: 44px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); background: var(--bg-main); overflow: hidden; position:relative; }
    .page-title { font-family: 'Outfit'; font-size: 36px; font-weight: 800; color: var(--text-primary); letter-spacing: -0.03em; line-height:1.1;}
    .page-desc { font-size: 15px; color: var(--text-secondary); margin-top: 8px; font-weight: 500;}
    .section-title { font-family: 'Outfit'; font-size: 20px; font-weight: 700; color: var(--text-primary); letter-spacing: -0.02em; margin-bottom: 6px; }
    .sidebar { position: fixed; left: 0; top: 0; bottom: 0; width: 260px; background: var(--bg-sidebar); display: flex; flex-direction: column; z-index: 100; box-shadow: 4px 0 24px rgba(0,0,0,0.1); }
    .device-mobile .sidebar { display: none; }
    .sidebar-logo { padding: 32px 24px; color: white; font-family: 'Outfit'; font-weight: 800; font-size: 28px; display: flex; align-items: center; gap: 14px; }
    .sidebar-logo-icon { width: 36px; height: 36px; background: linear-gradient(135deg, var(--accent-teal), var(--accent-blue)); border-radius: 10px; }
    .sidebar-nav { flex: 1; padding: 0 16px; overflow-y: auto; margin-top: 8px;}
    .nav-item { display: flex; align-items: center; padding: 14px 16px; color: var(--sidebar-text); text-decoration: none; border-radius: 12px; margin-bottom: 4px; transition: all 0.2s ease; cursor: pointer; font-weight: 600; font-size: 14px; position: relative; }
    .nav-item:hover { background: var(--sidebar-hover); color: var(--sidebar-active); transform: translateX(4px); }
    .nav-item.active { background: rgba(255,255,255,0.08); color: var(--sidebar-active); }
    .nav-item.active::before { content:''; position:absolute; left:-16px; top:12px; bottom:12px; width:4px; background:var(--accent-teal); border-radius:0 4px 4px 0; }
    .nav-item i { margin-right: 14px; width: 20px; height: 20px; opacity: 0.7; }
    .nav-item.active i { opacity: 1; color: var(--accent-teal); }
    .sidebar-profile { padding: 24px; border-top: 1px solid rgba(255,255,255,0.05); display: flex; align-items: center; color: var(--sidebar-text); cursor:pointer; background:rgba(0,0,0,0.2);}
    .main-content { margin-left: 260px; padding: 48px; min-height: 100vh; position: relative; }
    .device-mobile .main-content { margin-left: 0; padding: 24px; padding-top:60px; padding-bottom: 100px; min-height: auto; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 32px; border-bottom: 2px solid var(--border); margin-bottom: 40px; }
    .card { background: var(--bg-card); border-radius: 24px; padding: 32px; border: 1px solid rgba(226, 232, 240, 0.9); box-shadow: var(--shadow-md); transition: all 0.4s var(--spring); position: relative; overflow: hidden; }
    .card::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 6px; background: linear-gradient(90deg, var(--accent-teal), var(--accent-blue)); opacity: 0; transition: opacity 0.4s; }
    .device-mobile .card { margin-bottom: 20px; padding: 24px; border-radius: 20px; }
    .card.hoverable:hover { transform: translateY(-6px); box-shadow: var(--shadow-xl); border-color: rgba(13, 148, 136, 0.3); }
    .card.hoverable:hover::before { opacity: 1; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 24px; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 10px; padding: 0 24px; height: 48px; border-radius: 14px; font-family: 'Manrope'; font-weight: 700; font-size: 15px; cursor: pointer; border: none; transition: all 0.3s var(--spring); }
    .btn-primary { background: var(--text-primary); color: white; box-shadow: 0 8px 16px rgba(15, 23, 42, 0.15); }
    .btn-primary:hover { transform: translateY(-3px); box-shadow: 0 12px 20px rgba(15, 23, 42, 0.25); background: black; }
    .btn-secondary { background: white; border: 2px solid var(--border); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .btn-secondary:hover { background: #F8FAFC; border-color: #CBD5E1; transform: translateY(-2px); box-shadow: var(--shadow-md); }
    @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
    .animate-in { animation: slideUp 0.6s var(--spring) forwards; opacity: 0; }
    .table-container { background: white; border-radius: 24px; border: 1px solid var(--border); box-shadow: var(--shadow-md); overflow:hidden;}
    table { width: 100%; border-collapse: collapse; }
    th { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: var(--text-muted); padding: 20px 24px; text-align: left; background: #F8FAFC; border-bottom: 2px solid var(--border); }
    td { padding: 20px 24px; font-size: 15px; font-weight: 600; border-bottom: 1px solid var(--border); vertical-align: middle; }
    tbody tr:hover { background: #F1F5F9; }
  </style>
</head>
<body>
  <div id="proposal-ui">
    <div class="ui-header">Rivelis Pro Max ✨</div>
    <div style="font-size:13px; color:var(--text-secondary); margin-top:-8px; font-weight:500">19 Vistas Completas.</div>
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
          <div class="nav-item">${icon('layout-dashboard')} Dashboard</div>
          <div class="nav-item">${icon('shopping-bag')} Órdenes</div>
          <div class="nav-item">${icon('calculator')} POS</div>
          <div class="nav-item">${icon('chef-hat')} Cocina</div>
          <div class="nav-item">${icon('package')} Productos</div>
          <div class="nav-item">${icon('pie-chart')} Finanzas</div>
        </div>
      </div>
    `;

    const pages = {
      Dashboard: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Dashboard</h1><p class="page-desc">Vista general.</p></div></div><div class="grid-4"><div class="card" style="background:var(--text-primary); color:white"><div style="font-size:12px; color:#94A3B8; font-weight:800; letter-spacing:0.1em; text-transform:uppercase">Ingresos Brutos</div><div style="font-family:'Outfit'; font-size:36px; font-weight:800; margin-top:8px">$4.5M</div></div><div class="card hoverable"><div style="font-size:12px; color:var(--text-muted); font-weight:800; letter-spacing:0.1em; text-transform:uppercase">Órdenes</div><div style="font-family:'Outfit'; font-size:36px; font-weight:800; margin-top:8px">128</div></div><div class="card hoverable"><div style="font-size:12px; color:var(--text-muted); font-weight:800; letter-spacing:0.1em; text-transform:uppercase">Ticket Prom.</div><div style="font-family:'Outfit'; font-size:36px; font-weight:800; margin-top:8px">$35K</div></div><div class="card hoverable"><div style="font-size:12px; color:var(--text-muted); font-weight:800; letter-spacing:0.1em; text-transform:uppercase">Pendiente</div><div style="font-family:'Outfit'; font-size:36px; font-weight:800; margin-top:8px; color:var(--warning)">$120K</div></div></div></div>` },
      
      Analytics: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Analytics</h1><p class="page-desc">Métricas profundas y gráficas.</p></div><button class="btn btn-secondary">${icon('filter')} Rango: Este Mes</button></div><div class="grid-2"><div class="card"><h3 class="section-title">Ventas vs. Gastos</h3><div style="height:200px; background:linear-gradient(180deg, rgba(34,197,94,0.2) 0%, transparent 100%); border-bottom:4px solid #22C55E; border-radius:16px; margin-top:20px; display:flex; align-items:flex-end"><div style="width:100%; text-align:center; padding:16px; font-weight:800; color:#22C55E">Gráfica de Área</div></div></div><div class="card"><h3 class="section-title">Canales de Venta</h3><div style="display:flex; justify-content:center; align-items:center; height:200px"><div style="width:140px; height:140px; border-radius:50%; border:20px solid var(--accent-teal); border-right-color:var(--accent-blue)"></div></div></div></div></div>` },

      OperationsHub: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Operations Hub</h1><p class="page-desc">Centro de control operativo.</p></div></div><div class="grid-3"><div class="card hoverable" style="text-align:center; padding:48px"><div style="width:64px; height:64px; border-radius:20px; background:rgba(37,99,235,0.1); color:#2563EB; display:flex; align-items:center; justify-content:center; margin:0 auto 24px">${icon('shopping-bag')}</div><h3 style="font-family:'Outfit'; font-size:24px; font-weight:800">Órdenes</h3></div><div class="card hoverable" style="text-align:center; padding:48px"><div style="width:64px; height:64px; border-radius:20px; background:rgba(13,148,136,0.1); color:#0D9488; display:flex; align-items:center; justify-content:center; margin:0 auto 24px">${icon('truck')}</div><h3 style="font-family:'Outfit'; font-size:24px; font-weight:800">Delivery</h3></div><div class="card hoverable" style="text-align:center; padding:48px"><div style="width:64px; height:64px; border-radius:20px; background:rgba(220,38,38,0.1); color:#DC2626; display:flex; align-items:center; justify-content:center; margin:0 auto 24px">${icon('chef-hat')}</div><h3 style="font-family:'Outfit'; font-size:24px; font-weight:800">Cocina (KDS)</h3></div></div></div>` },

      Orders: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Gestión de Órdenes</h1><p class="page-desc">Kanban de pedidos.</p></div><button class="btn btn-primary">${icon('plus')} Nueva Orden</button></div><div style="display:flex; gap:24px"><div style="flex:1; background:rgba(255,255,255,0.5); padding:24px; border-radius:24px; border:2px dashed var(--border)"><h3 style="font-family:'Outfit'; font-weight:800; margin-bottom:16px"><span style="color:var(--info)">●</span> Nuevas</h3><div class="card hoverable" style="padding:20px"><div style="display:flex; justify-content:space-between"><span style="color:var(--info); font-weight:800; font-size:12px; background:rgba(14,165,233,0.1); padding:4px 12px; border-radius:8px">Mesa 4</span><b>#1030</b></div><div style="font-size:16px; font-weight:700; margin-top:16px">2x Hamb. Clásica</div></div></div><div style="flex:1; background:rgba(255,255,255,0.5); padding:24px; border-radius:24px; border:2px dashed var(--border)"><h3 style="font-family:'Outfit'; font-weight:800; margin-bottom:16px"><span style="color:var(--warning)">●</span> En Cocina</h3><div class="card hoverable" style="padding:20px; border-left:4px solid var(--warning)"><div style="display:flex; justify-content:space-between"><span style="color:var(--warning); font-weight:800; font-size:12px; background:rgba(217,119,6,0.1); padding:4px 12px; border-radius:8px">Delivery</span><b>#1029</b></div><div style="font-size:16px; font-weight:700; margin-top:16px">1x Ensalada César</div><div style="color:var(--error); font-size:13px; font-weight:800; margin-top:8px">Sin crutones</div></div></div><div style="flex:1; background:rgba(255,255,255,0.5); padding:24px; border-radius:24px; border:2px dashed var(--border)"><h3 style="font-family:'Outfit'; font-weight:800; margin-bottom:16px"><span style="color:var(--success)">●</span> Listas</h3></div></div></div>` },

      DeliveryPortal: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Delivery Portal</h1><p class="page-desc">Asignación a mensajería externa e interna.</p></div></div><div class="grid-2"><div class="card"><h3 class="section-title">Pedidos por Despachar</h3><div class="card hoverable" style="background:#F8FAFC; box-shadow:none; border:1px solid var(--border); margin-top:16px"><div style="display:flex; justify-content:space-between; margin-bottom:12px"><b style="font-size:18px">#1025</b><span style="color:var(--success); font-weight:800">Listo</span></div><p><b>Dir:</b> Calle 123 #45-67</p><div style="display:flex; gap:12px; margin-top:16px"><button class="btn btn-primary" style="flex:1">Rappi</button><button class="btn btn-secondary" style="flex:1">Interno</button></div></div></div><div class="card"><h3 class="section-title">Motorizados Activos</h3><div style="display:flex; align-items:center; gap:16px; margin-top:24px"><div class="avatar" style="background:#10B981">CA</div><div><div style="font-weight:800; font-size:16px">Carlos (Interno)</div><div style="color:#10B981; font-weight:700; font-size:13px">Disponible</div></div></div></div></div></div>` },

      Kitchen: { dev: 'desktop', html: `<div style="background:#0F172A; min-height:100vh; padding:32px; color:white"><div style="display:flex; justify-content:space-between; margin-bottom:40px"><h1 style="font-family:'Outfit'; font-size:48px; font-weight:800; margin:0">KDS <span style="color:#3B82F6">• Estación Caliente</span></h1><div style="font-size:32px; font-family:'Outfit'; font-weight:800; color:#94A3B8">12:45 PM</div></div><div style="display:flex; gap:32px"><div style="flex:1; background:#1E293B; border-radius:32px; padding:32px; border:2px solid #334155; box-shadow:0 25px 50px -12px rgba(0,0,0,0.5)"><div style="display:flex; justify-content:space-between; margin-bottom:24px"><span style="font-family:'Outfit'; font-size:40px; font-weight:800">#1030</span><span style="background:rgba(220,38,38,0.2); color:#EF4444; padding:8px 24px; border-radius:16px; font-weight:800; font-size:24px">14:20</span></div><div style="font-size:28px; font-weight:700; line-height:1.6"><div style="margin-bottom:16px"><span style="color:#3B82F6">2x</span> Hamb. Clásica</div><div style="color:#F59E0B"><span style="color:#F59E0B">1x</span> Hamb. Clásica <br><span style="font-size:20px; margin-left:48px; color:#FCD34D">↳ SIN CEBOLLA</span></div></div><button style="width:100%; height:80px; margin-top:40px; background:#22C55E; color:white; font-family:'Outfit'; font-weight:800; font-size:28px; border:none; border-radius:20px">MARCAR LISTO</button></div></div></div>` },

      WaiterPOS: { dev: 'desktop', html: `${sb}<div class="main-content" style="padding-top:32px; height:100vh; overflow:hidden; display:flex; flex-direction:column"><div class="page-header" style="padding-bottom:16px; margin-bottom:24px"><div><h1 class="page-title">POS: Mesa 4</h1></div><button class="btn btn-secondary">${icon('user')} Cliente</button></div><div style="display:flex; gap:32px; height:100%"><div style="flex:1; overflow-y:auto"><div style="display:grid; grid-template-columns:1fr 1fr; gap:20px"><div class="card hoverable" style="text-align:center; padding:16px"><img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200" style="width:100%; height:120px; border-radius:16px; object-fit:cover; margin-bottom:12px"><div style="font-family:'Outfit'; font-size:18px; font-weight:800">Hamb. Clásica</div><div style="color:var(--accent-teal); font-weight:800; font-size:18px">$18,000</div></div></div></div><div style="width:400px; background:white; border-radius:32px 32px 0 0; border:1px solid var(--border); display:flex; flex-direction:column"><div style="padding:24px; background:#F8FAFC; border-bottom:1px solid var(--border)"><h3 style="font-family:'Outfit'; font-size:24px; font-weight:800">Orden #1030</h3></div><div style="flex:1; padding:24px"><div style="display:flex; justify-content:space-between"><div style="font-family:'Outfit'; font-size:18px; font-weight:800">2x Hamb. Clásica</div><div style="font-weight:800; font-size:18px">$36,000</div></div></div><div style="padding:32px; border-top:1px dashed var(--border)"><div style="display:flex; justify-content:space-between; margin-bottom:24px"><span style="font-family:'Outfit'; font-size:32px; font-weight:800">Total</span><span style="font-family:'Outfit'; font-size:32px; font-weight:800; color:var(--accent-teal)">$36,000</span></div><button class="btn btn-primary" style="width:100%; height:64px; border-radius:20px; font-size:20px; background:#16A34A">Cobrar Orden</button></div></div></div></div>` },

      WaiterPortal: { dev: 'mobile', html: `<div style="background:var(--accent-teal); padding:32px 24px; color:white; border-radius:0 0 32px 32px"><h1 style="font-family:'Outfit'; font-size:32px; font-weight:800; margin-bottom:8px">Toma de Pedido</h1><div style="font-weight:600; opacity:0.9">Mesa 4</div></div><div style="padding:24px"><div class="card hoverable" style="margin-bottom:16px; padding:16px; display:flex; justify-content:space-between; align-items:center"><div style="font-family:'Outfit'; font-size:20px; font-weight:800">Hamb. Clásica</div><button style="width:40px; height:40px; border-radius:12px; background:var(--text-primary); color:white; border:none">${icon('plus')}</button></div></div>` },

      PublicMenu: { dev: 'mobile', html: `<div style="height:280px; background:linear-gradient(to bottom, transparent, #0F172A), url('https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600') center/cover; padding:32px 24px; display:flex; flex-direction:column; justify-content:flex-end"><h1 style="font-family:'Outfit'; font-size:48px; font-weight:800; color:white; line-height:1">Rivelis</h1><div style="color:white; font-weight:600; font-size:16px; margin-top:8px">Café & Brunch</div></div><div style="padding:24px"><h2 style="font-family:'Outfit'; font-size:28px; font-weight:800; margin-bottom:20px">Populares</h2><div class="card hoverable" style="display:flex; gap:20px; padding:16px; margin-bottom:16px"><img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200" style="width:100px; height:100px; border-radius:16px; object-fit:cover"><div style="flex:1; display:flex; flex-direction:column; justify-content:center"><div style="font-family:'Outfit'; font-size:20px; font-weight:800">Avocado Toast</div><div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center"><div style="font-family:'Outfit'; font-size:20px; font-weight:800; color:var(--accent-teal)">$12,000</div><button style="width:40px; height:40px; border-radius:12px; background:var(--text-primary); color:white; border:none">${icon('plus')}</button></div></div></div></div>` },

      Products: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Productos</h1><p class="page-desc">Catálogo y recetas.</p></div><button class="btn btn-primary">${icon('plus')} Crear Producto</button></div><div class="table-container"><table><thead><tr><th>Producto</th><th>Precio</th><th>Costo</th><th>Stock</th><th></th></tr></thead><tbody><tr><td><div style="display:flex; align-items:center; gap:16px"><img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=100" style="width:48px; height:48px; border-radius:12px; object-fit:cover"><div style="font-weight:800; font-size:16px">Hamburguesa</div></div></td><td style="font-family:'Outfit'; font-weight:800; font-size:18px">$18,000</td><td style="color:var(--text-muted); font-weight:600">$6,500</td><td><span style="font-weight:800; font-size:18px">45</span> disp.</td><td><button class="btn btn-secondary">Editar</button></td></tr></tbody></table></div></div>` },

      Ingredients: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Ingredientes</h1><p class="page-desc">Materia prima y costos por unidad.</p></div><button class="btn btn-primary">${icon('plus')} Nuevo Ingrediente</button></div><div class="grid-3"><div class="card hoverable"><div class="card-label">Tomate Chonto</div><div class="card-value">$4,000<span style="font-size:14px; color:var(--text-muted)">/kg</span></div><div style="margin-top:16px; font-weight:700; color:var(--success)">Stock: 12 kg</div></div><div class="card hoverable"><div class="card-label">Pan Brioche</div><div class="card-value">$1,200<span style="font-size:14px; color:var(--text-muted)">/un</span></div><div style="margin-top:16px; font-weight:700; color:var(--warning)">Stock: 15 un (Crítico)</div></div></div></div>` },

      FinancesHub: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Finances Hub</h1><p class="page-desc">Control financiero y contabilidad.</p></div></div><div class="grid-3"><div class="card hoverable" style="text-align:center; padding:48px"><div style="width:64px; height:64px; border-radius:20px; background:rgba(34,197,94,0.1); color:#16A34A; display:flex; align-items:center; justify-content:center; margin:0 auto 24px">${icon('dollar-sign')}</div><h3 style="font-family:'Outfit'; font-size:24px; font-weight:800">Cajas y Turnos</h3></div><div class="card hoverable" style="text-align:center; padding:48px"><div style="width:64px; height:64px; border-radius:20px; background:rgba(217,119,6,0.1); color:#D97706; display:flex; align-items:center; justify-content:center; margin:0 auto 24px">${icon('history')}</div><h3 style="font-family:'Outfit'; font-size:24px; font-weight:800">Historial de Ventas</h3></div><div class="card hoverable" style="text-align:center; padding:48px"><div style="width:64px; height:64px; border-radius:20px; background:rgba(220,38,38,0.1); color:#DC2626; display:flex; align-items:center; justify-content:center; margin:0 auto 24px">${icon('credit-card')}</div><h3 style="font-family:'Outfit'; font-size:24px; font-weight:800">Egresos</h3></div></div></div>` },

      Finances: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Finanzas (Turno Caja)</h1></div></div><div class="grid-2"><div class="card" style="background:var(--text-primary); color:white"><h3 style="font-family:'Outfit'; font-size:24px; font-weight:800; margin-bottom:24px">Caja Actual</h3><div style="font-family:'Outfit'; font-size:48px; font-weight:800">$1,550,000</div><button class="btn btn-primary" style="background:var(--error); margin-top:32px; width:100%">Cerrar Turno</button></div><div class="card"><h3 class="section-title">Medios de Pago</h3><div style="font-family:'Outfit'; font-size:24px; font-weight:800; margin-top:16px; color:#10B981">Efectivo: $450,000</div><div style="font-family:'Outfit'; font-size:24px; font-weight:800; margin-top:16px; color:#3B82F6">Tarjeta: $600,000</div></div></div></div>` },

      Sales: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Historial de Ventas</h1></div><button class="btn btn-secondary">${icon('download')} Exportar CSV</button></div><div class="table-container"><table><thead><tr><th>Factura</th><th>Fecha</th><th>Cliente</th><th>Total</th><th>Estado</th></tr></thead><tbody><tr><td style="font-weight:800">#1030</td><td>Hoy, 14:20</td><td>Carlos M.</td><td style="font-family:'Outfit'; font-weight:800; font-size:16px">$36,000</td><td><span class="badge" style="background:rgba(34,197,94,0.1); color:#16A34A">Pagada</span></td></tr></tbody></table></div></div>` },

      Expenses: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Egresos</h1><p class="page-desc">Registro de gastos operativos.</p></div><button class="btn btn-primary" style="background:var(--error)">${icon('minus')} Registrar Gasto</button></div><div class="grid-3"><div class="card hoverable"><div class="card-label">Total Egresos (Mes)</div><div class="card-value" style="color:var(--error)">$1.2M</div></div></div><div class="table-container section-gap"><table><thead><tr><th>Descripción</th><th>Categoría</th><th>Monto</th></tr></thead><tbody><tr><td style="font-weight:800">Compra Empaques</td><td>Insumos</td><td style="font-family:'Outfit'; font-weight:800; font-size:16px; color:var(--error)">-$120,000</td></tr></tbody></table></div></div>` },

      Customers: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Clientes</h1></div></div><div class="table-container"><table><thead><tr><th>Nombre</th><th>Teléfono</th><th>Órdenes</th><th>Total Gastado (LTV)</th></tr></thead><tbody><tr><td><div style="font-weight:800; font-size:16px">María Pérez</div></td><td>+57 300 123 4567</td><td style="font-family:'Outfit'; font-weight:800; font-size:18px">14</td><td style="font-family:'Outfit'; font-weight:800; font-size:18px; color:var(--accent-teal)">$450,000</td></tr></tbody></table></div></div>` },

      Staff: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Equipo (Staff)</h1></div><button class="btn btn-primary">${icon('plus')} Nuevo Empleado</button></div><div class="grid-3"><div class="card hoverable"><div style="display:flex; justify-content:space-between; margin-bottom:16px"><div class="avatar" style="background:var(--accent-teal)">CA</div><span class="badge" style="background:rgba(13,148,136,0.1); color:var(--accent-teal)">Mesero</span></div><div style="font-family:'Outfit'; font-size:20px; font-weight:800">Carlos A.</div><div style="font-size:14px; color:var(--text-muted); font-weight:600; margin-top:4px">Pin: ****</div></div></div></div>` },

      Restaurant: { dev: 'desktop', html: `${sb}<div class="main-content"><div class="page-header"><div><h1 class="page-title">Ajustes del Restaurante</h1></div><button class="btn btn-primary">Guardar Cambios</button></div><div class="grid-2"><div class="card"><h3 class="section-title">Información Básica</h3><input class="input" value="Rivelis" style="margin-top:16px; margin-bottom:16px"><input class="input" value="NIT: 900.123.456-7"></div><div class="card"><h3 class="section-title">Configuración de Mesas</h3><input class="input" value="24" style="margin-top:16px"></div></div></div>` },

      Login: { dev: 'desktop', html: `<div style="height:100vh; display:flex; align-items:center; justify-content:center; background:linear-gradient(135deg, #07101A, #1E293B)"><div class="card" style="width:440px; padding:48px; border-radius:32px; box-shadow:0 25px 50px rgba(0,0,0,0.5); text-align:center"><div style="width:64px; height:64px; background:linear-gradient(135deg, var(--accent-teal), var(--accent-blue)); border-radius:20px; margin:0 auto 32px"></div><h1 style="font-family:'Outfit'; font-size:36px; font-weight:800; margin-bottom:8px">Rivelis.</h1><p style="color:var(--text-secondary); font-weight:600; margin-bottom:32px">Inicia sesión en tu dashboard</p><input class="input" placeholder="Correo electrónico" style="margin-bottom:16px"><input class="input" type="password" placeholder="Contraseña" style="margin-bottom:32px"><button class="btn btn-primary" style="width:100%; height:56px; border-radius:16px; font-size:18px">Ingresar</button></div></div>` }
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

print("design-proposal.html re-written successfully via python script with all 19 views.")
