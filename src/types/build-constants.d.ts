// CI release builds substitute telemetry credentials; contributor builds use null and console-mirror only.
// No runtime env fallback: shell exports must not enable telemetry transmission.
declare const ORCA_BUILD_IDENTITY: 'stable' | 'rc' | null
declare const ORCA_POSTHOG_WRITE_KEY: string | null

// CI supplies the diagnostics token endpoint; null disables upload in contributor builds.
// ORCA_DIAGNOSTICS_TOKEN_URL overrides it for developers testing packaged builds against staging.
declare const ORCA_DIAGNOSTICS_TOKEN_URL: string | null

// Full commit the build was made from (`git rev-parse HEAD`); official skill installs pin to it.
declare const ORCA_BUILD_COMMIT: string

// Brand & edition compile-time constants (defaulting to official Orca / personal-fleet when unset).
declare const ORCA_BRAND_PRODUCT_NAME: string
declare const ORCA_BRAND_APP_ID: string
declare const ORCA_EDITION_MODE: 'personal-fleet' | 'commercial-studio'
declare const ORCA_CLOUD_CONTROL_PLANE_URL: string | null
