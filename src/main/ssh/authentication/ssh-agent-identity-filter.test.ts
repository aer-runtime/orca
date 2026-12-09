import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type * as Ssh2 from 'ssh2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as ssh2LoadModule from './ssh2-module-load'
import { createIdentityFilteredAgent } from './ssh-agent-identity-filter'

const realSsh2 = ssh2LoadModule.loadSsh2()
const tempDirs: string[] = []

afterEach(() => {
  vi.restoreAllMocks()
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

function makeParsedKeyPair() {
  const pair = realSsh2.utils.generateKeyPairSync('ed25519')
  const parsed = realSsh2.utils.parseKey(pair.public)
  if (parsed instanceof Error || Array.isArray(parsed)) {
    throw new Error('Failed to parse generated ed25519 public key')
  }
  return { ...pair, parsed }
}

describe('IdentityFilteredAgent (P0-1 Fail-Closed SSH Agent Isolation)', () => {
  it('never exposes raw agent.getStream and blocks unauthorized key signing while allowing configured key', () => {
    const allowed = makeParsedKeyPair()
    const forbidden = makeParsedKeyPair()

    const dir = mkdtempSync(join(tmpdir(), 'orca-ssh-filter-'))
    tempDirs.push(dir)
    const allowedKeyPath = join(dir, 'id_allowed')
    writeFileSync(allowedKeyPath, allowed.private, 'utf-8')
    writeFileSync(`${allowedKeyPath}.pub`, allowed.public, 'utf-8')

    const signSpy = vi.fn(
      (
        _pubKey: Ssh2.ParsedKey | Buffer | string,
        _data: Buffer,
        optionsOrCb: Ssh2.SigningRequestOptions | Ssh2.SignCallback,
        cb?: Ssh2.SignCallback
      ) => {
        const done = typeof optionsOrCb === 'function' ? optionsOrCb : cb
        done?.(undefined, Buffer.from('signed-ok'))
      }
    )
    const fakeRawGetStream = vi.fn()

    class MockHostAgent extends realSsh2.BaseAgent<Ssh2.ParsedKey | Buffer | string> {
      getIdentities(cb: Ssh2.IdentityCallback<Ssh2.ParsedKey | Buffer | string>): void {
        cb(undefined, [allowed.parsed, forbidden.parsed])
      }
      sign = signSpy
      getStream = fakeRawGetStream
    }

    vi.spyOn(ssh2LoadModule, 'loadSsh2').mockReturnValue({
      ...realSsh2,
      createAgent: () => new MockHostAgent()
    })

    const filtered = createIdentityFilteredAgent('/tmp/mock-agent.sock', [allowedKeyPath])
    expect(filtered).toBeDefined()

    // P0-1A: getStream must NEVER be forwarded from the underlying host SSH agent
    expect(filtered!.getStream).toBeUndefined()

    // Identities are strictly filtered to allowedKeys
    let listedKeys: Ssh2.KnownPublicKeys<Ssh2.ParsedKey | Buffer | string> | undefined
    filtered!.getIdentities((err, keys) => {
      expect(err).toBeUndefined()
      listedKeys = keys
    })
    expect(listedKeys).toHaveLength(1)
    expect(allowed.parsed.equals(listedKeys![0] as Ssh2.ParsedKey)).toBe(true)

    // P0-1B Red: sign() with an unapproved host key must fail closed without calling underlying agent.sign
    let deniedError: Error | undefined
    filtered!.sign(forbidden.parsed, Buffer.from('challenge'), (err) => {
      deniedError = err ?? undefined
    })
    expect(deniedError).toBeInstanceOf(Error)
    expect(deniedError?.message).toContain('ERR_SSH_AGENT_KEY_NOT_ALLOWED')
    expect(signSpy).not.toHaveBeenCalled()

    // P0-1B Red (options overload & raw Buffer/string pubKey): also rejected fail-closed
    let deniedWithOptionsError: Error | undefined
    filtered!.sign(forbidden.parsed.getPublicSSH(), Buffer.from('challenge'), {}, (err) => {
      deniedWithOptionsError = err ?? undefined
    })
    expect(deniedWithOptionsError?.message).toContain('ERR_SSH_AGENT_KEY_NOT_ALLOWED')
    expect(signSpy).not.toHaveBeenCalled()

    // Blue: sign() with an approved key delegates cleanly to underlying agent.sign
    let sigResult: Buffer | undefined
    filtered!.sign(allowed.parsed, Buffer.from('challenge'), (err, signature) => {
      expect(err).toBeUndefined()
      sigResult = signature
    })
    expect(signSpy).toHaveBeenCalledTimes(1)
    expect(sigResult?.toString()).toBe('signed-ok')
  })
})
