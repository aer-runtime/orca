export function localBrandDefines(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const isLocalBrand = env.ORCA_LOCAL_BRAND === '1'
  const productName = env.ORCA_BRAND_PRODUCT_NAME
  const appId = env.ORCA_BRAND_APP_ID
  const cloudUrl = env.ORCA_CLOUD_CONTROL_PLANE_URL
  return {
    ORCA_BRAND_PRODUCT_NAME: JSON.stringify(
      typeof productName === 'string' && productName.length > 0
        ? productName
        : isLocalBrand
          ? 'Orca Studio'
          : 'Orca'
    ),
    ORCA_BRAND_APP_ID: JSON.stringify(
      typeof appId === 'string' && appId.length > 0
        ? appId
        : isLocalBrand
          ? 'com.aer.orca-studio'
          : 'com.stablyai.orca'
    ),
    ORCA_EDITION_MODE: JSON.stringify(
      env.ORCA_EDITION_MODE === 'commercial-studio' ? 'commercial-studio' : 'personal-fleet'
    ),
    ORCA_CLOUD_CONTROL_PLANE_URL:
      typeof cloudUrl === 'string' && cloudUrl.length > 0 ? JSON.stringify(cloudUrl) : 'null'
  }
}
