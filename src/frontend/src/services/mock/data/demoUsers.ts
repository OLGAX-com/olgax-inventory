// Public, fictional demo inputs only. Never use these as real credentials.
export const demoPassword = 'OLGAX'

// Fictional identities for presentation only; these are not real accounts.
export const demoUsers = [
  { role: 'Admin', label: 'Admin', username: 'himath.kaveesha', password: demoPassword },
  {
    role: 'BranchManager',
    label: 'Branch Manager',
    username: 'sandeepa.dilmina',
    password: demoPassword,
  },
  {
    role: 'BranchStaff',
    label: 'Branch Staff',
    username: 'nimal.kariyawasam',
    password: demoPassword,
  },
  {
    role: 'PurchasingManager',
    label: 'Purchasing Manager',
    username: 'sakith.wijeshighe',
    password: demoPassword,
  },
  {
    role: 'WarehouseManager',
    label: 'Warehouse Manager',
    username: 'sahiru.sheyan',
    password: demoPassword,
  },
  {
    role: 'WarehouseStaff',
    label: 'Warehouse Staff',
    username: 'kapila.gamage',
    password: demoPassword,
  },
  { role: 'Supplier', label: 'Supplier', username: 'amaya.nawarathne', password: demoPassword },
] as const
