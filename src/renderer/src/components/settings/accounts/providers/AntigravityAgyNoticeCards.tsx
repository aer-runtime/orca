import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { AntigravityAccountState } from '../../../../../../shared/agent-accounts/antigravity/antigravity-account-types'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import { Button } from '../../../ui/button'
import type { AntigravityChatSignInControls } from '../../../provider-accounts/use-antigravity-chat-sign-in'
import { AccountCard, AccountCardTag } from '../account-card'
import { DetailLines } from './AntigravitySavedAccountCard'

export function AntigravityAdcNoticeCard({
  state
}: {
  state: AntigravityAccountState | null
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <AccountCard
      title={t('accounts.antigravity.adcTitle', 'gcloud credentials')}
      tags={
        <AccountCardTag tone="runtime">
          {t('accounts.antigravity.environment', 'Environment')}
        </AccountCardTag>
      }
      detail={
        <span className="min-w-0">
          {/* Chats in Orca's own agy home (Gemini API key, Enterprise) launch without it. */}
          {state?.chatUsesAgy || state?.chatAgySignedOut
            ? t(
                'accounts.antigravity.adcAuth',
                'AGY_ADC_AUTH is set, so agy and chats use gcloud · unset it to use a Google account'
              )
            : t(
                'accounts.antigravity.adcAuthTerminal',
                'AGY_ADC_AUTH is set, so agy in the terminal uses gcloud · unset it to use a Google account'
              )}
        </span>
      }
    />
  )
}

export function AntigravityNotSignedInCard({
  currentError,
  signInAlert,
  signIn,
  changed,
  changedNote
}: {
  currentError: React.ReactNode
  signInAlert: React.ReactNode
  signIn?: AntigravityChatSignInControls
  changed: boolean
  changedNote: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <AccountCard
      title={t('accounts.antigravity.notSignedIn', 'Not signed in')}
      detail={
        <DetailLines>
          {currentError ??
            signInAlert ??
            (signIn ? null : (
              <span>
                {t('accounts.antigravity.runAgy', 'Run agy on this host to sign in')}
                {' · '}
                <a
                  className="text-foreground underline underline-offset-2"
                  href="https://antigravity.google/docs/cli/install/"
                  target="_blank"
                  onClick={openAppHttpLinkFromAnchor}
                  rel="noopener noreferrer"
                >
                  {t('accounts.antigravity.signInHelp', 'Sign-in help')}
                </a>
              </span>
            ))}
          {changed ? changedNote : null}
        </DetailLines>
      }
      actions={
        signIn ? (
          <Button size="xs" disabled={signIn.signInDisabled} onClick={signIn.start}>
            {t('accounts.antigravity.signInGoogle', 'Sign in with Google')}
          </Button>
        ) : undefined
      }
    />
  )
}
