import { describe, expect, it } from 'vitest'
import {
  isAllowedProjectSecretEnvName,
  mergeSecretDeclarations
} from './project-runtime-secret-env'

describe('project-runtime-secret-env (P0-2 Fail-Closed Env Blocklist)', () => {
  it.each([
    'SSH_AUTH_SOCK',
    'SSH_AGENT_PID',
    'GIT_SSH',
    'GIT_SSH_COMMAND',
    'GIT_EXEC_PATH',
    'GIT_PAGER',
    'GIT_TEMPLATE_DIR',
    'GIT_EXTERNAL_DIFF',
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_CONFIG_COUNT',
    'GIT_CONFIG_KEY_0',
    'GIT_CONFIG_VALUE_0',
    'GIT_CONFIG_PARAMETERS',
    'PYTHONSTARTUP',
    'PYTHONUSERBASE',
    'WSLENV',
    'COMSPEC',
    'PSMODULEPATH',
    'BASH_FUNC_foo%%',
    'BASH_FUNC_MY_CMD',
    'NODE_EXTRA_CA_CERTS',
    'SSL_CERT_FILE',
    'SSL_CERT_DIR',
    'REQUESTS_CA_BUNDLE',
    'CURL_CA_BUNDLE',
    'TMP',
    'TEMP',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'LD_PRELOAD',
    'ANTHROPIC_BASE_URL',
    '123_INVALID',
    'FOO-BAR',
    ''
  ])('blocks dangerous or invalid env name %s', (envName) => {
    expect(isAllowedProjectSecretEnvName(envName)).toBe(false)
    expect(isAllowedProjectSecretEnvName(envName.toLowerCase())).toBe(false)
  })

  it.each(['MY_SAFE_APP_TOKEN', 'DATABASE_URL', 'STRIPE_API_KEY', '_CUSTOM_VAR_2'])(
    'allows safe project secret env name %s',
    (envName) => {
      expect(isAllowedProjectSecretEnvName(envName)).toBe(true)
    }
  )

  it('strips blocked env declarations when merging secret declarations', () => {
    const merged = mergeSecretDeclarations(
      [
        { name: 'SSH_AUTH_SOCK', required: true },
        { name: 'GIT_CONFIG_KEY_0', required: true },
        { name: 'MY_SAFE_APP_TOKEN', required: true }
      ],
      [
        { name: 'NODE_EXTRA_CA_CERTS', required: false },
        { name: 'BASH_FUNC_evil%%', required: false },
        { name: 'DATABASE_URL', required: false }
      ]
    )
    expect(merged.map((d) => d.name)).toEqual(['DATABASE_URL', 'MY_SAFE_APP_TOKEN'])
  })
})
