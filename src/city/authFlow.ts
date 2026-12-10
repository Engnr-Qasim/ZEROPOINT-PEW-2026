import { CloudError } from './cloudTransport.ts'

export function authMessage(error: unknown) {
  if (!(error instanceof CloudError)) return 'The authentication service could not be reached. Check your connection and try again.'
  if (error.status === 429 || ['over_request_rate_limit', 'over_email_send_rate_limit'].includes(error.code ?? '')) return error.retryAfterSeconds
    ? 'Too many requests. Try again in about ' + error.retryAfterSeconds + ' seconds.'
    : 'Too many requests. Wait a few minutes before trying again.'
  switch (error.code) {
    case 'invalid_credentials': return 'The email address or password is incorrect.'
    case 'email_not_confirmed': return 'Confirm your email using the link in your inbox before signing in.'
    case 'user_already_exists':
    case 'email_exists': return 'An account already uses this email. Sign in or reset your password.'
    case 'weak_password': return 'Choose a stronger password that meets the account security requirements.'
    case 'same_password': return 'Choose a password different from your current password.'
    case 'otp_expired':
    case 'session_expired':
    case 'session_not_found':
    case 'bad_jwt': return 'This session or recovery link has expired. Request a fresh link or sign in again.'
    case 'validation_failed': return 'Check the information you entered and try again.'
    case 'email_address_not_authorized': return 'This email address cannot receive messages from the current authentication service. Contact your workspace administrator.'
    case 'signup_disabled':
    case 'email_provider_disabled': return 'Email account creation is currently disabled. Contact your workspace administrator.'
    default: return error.status === 401 ? 'This session has expired. Sign in again or request a fresh recovery link.' : 'Authentication could not be completed. Try again shortly.'
  }
}

export function recoveryCallback(hash: string) {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const token = params.get('access_token')
  return params.get('type') === 'recovery' && token ? token : undefined
}

let recoveryToken: string | undefined
let confirmationToken: string | undefined
export function consumeAuthRedirect(location: Location, history: History) {
  const params = new URLSearchParams(location.hash.replace(/^#/, ''))
  if (!params.has('access_token') && !params.has('error_code')) return
  recoveryToken = recoveryCallback(location.hash)
  confirmationToken = params.get('type') === 'signup' ? params.get('access_token') ?? undefined : undefined
  const route = recoveryToken ? '#/reset-password' : confirmationToken ? '#/verify-email' : params.has('error_code') ? '#/forgot-password' : '#/sign-in'
  history.replaceState(null, '', location.pathname + route)
}
export function getConfirmationToken() { return confirmationToken }
export function clearConfirmationToken() { confirmationToken = undefined }
export function getRecoveryToken() { return recoveryToken }
export function clearRecoveryToken() { recoveryToken = undefined }
