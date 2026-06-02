import json

html_template = """<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Rivelis Pro Max Design - 19 Views</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <script src="https://unpkg.com/lucide@latest"></script>
  <style>
    :root {
      /* STRICT TOKENS FROM USER */
      --bg-sidebar: #07101A;
      --bg-main: #F2F5F8;
      --bg-card: #FFFFFF;
      --border: #E2E8F0;
      --text-primary: #0F172A;
      --text-secondary: #64748B;
      --text-muted: #94A3B8;
      
      --accent-teal: #0D9488;
      --accent-teal-glow: rgba(13, 148, 136, 0.15);
      --accent-blue: #2563EB;
      
      --success: #16A34A;
      --warning: #D97706;
      --error: #DC2626;
      --info: #0EA5E9;
      
      --sidebar-text: #CBD5E1;
      --sidebar-active: #FFFFFF;
      --sidebar-hover: #0F2236;

      --spring: cubic-bezier(0.175, 0.885, 0.32, 1.275);
      --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
      
      /* Pro Max Enhancements (Derived from tokens) */
      --shadow-sm: 0 2px 4px rgba(15, 23, 42, 0.04);
      --shadow-md: 0 4px 6px -1px rgba(15, 23, 42, 0.06), 0 2px 4px -1px rgba(15, 23, 42, 0.04);
      --shadow-lg: 0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -2px rgba(15, 23, 42, 0.04);
      --shadow-xl: 0 20px 25px -5px rgba(15, 23, 42, 0.1), 0 10px 10px -5px rgba(15, 23, 42, 0.04);
    }

    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      font-family: 'Manrope', sans-serif;
      background-color: var(--bg-main);
      color: var(--text-primary);
      font-size: 14px; line-height: 1.5;
      -webkit-font-smoothing: antialiased;
      overflow-x: hidden;
      /* Subtle mesh gradient background to break minimalism */
      background-image: 
        radial-gradient(at 0% 0%, rgba(13,148,136,0.03) 0px, transparent 50%),
        radial-gradient(at 100% 0%, rgba(37,99,235,0.03) 0px, transparent 50%);
      background-attachment: fixed;
    }

    /* Presentation UI */
    #proposal-ui {
      position: fixed; bottom: 24px; right: 24px;
      background: rgba(255, 255, 255, 0.9); backdrop-filter: blur(20px);
      padding: 24px; border-radius: 20px;
      box-shadow: var(--shadow-xl), 0 0 0 1px rgba(255,255,255,0.8) inset;
      z-index: 9999; display: flex; flex-direction: column; gap: 16px;
      border: 1px solid rgba(226, 232, 240, 0.8); width: 320px;
      transition: transform 0.4s var(--spring);
    }
    #proposal-ui:hover { transform: translateY(-8px); }
    .ui-header { font-family: 'Outfit'; font-weight: 800; font-size: 18px; color: var(--text-primary); letter-spacing:-0.02em;}
    select { 
      padding: 14px; border-radius: 12px; border: 2px solid var(--border); 
      width: 100%; outline: none; font-family: 'Manrope'; font-size: 14px; font-weight: 600;
      background: var(--bg-card); cursor: pointer; transition: all 0.2s; color: var(--text-primary);
      box-shadow: var(--shadow-sm);
    }
    select:focus { border-color: var(--accent-teal); box-shadow: 0 0 0 4px var(--accent-teal-glow); }

    /* Device Wrapper */
    #device-wrapper {
      transition: all 0.6s var(--spring);
      position: relative; margin: 0 auto; overflow-x: hidden; overflow-y: auto;
    }
    .device-desktop { width: 100vw; height: 100vh; }
    .device-mobile {
      width: 390px !important; height: 844px !important; margin: 40px auto;
      border: 14px solid #0F172A; border-radius: 44px;
      box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5);
      background: var(--bg-main); overflow: hidden; position:relative;
    }
    .device-mobile::after {
      content: ''; position: absolute; top: 0; left: 50%; transform: translateX(-50%);
      width: 120px; height: 30px; background: #0F172A; border-bottom-left-radius: 16px; border-bottom-right-radius: 16px;
    }

    /* Typography */
    .page-title { font-family: 'Outfit'; font-size: 36px; font-weight: 800; color: var(--text-primary); letter-spacing: -0.03em; line-height:1.1;}
    .page-desc { font-size: 15px; color: var(--text-secondary); margin-top: 8px; font-weight: 500;}
    .section-title { font-family: 'Outfit'; font-size: 20px; font-weight: 700; color: var(--text-primary); letter-spacing: -0.02em; margin-bottom: 6px; }
    .card-label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--text-muted); }
    .card-value { font-family: 'Outfit'; font-size: 40px; font-weight: 800; color: var(--text-primary); margin-top: 8px; line-height: 1; letter-spacing: -0.03em; }
    .meta { font-size: 13px; font-weight: 500; color: var(--text-secondary); }

    /* Layout Desktop */
    .sidebar {
      position: fixed; left: 0; top: 0; bottom: 0; width: 260px;
      background: var(--bg-sidebar); display: flex; flex-direction: column; z-index: 100;
      box-shadow: 4px 0 24px rgba(0,0,0,0.1);
    }
    .device-mobile .sidebar { display: none; }
    
    .sidebar-logo {
      padding: 32px 24px; color: white; font-family: 'Outfit'; font-weight: 800; font-size: 28px;
      letter-spacing: -0.04em; display: flex; align-items: center; gap: 14px;
    }
    .sidebar-logo-icon { width: 36px; height: 36px; background: linear-gradient(135deg, var(--accent-teal), var(--accent-blue)); border-radius: 10px; box-shadow: 0 4px 12px rgba(13,148,136,0.3);}
    
    .sidebar-nav { flex: 1; padding: 0 16px; overflow-y: auto; margin-top: 8px;}
    .nav-item {
      display: flex; align-items: center; padding: 14px 16px; color: var(--sidebar-text);
      text-decoration: none; border-radius: 12px; margin-bottom: 4px; transition: all 0.2s ease;
      cursor: pointer; font-weight: 600; font-size: 14px; position: relative;
    }
    .nav-item:hover { background: var(--sidebar-hover); color: var(--sidebar-active); transform: translateX(4px); }
    .nav-item.active { background: rgba(255,255,255,0.08); color: var(--sidebar-active); box-shadow: inset 0 1px 0 rgba(255,255,255,0.05); }
    .nav-item.active::before { content:''; position:absolute; left:-16px; top:12px; bottom:12px; width:4px; background:var(--accent-teal); border-radius:0 4px 4px 0; box-shadow: 0 0 10px var(--accent-teal);}
    .nav-item i { margin-right: 14px; width: 20px; height: 20px; opacity: 0.7; transition: all 0.2s; }
    .nav-item.active i { opacity: 1; color: var(--accent-teal); }
    
    .sidebar-profile { padding: 24px; border-top: 1px solid rgba(255,255,255,0.05); display: flex; align-items: center; color: var(--sidebar-text); cursor:pointer; background:rgba(0,0,0,0.2);}
    .avatar { width: 40px; height: 40px; border-radius: 12px; background: linear-gradient(135deg, #3B82F6, #8B5CF6); display: flex; align-items: center; justify-content: center; color: white; font-weight: 800; margin-right: 14px; font-size: 15px; box-shadow: 0 4px 12px rgba(0,0,0,0.3);}
    
    .main-content { margin-left: 260px; padding: 48px; min-height: 100vh; position: relative; }
    .device-mobile .main-content { margin-left: 0; padding: 24px; padding-top:60px; padding-bottom: 100px; min-height: auto; }
    
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 32px; border-bottom: 2px solid var(--border); margin-bottom: 40px; }

    /* Bento Cards (Bold & Rich) */
    .card {
      background: var(--bg-card); border-radius: 24px; padding: 32px;
      border: 1px solid rgba(226, 232, 240, 0.9); 
      box-shadow: var(--shadow-md);
      transition: all 0.4s var(--spring);
      position: relative; overflow: hidden;
    }
    .card::before {
      content: ''; position: absolute; top: 0; left: 0; right: 0; height: 6px;
      background: linear-gradient(90deg, var(--accent-teal), var(--accent-blue));
      opacity: 0; transition: opacity 0.4s;
    }
    .device-mobile .card { margin-bottom: 20px; padding: 24px; border-radius: 20px; }
    
    @media (prefers-reduced-motion: no-preference) {
      .card.hoverable:hover { 
        transform: translateY(-6px); 
        box-shadow: var(--shadow-xl); 
        border-color: rgba(13, 148, 136, 0.3);
      }
      .card.hoverable:hover::before { opacity: 1; }
    }

    /* Grids */
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 24px; }
    .section-gap { margin-top: 48px; }
    
    /* Badges */
    .badge {
      display: inline-flex; align-items: center; height: 28px; padding: 0 14px;
      border-radius: 14px; font-size: 13px; font-weight: 800; letter-spacing: 0.03em;
    }

    /* Buttons */
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 10px; padding: 0 24px; height: 48px;
      border-radius: 14px; font-family: 'Manrope'; font-weight: 700; font-size: 15px;
      cursor: pointer; border: none; transition: all 0.3s var(--spring);
    }
    .btn i { width: 18px; height: 18px; }
    .btn-primary { background: var(--text-primary); color: white; box-shadow: 0 8px 16px rgba(15, 23, 42, 0.15); }
    .btn-primary:hover { transform: translateY(-3px); box-shadow: 0 12px 20px rgba(15, 23, 42, 0.25); background: black; }
    .btn-secondary { background: white; border: 2px solid var(--border); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .btn-secondary:hover { background: #F8FAFC; border-color: #CBD5E1; transform: translateY(-2px); box-shadow: var(--shadow-md); }

    /* Forms */
    .filter-bar { display: flex; gap: 16px; margin-bottom: 32px; align-items: center; flex-wrap: wrap; background:white; padding:16px; border-radius:20px; box-shadow:var(--shadow-sm); border:1px solid var(--border);}
    .input { 
      height: 48px; padding: 0 20px 0 44px; border: 2px solid var(--border); border-radius: 14px; 
      font-family: 'Manrope'; font-size: 15px; font-weight: 600; width: 100%; transition: all 0.2s;
    }
    .input:focus { border-color: var(--accent-teal); box-shadow: 0 0 0 4px var(--accent-teal-glow); outline: none; }
    
    /* Tables */
    .table-container { background: white; border-radius: 24px; border: 1px solid var(--border); box-shadow: var(--shadow-md); overflow:hidden;}
    table { width: 100%; border-collapse: collapse; }
    th { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: var(--text-muted); padding: 20px 24px; text-align: left; background: #F8FAFC; border-bottom: 2px solid var(--border); }
    td { padding: 20px 24px; font-size: 15px; font-weight: 600; border-bottom: 1px solid var(--border); vertical-align: middle; }
    tbody tr:hover { background: #F1F5F9; }
    
    /* Animations */
    @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
    .animate-in { animation: slideUp 0.6s var(--spring) forwards; opacity: 0; }
    .d-1 { animation-delay: 0.1s; } .d-2 { animation-delay: 0.2s; } .d-3 { animation-delay: 0.3s; }
  </style>
</head>
<body>
  <!-- Controls -->
  <div id="proposal-ui">
    <div class="ui-header">Rivelis Pro Max ✨</div>
    <div style="font-size:13px; color:var(--text-secondary); margin-top:-8px; font-weight:500">Diseño vibrante atado a tu lógica React.</div>
    <select id="page-select" onchange="switchPage(this.value)">
      <optgroup label="Core & Ops">
        <option value="Dashboard">Dashboard</option>
        <option value="Orders">Orders (Kanban)</option>
        <option value="Kitchen">Kitchen (KDS)</option>
        <option value="DeliveryPortal">Delivery Portal</option>
      </optgroup>
      <optgroup label="POS & Menus">
        <option value="WaiterPOS">Waiter POS</option>
        <option value="WaiterPortal">Waiter Portal (Mobile)</option>
        <option value="PublicMenu">Public Menu (Mobile)</option>
      </optgroup>
      <optgroup label="Management">
        <option value="Products">Products</option>
        <option value="Ingredients">Ingredients</option>
        <option value="Staff">Staff</option>
        <option value="Customers">Customers</option>
        <option value="Restaurant">Restaurant Settings</option>
      </optgroup>
      <optgroup label="Financials">
        <option value="Finances">Finances</option>
        <option value="Expenses">Expenses</option>
        <option value="Sales">Sales History</option>
        <option value="Analytics">Analytics</option>
      </optgroup>
      <optgroup label="Auth & Hubs">
        <option value="Login">Login</option>
        <option value="OperationsHub">Operations Hub</option>
        <option value="FinancesHub">Finances Hub</option>
      </optgroup>
    </select>
  </div>

  <div id="device-wrapper" class="device-desktop">
    <div id="app-root"></div>
  </div>

  <script>
    const icon = (name) => `<i data-lucide="${name}"></i>`;
    
    const sbHTML = `
      <div class="sidebar">
        <div class="sidebar-logo">
          <div class="sidebar-logo-icon"></div> Rivelis.
        </div>
        <div class="sidebar-nav">
          <div class="meta" style="padding:16px 16px 8px; font-size:12px; text-transform:uppercase; letter-spacing:0.1em; opacity:0.6">Operación</div>
          <div class="nav-item active">${icon('layout-dashboard')} Dashboard</div>
          <div class="nav-item">${icon('shopping-bag')} Órdenes</div>
          <div class="nav-item">${icon('calculator')} POS</div>
          <div class="nav-item">${icon('chef-hat')} Cocina</div>
          <div class="meta" style="padding:24px 16px 8px; font-size:12px; text-transform:uppercase; letter-spacing:0.1em; opacity:0.6">Gestión</div>
          <div class="nav-item">${icon('package')} Productos</div>
          <div class="nav-item">${icon('users')} Equipo</div>
          <div class="nav-item">${icon('pie-chart')} Finanzas</div>
          <div class="nav-item">${icon('settings')} Ajustes</div>
        </div>
        <div class="sidebar-profile">
          <div class="avatar">FV</div>
          <div style="flex:1">
            <div style="font-family:'Outfit'; font-weight:800; font-size:15px; color:white">Fahida Vivas</div>
            <div style="font-size:13px; color:var(--text-muted); font-weight:600">Admin</div>
          </div>
          ${icon('chevron-right')}
        </div>
      </div>
    `;

    const pages = {
      // 1. Dashboard
      Dashboard: {
        dev: 'desktop',
        html: `
          ${sbHTML}
          <div class="main-content">
            <div class="page-header animate-in d-1">
              <div>
                <h1 class="page-title">Dashboard Overview</h1>
                <p class="page-desc">Tu resumen operativo y financiero con datos en vivo.</p>
              </div>
              <div style="display:flex; gap:16px">
                <button class="btn btn-secondary">${icon('calendar')} Filtro: Hoy</button>
                <button class="btn btn-primary">${icon('download')} Reporte PDF</button>
              </div>
            </div>
            <div class="grid-4 animate-in d-2">
              <div class="card hoverable" style="background: linear-gradient(135deg, #0F172A, #1E293B); color:white; border:none">
                <div class="card-label" style="color:#94A3B8">Ingresos Brutos</div>
                <div class="card-value" style="color:white">$4,523,100</div>
                <div style="margin-top:16px; background:rgba(34,197,94,0.2); color:#4ADE80; display:inline-flex; padding:6px 12px; border-radius:10px; font-weight:700; font-size:13px">${icon('trending-up')} +14.5% vs ayer</div>
              </div>
              <div class="card hoverable">
                <div class="card-label">Órdenes</div>
                <div class="card-value">128</div>
                <div style="margin-top:16px; background:rgba(14,165,233,0.1); color:#0EA5E9; display:inline-flex; padding:6px 12px; border-radius:10px; font-weight:700; font-size:13px">12 Canceladas</div>
              </div>
              <div class="card hoverable">
                <div class="card-label">Ticket Promedio</div>
                <div class="card-value">$35,336</div>
              </div>
              <div class="card hoverable">
                <div class="card-label">Pendiente Cobro</div>
                <div class="card-value" style="color:var(--warning)">$120,000</div>
              </div>
            </div>
            <div class="grid-2 section-gap animate-in d-3">
              <div class="card">
                <h3 class="section-title">Ingresos por Hora</h3>
                <div style="height:250px; background:#F8FAFC; border-radius:16px; margin-top:24px; display:flex; align-items:flex-end; gap:8px; padding:16px">
                  <div style="flex:1; background:var(--accent-teal); height:30%; border-radius:8px"></div>
                  <div style="flex:1; background:var(--accent-teal); height:50%; border-radius:8px"></div>
                  <div style="flex:1; background:var(--accent-teal); height:90%; border-radius:8px; box-shadow:0 0 20px var(--accent-teal-glow)"></div>
                  <div style="flex:1; background:var(--accent-teal); height:40%; border-radius:8px"></div>
                </div>
              </div>
              <div class="card">
                <h3 class="section-title">Top Productos</h3>
                <div style="margin-top:24px; display:flex; flex-direction:column; gap:16px">
                  <div style="display:flex; justify-content:space-between; align-items:center; padding:16px; background:#F8FAFC; border-radius:16px">
                    <div style="font-weight:700; font-size:16px">Hamb. Clásica</div>
                    <div style="font-weight:800; font-family:'Outfit'; color:var(--accent-teal)">$1.2M</div>
                  </div>
                  <div style="display:flex; justify-content:space-between; align-items:center; padding:16px; background:#F8FAFC; border-radius:16px">
                    <div style="font-weight:700; font-size:16px">Pizza Margarita</div>
                    <div style="font-weight:800; font-family:'Outfit'; color:var(--accent-teal)">$850K</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `
      },
      // 2. Orders (Kanban)
      Orders: {
        dev: 'desktop',
        html: `
          ${sbHTML}
          <div class="main-content">
            <div class="page-header animate-in d-1">
              <div><h1 class="page-title">Gestión de Órdenes</h1><p class="page-desc">Kanban de pedidos activos y estado de preparación.</p></div>
              <button class="btn btn-primary">${icon('plus')} Nueva Orden</button>
            </div>
            <div class="filter-bar animate-in d-2">
              <div style="position:relative; flex:1">
                <div style="position:absolute; top:15px; left:16px; color:var(--text-muted)">${icon('search')}</div>
                <input class="input" placeholder="Buscar ticket o cliente...">
              </div>
              <select style="width:200px"><option>Todos los canales</option></select>
            </div>
            <div style="display:flex; gap:24px; overflow-x:auto; padding-bottom:24px" class="animate-in d-3">
              <!-- Col -->
              <div style="flex:0 0 350px; background:rgba(242,245,248,0.7); padding:20px; border-radius:24px; border:2px dashed var(--border)">
                <h3 style="font-family:'Outfit'; font-size:18px; font-weight:800; margin-bottom:20px; display:flex; align-items:center; gap:8px"><div style="width:12px; height:12px; background:var(--info); border-radius:50%"></div> Nuevas</h3>
                
                <div class="card hoverable" style="padding:24px; margin-bottom:16px; cursor:grab">
                  <div style="display:flex; justify-content:space-between; margin-bottom:16px">
                    <span class="badge" style="background:rgba(14,165,233,0.1); color:var(--info)">Mesa 4</span>
                    <span style="font-weight:800; color:var(--text-muted)">#1030</span>
                  </div>
                  <div style="font-size:16px; font-weight:700; line-height:1.4">2x Hamb. Clásica<br>1x Limonada</div>
                  <div style="margin-top:20px; display:flex; gap:12px">
                    <button class="btn btn-primary" style="flex:1; height:40px">Confirmar</button>
                  </div>
                </div>
              </div>

              <!-- Col -->
              <div style="flex:0 0 350px; background:rgba(242,245,248,0.7); padding:20px; border-radius:24px; border:2px dashed var(--border)">
                <h3 style="font-family:'Outfit'; font-size:18px; font-weight:800; margin-bottom:20px; display:flex; align-items:center; gap:8px"><div style="width:12px; height:12px; background:var(--warning); border-radius:50%"></div> En Cocina</h3>
                
                <div class="card hoverable" style="padding:24px; margin-bottom:16px; border-left:4px solid var(--warning)">
                  <div style="display:flex; justify-content:space-between; margin-bottom:16px">
                    <span class="badge" style="background:rgba(217,119,6,0.1); color:var(--warning)">Domicilio</span>
                    <span style="font-weight:800; color:var(--text-muted)">#1029</span>
                  </div>
                  <div style="font-size:16px; font-weight:700; line-height:1.4">1x Ensalada César</div>
                  <div style="color:var(--error); font-weight:700; font-size:13px; margin-top:8px">Sin crutones</div>
                  <div style="margin-top:20px; display:flex; gap:12px">
                    <button class="btn btn-primary" style="flex:1; height:40px; background:var(--warning)">Marcar Listo</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `
      },
      // 3. Products
      Products: {
        dev: 'desktop',
        html: `
          ${sbHTML}
          <div class="main-content">
            <div class="page-header animate-in d-1">
              <div><h1 class="page-title">Catálogo de Productos</h1><p class="page-desc">Inventario, precios y recetas automáticas.</p></div>
              <button class="btn btn-primary">${icon('plus')} Crear Producto</button>
            </div>
            
            <div class="grid-4 animate-in d-2">
              <div class="card" style="padding:24px"><div class="card-label">Total Productos</div><div class="card-value">45</div></div>
              <div class="card" style="padding:24px"><div class="card-label">Sin Receta</div><div class="card-value" style="color:var(--error)">3</div></div>
              <div class="card" style="padding:24px"><div class="card-label">Stock Saludable</div><div class="card-value" style="color:var(--success)">38</div></div>
              <div class="card" style="padding:24px"><div class="card-label">Valor Inventario</div><div class="card-value">$8.4M</div></div>
            </div>

            <div class="table-container section-gap animate-in d-3">
              <table>
                <thead><tr><th>Producto</th><th>Precio</th><th>Costo</th><th>Margen</th><th>Stock (Porciones)</th><th></th></tr></thead>
                <tbody>
                  <tr>
                    <td>
                      <div style="display:flex; align-items:center; gap:16px">
                        <img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=100&q=80" style="width:48px; height:48px; border-radius:12px; object-fit:cover">
                        <div><div style="font-weight:800; font-size:16px">Hamburguesa Clásica</div><div style="color:var(--text-muted); font-size:13px">Platos Fuertes</div></div>
                      </div>
                    </td>
                    <td style="font-family:'Outfit'; font-weight:800; font-size:18px">$18,000</td>
                    <td style="color:var(--text-muted); font-weight:600">$6,500</td>
                    <td><span class="badge" style="background:rgba(34,197,94,0.1); color:var(--success)">64%</span></td>
                    <td><span style="font-weight:800; font-size:18px">45</span> disp.</td>
                    <td><button class="btn btn-secondary" style="height:36px; padding:0 12px">Editar</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        `
      },
      // 4. Finances
      Finances: {
        dev: 'desktop',
        html: `
          ${sbHTML}
          <div class="main-content">
            <div class="page-header animate-in d-1">
              <div><h1 class="page-title">Finanzas y Cierres</h1><p class="page-desc">Monitorea el arqueo de caja y cobros por método.</p></div>
              <button class="btn btn-primary">${icon('download')} Exportar CSV</button>
            </div>
            
            <div class="grid-2 animate-in d-2">
              <div class="card hoverable" style="background:var(--text-primary); color:white">
                <h3 style="font-family:'Outfit'; font-size:24px; font-weight:800; margin-bottom:24px">Turno de Caja</h3>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:24px">
                  <div><div style="color:#94A3B8; font-size:12px; text-transform:uppercase; font-weight:700">Monto Base</div><div style="font-family:'Outfit'; font-weight:800; font-size:32px">$100,000</div></div>
                  <div><div style="color:#4ADE80; font-size:12px; text-transform:uppercase; font-weight:700">Recaudos Hoy</div><div style="font-family:'Outfit'; font-weight:800; font-size:32px; color:#4ADE80">$1,450,000</div></div>
                </div>
                <div style="margin-top:32px; padding-top:24px; border-top:1px solid rgba(255,255,255,0.1); display:flex; justify-content:space-between; align-items:center">
                  <div style="font-size:16px; font-weight:700">Esperado en caja: $1,550,000</div>
                  <button class="btn btn-primary" style="background:var(--error); color:white">Cerrar Caja</button>
                </div>
              </div>
              
              <div class="card">
                <h3 class="section-title">Desglose de Pagos</h3>
                <div style="margin-top:24px; display:flex; flex-direction:column; gap:16px">
                  <div style="display:flex; justify-content:space-between; align-items:center"><div style="font-weight:700; display:flex; align-items:center; gap:12px"><div style="width:16px; height:16px; background:#10B981; border-radius:4px"></div> Efectivo</div><div style="font-family:'Outfit'; font-weight:800; font-size:18px">$450,000</div></div>
                  <div style="display:flex; justify-content:space-between; align-items:center"><div style="font-weight:700; display:flex; align-items:center; gap:12px"><div style="width:16px; height:16px; background:#3B82F6; border-radius:4px"></div> Tarjeta</div><div style="font-family:'Outfit'; font-weight:800; font-size:18px">$600,000</div></div>
                  <div style="display:flex; justify-content:space-between; align-items:center"><div style="font-weight:700; display:flex; align-items:center; gap:12px"><div style="width:16px; height:16px; background:#8B5CF6; border-radius:4px"></div> Nequi / Transf.</div><div style="font-family:'Outfit'; font-weight:800; font-size:18px">$400,000</div></div>
                </div>
              </div>
            </div>
          </div>
        `
      },
      // 5. Kitchen (KDS)
      Kitchen: {
        dev: 'desktop',
        html: `
          <div style="background:#020617; min-height:100vh; padding:32px; color:white">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:40px; border-bottom:2px solid #1E293B; padding-bottom:24px">
              <h1 style="font-family:'Outfit'; font-size:40px; font-weight:800; margin:0">KDS <span style="color:#3B82F6">• Estación Caliente</span></h1>
              <div style="font-size:24px; font-weight:800; font-family:'Outfit'; color:#94A3B8">12:45 PM</div>
            </div>
            
            <div style="display:flex; gap:32px; overflow-x:auto">
              
              <!-- Ticket 1 -->
              <div style="flex:0 0 400px; background:#0F172A; border:2px solid #1E293B; border-radius:24px; overflow:hidden; box-shadow:0 25px 50px -12px rgba(0,0,0,0.5)">
                <div style="background:#1E293B; padding:24px; display:flex; justify-content:space-between; align-items:center">
                  <div style="font-family:'Outfit'; font-size:32px; font-weight:800">#1030</div>
                  <div style="background:rgba(220,38,38,0.2); color:#EF4444; padding:8px 16px; border-radius:12px; font-weight:800; font-size:20px; border:2px solid #991B1B">14:20</div>
                </div>
                <div style="padding:32px; font-size:24px; font-weight:700; line-height:1.6; display:flex; flex-direction:column; gap:20px">
                  <div style="display:flex; gap:16px"><span style="color:#3B82F6">2x</span> Hamb. Clásica</div>
                  <div style="display:flex; gap:16px; color:#F59E0B"><span style="color:#F59E0B">1x</span> Hamb. Clásica <br><span style="font-size:18px; margin-left:48px; color:#FCD34D">↳ SIN CEBOLLA</span></div>
                </div>
                <div style="padding:24px; border-top:2px solid #1E293B">
                  <button style="width:100%; height:80px; background:#22C55E; color:white; font-family:'Outfit'; font-weight:800; font-size:28px; border:none; border-radius:16px; cursor:pointer">MARCAR LISTO</button>
                </div>
              </div>

            </div>
          </div>
        `
      },
      // 6. PublicMenu (Mobile)
      PublicMenu: {
        dev: 'mobile',
        html: `
          <div style="height:280px; background:linear-gradient(to bottom, transparent, #0F172A), url('https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600') center/cover; padding:32px 24px; display:flex; flex-direction:column; justify-content:flex-end">
            <h1 style="font-family:'Outfit'; font-size:48px; font-weight:800; color:white; line-height:1">Rivelis</h1>
            <div style="color:white; font-weight:600; font-size:16px; margin-top:8px; opacity:0.9">Café & Brunch • Abierto</div>
          </div>
          <div style="padding:24px">
            <input placeholder="¿Qué se te antoja?" style="width:100%; height:56px; border-radius:20px; border:2px solid var(--border); padding:0 24px; font-size:16px; font-weight:700; margin-bottom:32px; background:white; box-shadow:var(--shadow-sm)">
            
            <h2 style="font-family:'Outfit'; font-size:28px; font-weight:800; margin-bottom:20px">Populares</h2>
            
            <div style="background:white; border-radius:24px; padding:16px; display:flex; gap:20px; margin-bottom:20px; box-shadow:var(--shadow-md); border:1px solid var(--border)">
              <img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200" style="width:110px; height:110px; border-radius:16px; object-fit:cover">
              <div style="flex:1; display:flex; flex-direction:column; justify-content:center">
                <div style="font-family:'Outfit'; font-size:20px; font-weight:800; color:var(--text-primary)">Avocado Toast</div>
                <div style="font-size:14px; color:var(--text-secondary); font-weight:500; margin-top:4px">Masa madre, aguacate hass.</div>
                <div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center">
                  <div style="font-family:'Outfit'; font-size:20px; font-weight:800; color:var(--accent-teal)">$12,000</div>
                  <button style="width:40px; height:40px; border-radius:12px; background:var(--text-primary); color:white; border:none; display:flex; align-items:center; justify-content:center">${icon('plus')}</button>
                </div>
              </div>
            </div>
          </div>
        `
      },
      // 7. WaiterPOS
      WaiterPOS: {
        dev: 'desktop',
        html: `
          ${sbHTML}
          <div class="main-content" style="padding-top:32px; padding-bottom:0; height:100vh; display:flex; flex-direction:column; overflow:hidden">
            <div class="page-header" style="margin-bottom:32px; padding-bottom:24px">
              <div><h1 class="page-title">Mesa 4</h1><p class="page-desc">Atendido por Fahida</p></div>
              <button class="btn btn-secondary">${icon('user')} Asignar Cliente</button>
            </div>
            
            <div style="display:flex; gap:32px; height:100%">
              <!-- Grid -->
              <div style="flex:1; overflow-y:auto; padding-right:16px; padding-bottom:40px">
                <div style="display:flex; gap:16px; margin-bottom:24px">
                  <button class="btn btn-primary" style="border-radius:20px">Populares</button>
                  <button class="btn btn-secondary" style="border-radius:20px">Bebidas</button>
                </div>
                <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:20px">
                  <div class="card hoverable" style="padding:16px; text-align:center">
                    <img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200" style="width:100%; height:140px; border-radius:16px; object-fit:cover; margin-bottom:16px">
                    <div style="font-family:'Outfit'; font-size:18px; font-weight:800">Hamb. Clásica</div>
                    <div style="color:var(--accent-teal); font-weight:800; font-size:18px; margin-top:8px">$18,000</div>
                  </div>
                </div>
              </div>
              
              <!-- Cart -->
              <div style="width:400px; background:white; border-radius:32px 32px 0 0; box-shadow:-10px 0 30px rgba(0,0,0,0.05); border:1px solid var(--border); display:flex; flex-direction:column; overflow:hidden">
                <div style="padding:32px; border-bottom:1px solid var(--border); background:#F8FAFC">
                  <h3 style="font-family:'Outfit'; font-size:24px; font-weight:800; margin:0">Orden #1030</h3>
                </div>
                <div style="flex:1; padding:32px; overflow-y:auto">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:24px">
                    <div>
                      <div style="font-family:'Outfit'; font-size:18px; font-weight:800">Hamb. Clásica</div>
                      <div style="display:flex; align-items:center; gap:16px; margin-top:12px; background:#F8FAFC; padding:8px; border-radius:12px; display:inline-flex">
                        <button style="width:32px; height:32px; border-radius:8px; border:1px solid var(--border); background:white; font-weight:800">-</button>
                        <span style="font-weight:800; font-size:16px">2</span>
                        <button style="width:32px; height:32px; border-radius:8px; border:1px solid var(--border); background:white; font-weight:800">+</button>
                      </div>
                    </div>
                    <div style="font-weight:800; font-size:18px">$36,000</div>
                  </div>
                </div>
                <div style="padding:32px; border-top:1px dashed var(--border)">
                  <div style="display:flex; justify-content:space-between; margin-bottom:24px"><span style="font-family:'Outfit'; font-size:32px; font-weight:800">Total</span><span style="font-family:'Outfit'; font-size:32px; font-weight:800; color:var(--accent-teal)">$48,400</span></div>
                  <button class="btn btn-primary" style="width:100%; height:64px; border-radius:20px; font-size:20px; background:#16A34A">Cobrar Orden</button>
                </div>
              </div>
            </div>
          </div>
        `
      }
    };

    // Fallback logic for remaining pages to show a beautiful placeholder
    const generic = (title) => ({
      dev: 'desktop',
      html: `
        ${sbHTML}
        <div class="main-content">
          <div class="page-header animate-in d-1">
            <h1 class="page-title">${title}</h1>
            <button class="btn btn-primary">Acción Principal</button>
          </div>
          <div class="card animate-in d-2" style="text-align:center; padding:100px 20px; border:2px dashed var(--border); background:transparent">
            <div style="font-family:'Outfit'; font-size:32px; font-weight:800; margin-bottom:16px">Vista en construcción</div>
            <p class="meta" style="font-size:16px">El rediseño "Pro Max" para ${title} seguirá los mismos lineamientos de Bento Grid, tipografía pesada y glassmorphism vistos en las otras vistas.</p>
          </div>
        </div>
      `
    });

    function switchPage(pageId) {
      const page = pages[pageId] || generic(pageId);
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

print("design-proposal.html re-written successfully via python script.")
