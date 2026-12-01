import { Redirect } from 'expo-router';

// Signing in happens in the root layout (components/login.tsx); once in, go straight home.
export default function Index() {
  return <Redirect href="/home" />;
}
