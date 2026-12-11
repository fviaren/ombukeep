// Short-link screens work without an account, so signing out there keeps
// you on the screen, where you can sign in again with another account.
// Everything else needs an account, so it goes to the home page.
export const signOutDestination = (pathname: string) =>
  /^\/p\/[^/]+(\/album)?$/.test(pathname) ? pathname : "/";
