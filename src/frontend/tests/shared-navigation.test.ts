import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { register, tsImport } from 'tsx/esm/api'
import { registerSsrHooks } from './ssr-load-hook.ts'

test('shared sidebar renders only role-supplied navigation and active state', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { SharedSidebar } = await tsImport('../src/modules/shared/navigation/SharedSidebar.tsx', {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })
  const noop = () => {}
  const html = renderToStaticMarkup(
    createElement(SharedSidebar, {
      role: 'Test role',
      items: [
        { id: 'home', label: 'Home', icon: 'home' },
        { id: 'history', label: 'History', icon: 'history', active: true },
        { id: 'chat', label: 'Chat', icon: 'chat', disabled: true },
      ],
      activePage: 'history',
      onNavigate: noop,
      onLogout: noop,
      mobileOpen: true,
      onMobileClose: noop,
    }),
  )
  assert.match(html, /aria-label="Test role navigation"/)
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1)
  assert.match(html, /aria-current="page"[^>]*>.*?History/)
  assert.match(html, /disabled=""[^>]*>.*?Chat/)
  assert.match(html, /data-open="true"/)
  assert.doesNotMatch(html, /Users &amp; Roles|Stock Adjustments|Purchasing Manager/)
})

test('shared topbar shows supplied identity, controlled search, and theme without fabricated notifications', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { SharedTopbar } = await tsImport('../src/modules/shared/navigation/SharedTopbar.tsx', {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })
  const noop = () => {}
  const html = renderToStaticMarkup(
    createElement(SharedTopbar, {
      title: 'Test Warehouse',
      role: 'Warehouse Manager',
      username: 'actual-user',
      displayName: 'Actual Name',
      theme: 'dark',
      onThemeChange: noop,
      onLogout: noop,
      onMenuClick: noop,
      mobileOpen: false,
      search: { value: 'SKU', label: 'Search actual data', onChange: noop, disabled: true },
    }),
  )
  assert.match(html, /Test Warehouse/)
  assert.match(html, /Actual Name/)
  assert.match(html, /actual-user/)
  assert.match(html, /Switch to light theme/)
  assert.match(html, /aria-label="Search actual data"/)
  assert.match(html, /value="SKU"/)
  assert.doesNotMatch(html, /portal-notifications|Moratuwa Branch|demo/i)
})

test('shared bell counts only unread records and active alerts, and never supplies fabricated data', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { SharedNotifications } = await tsImport(
    '../src/modules/shared/navigation/SharedNotifications.tsx',
    { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' },
  )
  const rendered = renderToStaticMarkup(
    createElement(SharedNotifications, {
      items: [
        { id: 'read', title: 'Read', detail: 'Already read', read: true },
        { id: 'new', title: 'New', detail: 'One unread' },
        { id: 'active', title: 'Stock', detail: 'Needs attention', active: true },
        { id: 'feed', title: 'Supplier event', detail: 'Read-only update', readOnly: true },
      ],
    }),
  )
  assert.match(rendered, /Notifications \(3 updates\)/)
  assert.match(rendered, /portal-bell-count[^>]*>3</)
  const empty = renderToStaticMarkup(createElement(SharedNotifications, { items: [] }))
  assert.match(empty, /Notifications \(0 updates\)/)
  assert.doesNotMatch(empty, /portal-bell-count/)
})

test('shared support has a real action only when an authorized chat route is provided', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { SharedSupport } = await tsImport('../src/modules/shared/navigation/SharedSupport.tsx', {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })
  const html = renderToStaticMarkup(
    createElement(SharedSupport, { role: 'Branch Manager', onContact: () => {} }),
  )
  assert.match(html, /Get Support/)
  assert.match(html, /Support &amp; Documentation/)
  assert.match(html, /Open Chat/)
  assert.doesNotMatch(html, /support@|555 0199/)
  const unavailable = renderToStaticMarkup(createElement(SharedSupport, { role: 'Test role' }))
  assert.doesNotMatch(unavailable, /Open Chat/)
})

// Render the actual role shell rather than only testing the shared component in isolation.
test('Warehouse Staff uses the common shell and keeps its role-specific routes in both modes', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  // Load the shell and providers in the same module namespace so they share the same React contexts.
  const loader = register({ namespace: 'warehouse-staff-shell', tsconfig: './tsconfig.app.json' })
  t.after(() => loader.unregister())
  const { WarehouseStaffModule, WarehouseStaffShell } = await loader.import(
    '../src/modules/warehouse-staff/WarehouseStaffModule.tsx',
    import.meta.url,
  )
  const { WarehouseStaffContext } = await loader.import(
    '../src/modules/warehouse-staff/data/warehouseStaffStore.ts',
    import.meta.url,
  )
  const { ChatUnreadContext } = await loader.import(
    '../src/modules/shared/chat/chatSessionContext.ts',
    import.meta.url,
  )
  const noop = () => {}
  const user = { id: 'test-staff', username: 'staff-test', roles: ['WarehouseStaff'] }
  const props = { theme: 'light', onThemeChange: noop, onLogout: noop }
  const session = {
    mode: 'real',
    user,
    accessToken: 'test-fixture-token',
    expiresAtUtc: '2099-01-01T00:00:00Z',
  }
  for (const invalid of [
    { ...session, accessToken: '' },
    { ...session, user: { ...user, roles: ['WarehouseManager'] } },
    { ...session, setupStep: 'email' },
  ]) {
    const denied = renderToStaticMarkup(
      createElement(WarehouseStaffModule, { ...props, session: invalid }),
    )
    assert.match(denied, /role="alert"/)
    assert.doesNotMatch(denied, /portal-sidebar|sp-chat-page|ws-shell/)
  }
  const loading = renderToStaticMarkup(createElement(WarehouseStaffModule, { ...props, session }))
  assert.match(loading, /Loading your warehouse/)
  assert.doesNotMatch(loading, /ws-shell|Simulated warehouse activity/)
  const store = {
    username: user.username,
    isRealMode: true,
    notificationsEnabled: true,
    profile: { facility: 'Test facility', displayName: 'Staff Member' },
    products: [],
    zones: [],
    tasks: [],
    activities: [],
    exceptions: [],
    notifications: [],
  }
  const renderReal = (currentPage: string, unread = 0) =>
    renderToStaticMarkup(
      createElement(
        ChatUnreadContext.Provider,
        { value: unread },
        createElement(
          WarehouseStaffContext.Provider,
          { value: store },
          createElement(WarehouseStaffShell, {
            ...props,
            session,
            currentPage,
            setCurrentPage: noop,
          }),
        ),
      ),
    )
  const demo = renderToStaticMarkup(
    createElement(WarehouseStaffModule, { ...props, session: { mode: 'demo', user } }),
  )
  const real = renderReal('home')
  for (const html of [demo, real]) {
    assert.match(html, /portal-chrome portal-chrome--light ws-shell/)
    assert.equal((html.match(/class="portal-sidebar "/g) ?? []).length, 1)
    assert.equal((html.match(/class="portal-topbar "/g) ?? []).length, 1)
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1)
    const nav =
      html.match(/<nav[^>]*aria-label="Warehouse Staff navigation"[\s\S]*?<\/nav>/)?.[0] ?? ''
    const labels = [...nav.matchAll(/class="portal-nav-label">(.*?)<\/span>/g)].map(
      (match) => match[1],
    )
    assert.deepEqual(labels, [
      'Home',
      'Scan Product',
      'Branch Requests',
      'SOP Audits',
      'KPI',
      'Locations',
      'Exceptions',
      'Profile',
      'Settings',
      'Chat',
    ])
    assert.match(
      html,
      /portal-profile-copy[^>]*><strong>staff-test<\/strong><small>Warehouse Staff/,
    )
    assert.match(html, /View Profile<\/button>/)
    assert.match(html, /Private Chat<\/button>/)
    assert.match(html, /Get Support<\/button>/)
    assert.doesNotMatch(html, /class="ws-sidebar|class="ws-header"/)
    assert.match(html, /class="ws-facility-banner"/)
    assert.match(html, /aria-label="Global search"/)
  }
  assert.match(real, /Test facility/)
  assert.match(real, /Notifications \(0 updates\)/)
  assert.doesNotMatch(real, /Simulated warehouse activity/)
  assert.match(renderReal('scan'), /class="ws-facility-banner"/)
  for (const excluded of ['profile', 'settings']) {
    assert.doesNotMatch(renderReal(excluded), /class="ws-facility-banner"/)
  }
  const chat = renderReal('chat', 2)
  assert.match(chat, /Notifications \(2 updates\)/)
  assert.match(chat, /sp-chat-nav-unread/)
  assert.match(chat, /<main class="ws-content"><div class="sp-chat-workspace">/)
  assert.equal((chat.match(/<h1>Private Chat<\/h1>/g) ?? []).length, 1)
  assert.doesNotMatch(chat, /ws-facility-banner|ws-priority-banner|Simulated warehouse activity/)
})

test('the six existing role adapters retain the same common controls and their own menus', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const options = { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' }
  const { AdminSidebar, AdminHeader } = await tsImport(
    '../src/modules/admin/components/AdminChrome.tsx',
    options,
  )
  const { BranchManagerModule } = await tsImport(
    '../src/modules/branch/BranchManagerModule.tsx',
    options,
  )
  const { BranchStaffModule } = await tsImport(
    '../src/modules/branch-staff/BranchStaffModule.tsx',
    options,
  )
  const { WarehouseManagerModule } = await tsImport(
    '../src/modules/warehouse/WarehouseManagerModule.tsx',
    options,
  )
  const { SupplierModule } = await tsImport('../src/modules/supplier/SupplierModule.tsx', options)
  const { PurchasingLayout } = await tsImport(
    '../src/modules/purchasing/components/PurchasingLayout.tsx',
    options,
  )
  const noop = () => {}
  const session = (role: string) => ({
    mode: 'demo' as const,
    user: { id: role, username: role + '-test', roles: [role] },
  })
  const props = { theme: 'light' as const, onThemeChange: noop, onLogout: noop, onExpired: noop }
  const fixtures = [
    [
      'Admin',
      'Admin',
      ['Dashboard', 'Products', 'Users &amp; Roles', 'Branches', 'Reports', 'Settings', 'Chat'],
      createElement(
        'div',
        { className: 'portal-chrome' },
        createElement(AdminSidebar, { onLogout: noop, onNavigate: noop }),
        createElement(AdminHeader, { ...props, user: session('Admin').user, onNavigate: noop }),
      ),
    ],
    [
      'BranchManager',
      'Branch Manager',
      [
        'Home',
        'Inventory',
        'Requests',
        'History',
        'Exceptions',
        'Reports',
        'Staff Details',
        'Profile',
        'Settings',
        'Chat',
      ],
      createElement(BranchManagerModule, { ...props, session: session('BranchManager') }),
    ],
    [
      'BranchStaff',
      'Branch Staff',
      ['Home', 'Scan', 'Requests', 'Exceptions', 'Profile', 'Settings', 'Chat'],
      createElement(BranchStaffModule, { ...props, session: session('BranchStaff') }),
    ],
    [
      'WarehouseManager',
      'Warehouse Manager',
      [
        'Home',
        'Warehouse Inventory',
        'Request',
        'Stock Adjustments',
        'Storage Locations',
        'Exceptions',
        'SOP Audits',
        'KPI',
        'Staff Details',
        'History',
        'Reports',
        'Profile',
        'Settings',
        'Chat',
      ],
      createElement(WarehouseManagerModule, { ...props, session: session('WarehouseManager') }),
    ],
    [
      'Supplier',
      'Supplier',
      [
        'Supplier Portal',
        'Purchase Order',
        'Proposal',
        'History',
        'Order Tracking',
        'Chat',
        'Profile',
        'Settings',
      ],
      createElement(SupplierModule, { ...props, session: session('Supplier') }),
    ],
    [
      'PurchasingManager',
      'Purchasing Manager',
      [
        'Dashboard',
        'Low Stock &amp; Replenishment',
        'Reports',
        'Draft Orders',
        'Order Management',
        'Quotations',
        'Branch Requests',
        'Draft History',
        'Chat',
        'Settings',
        'Tracking',
      ],
      createElement(PurchasingLayout, {
        ...props,
        user: session('PurchasingManager').user,
        search: '',
        onSearch: noop,
        onNavigate: noop,
        children: null,
      }),
    ],
  ] as const
  for (const [role, label, expected, component] of fixtures) {
    const html = renderToStaticMarkup(component)
    assert.equal((html.match(/class="portal-sidebar /g) ?? []).length, 1, role)
    assert.equal((html.match(/class="portal-topbar /g) ?? []).length, 1, role)
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1, role)
    const nav =
      html.match(
        new RegExp('<nav[^>]*aria-label="' + label + ' navigation"[\\s\\S]*?</nav>'),
      )?.[0] ?? ''
    assert.deepEqual(
      [...nav.matchAll(/class="portal-nav-label">(.*?)<\/span>/g)].map((match) => match[1]),
      [...expected],
      role,
    )
    assert.match(html, new RegExp('<strong>' + role + '-test</strong><small>' + label + '</small>'))
    assert.match(html, /class="portal-bell /)
    assert.match(html, /Get Support<\/button>/)
    assert.match(html, /View Profile<\/button>/)
    assert.match(html, /Settings<\/button><button[^>]*>Private Chat<\/button>/)
    assert.match(html, /data-portal-action="logout">Logout<\/button>/)
  }
  // A restricted purchasing shell must not expose an unavailable Chat route.
  const restricted = renderToStaticMarkup(
    createElement(PurchasingLayout, {
      ...props,
      user: session('PurchasingManager').user,
      search: '',
      onSearch: noop,
      onNavigate: noop,
      children: null,
      allowedScreens: ['P01'],
      isRealMode: true,
    }),
  )
  assert.doesNotMatch(
    restricted,
    /Private Chat<\/button>|Open Chat<\/button>|View Profile<\/button>/,
  )
})
