import { Platform } from 'react-native';

import { usingApi } from './backend';

const isResetPage = () =>
  usingApi && Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname.replace(/\/$/, '') === '/reset-password';

/** The token of a "forgot password" link from our own backend (…/reset-password?token=…), read once at startup. */
function readToken() {
  return isResetPage() ? new URLSearchParams(window.location.search).get('token') : null;
}

let token = readToken();
export const resetToken = () => token;

/** Takes the token out of the address bar and the history. Call it once the router has settled: it writes the address too. */
export function hideResetToken() {
  if (isResetPage()) window.history.replaceState(window.history.state, '', '/reset-password');
}

export const forgetResetToken = () => {
  token = null;
};
