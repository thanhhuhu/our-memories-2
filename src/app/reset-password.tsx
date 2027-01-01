import { Redirect } from 'expo-router';

/**
 * Where a "forgot password" link from our own backend lands. The link was already read at startup
 * (src/lib/reset-link.ts) and the new password is asked for before any screen shows, so just go home.
 */
export default function ResetPasswordScreen() {
  return <Redirect href="/home" />;
}
