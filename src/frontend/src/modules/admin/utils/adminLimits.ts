/**
 * Largest values of the Admin forms. They are the same as in the API:
 * MasterDataLimits.cs for products, references and locations, AdminUserValidator.cs for accounts.
 */
export const nameLimit = 120

export const accountLimits = {
  usernameMinimum: 3,
  username: 256,
  email: 254,
  phone: 32,
  password: 1024,
}
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const accountPhonePattern = /^\+?[0-9 ()-]{7,24}$/

export const roleLimits = { name: 80, description: 300 }

export const locationLimits = { address: 300 }
export const locationCodePattern = /^[A-Za-z0-9-]{1,24}$/

export const productLimits = { sku: 64, packaging: 80, variantSize: 80, barcode: 64 }
export const skuPattern = /^[a-z0-9][a-z0-9._-]{0,63}$/i

export const referenceLimits = { code: 32, description: 300, conversion: 160 }
export const referenceCodePattern = /^[a-z0-9][a-z0-9._-]{0,31}$/i
