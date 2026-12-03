// Unit proofs for the attempt store's key/window semantics — the parts the
// action-level tests can't pin: casing, IP independence, sanitization output,
// expiry/retryAfterMs with injected clocks, bounded growth, and the drift
// guard against the core auth config's pinned constants. No vi.mock here:
// the real core/auth module imports DB-quietly (lazy singleton) purely so
// this file can read its constants.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  SIGN_IN_MAX_ATTEMPTS as CORE_SIGN_IN_MAX_ATTEMPTS,
  SIGN_IN_WINDOW_SECONDS as CORE_SIGN_IN_WINDOW_SECONDS,
} from '../../core/auth/index.ts'
import {
  attemptStoreSize,
  clearSignInAttempts,
  consumeSignInAttempt,
  resetSignInAttempts,
  signInAttemptKey,
  SIGN_IN_MAX_ATTEMPTS,
  SIGN_IN_WINDOW_MS,
} from './rate-limit.ts'

// Fixed pseudo-clock for deterministic window math.
const T0 = 1_700_000_000_000

beforeEach(() => {
  resetSignInAttempts()
})

describe('attempt keys', () => {
  it('email casing can never fork a bucket', () => {
    expect(signInAttemptKey('203.0.113.7', 'AMA@Logo.Church')).toBe(
      signInAttemptKey('203.0.113.7', 'ama@logo.church'),
    )
  })

  it('the same email from different IPs gets independent buckets', () => {
    expect(signInAttemptKey('203.0.113.7', 'ama@logo.church')).not.toBe(
      signInAttemptKey('198.51.100.4', 'ama@logo.church'),
    )
  })

  it('IP tokens sanitize to [0-9a-fA-F:.] — no separator injection', () => {
    // '|' and '@' are stripped from the IP token, so the forged value cannot
    // produce another client's key ('203.0.113.7|ama@logo.church' collapses
    // to an inert token instead of reaching the victim's '203.0.113.7|…').
    expect(signInAttemptKey('203.0.113.7|ama@logo.church', 'kwame@logo.church')).toBe(
      '203.0.113.7aa.cc|kwame@logo.church',
    )
  })

  it('empty or fully-stripped IPs share the unknown-ip bucket', () => {
    expect(signInAttemptKey('xyzzy|!!', 'ama@logo.church')).toBe('unknown-ip|ama@logo.church')
    expect(signInAttemptKey(undefined, 'ama@logo.church')).toBe('unknown-ip|ama@logo.church')
  })
})

describe('window semantics', () => {
  it('blocks the 6th attempt, allows again exactly at window expiry', () => {
    const key = 'unit|ama@logo.church'
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS; i++) {
      expect(consumeSignInAttempt(key, T0).allowed).toBe(true)
    }
    // Just before expiry: blocked, with a sane retryAfterMs.
    const nearly = consumeSignInAttempt(key, T0 + SIGN_IN_WINDOW_MS - 1)
    expect(nearly.allowed).toBe(false)
    expect(nearly.retryAfterMs).toBeGreaterThan(0)
    expect(nearly.retryAfterMs).toBeLessThanOrEqual(SIGN_IN_WINDOW_MS)
    // At expiry: the window restarts.
    expect(consumeSignInAttempt(key, T0 + SIGN_IN_WINDOW_MS).allowed).toBe(true)
  })
})

describe('clearSignInAttempts', () => {
  it('clears exactly the given key', () => {
    const victim = 'ip|v@logo.church'
    const other = 'ip|o@logo.church'
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS; i++) {
      consumeSignInAttempt(victim, T0)
      consumeSignInAttempt(other, T0)
    }
    expect(consumeSignInAttempt(victim, T0).allowed).toBe(false)
    clearSignInAttempts(victim)
    expect(consumeSignInAttempt(victim, T0).allowed).toBe(true)
    // The untouched key stays capped.
    expect(consumeSignInAttempt(other, T0).allowed).toBe(false)
  })
})

describe('bounded growth', () => {
  it('a fresh-key flood stays bounded under the prune threshold', () => {
    // 10_500 brand-new keys, none of which expire during the flood: expired-
    // bucket sweeping alone could never shrink this, so the oldest-window
    // eviction must keep the store at/below the 10_000 prune threshold.
    for (let i = 0; i < 10_500; i++) {
      consumeSignInAttempt(`flood-${i}`, T0)
    }
    expect(attemptStoreSize()).toBeLessThanOrEqual(10_000)
  })
})

describe('drift guard against the core auth config', () => {
  it('feature and core pin identical attempt/window numbers', () => {
    expect(SIGN_IN_MAX_ATTEMPTS).toBe(CORE_SIGN_IN_MAX_ATTEMPTS)
    expect(SIGN_IN_WINDOW_MS).toBe(CORE_SIGN_IN_WINDOW_SECONDS * 1000)
  })
})
