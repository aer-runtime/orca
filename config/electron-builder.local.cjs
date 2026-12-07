const baseConfig = require('./electron-builder.config.cjs')

const localAppId = process.env.ORCA_LOCAL_APP_ID || 'com.aer.orca-studio'
const localProductName = process.env.ORCA_LOCAL_PRODUCT_NAME || 'Orca Studio'
const localProtocolScheme = process.env.ORCA_LOCAL_PROTOCOL_SCHEME || 'orca-studio'

/**
 * Local brand overlay for Orca Studio builds.
 * Keeps root package.json untouched while isolating appId, productName, userData,
 * protocol scheme, and disabling upstream stablyai/orca auto-updates.
 *
 * @type {import('electron-builder').Configuration}
 */
module.exports = {
  ...baseConfig,
  appId: localAppId,
  productName: localProductName,
  protocols: [{ name: localProductName, schemes: [localProtocolScheme] }],
  publish: null,
  nsis: {
    ...baseConfig.nsis,
    shortcutName: '${productName}',
    uninstallDisplayName: '${productName}'
  }
}
