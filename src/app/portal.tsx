import { Redirect } from 'expo-router';

/** Old entry point, still used by links and sign-out: the social portal was replaced by the home. */
export default function PortalScreen() {
  return <Redirect href="/" />;
}
