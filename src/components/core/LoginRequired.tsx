import { StatusPage } from "./StatusPage";
import { LoginButton } from "./LoginButton";

/**
 * Interstitial shown when someone whose session has expired opens a page that
 * requires login. Middleware sends visitors with no session cookie straight to
 * sign in (`handleSignIn`); it can't tell that a cookie has expired.
 */
export function LoginRequired() {
  return (
    <StatusPage
      type="unauthenticated"
      action={<LoginButton>Sign in</LoginButton>}
    />
  );
}
