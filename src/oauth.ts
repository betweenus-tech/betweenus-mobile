// Public registration details, never the OAuth client secret.
const clientId = process.env.EXPO_PUBLIC_MCP_CLIENT_ID;
const callback = process.env.EXPO_PUBLIC_MCP_REDIRECT_URI;

export function validCallback(raw: string, registered = callback) {
  if (!registered) return false;
  try {
    const target = new URL(raw);
    return (
      target.protocol === "https:" &&
      !target.username &&
      !target.password &&
      !target.hash &&
      target.origin + target.pathname === registered
    );
  } catch {
    return false;
  }
}
export function expectedAuthorization(
  request: {
    authorization_id: string;
    scope: string;
    redirect_uri: string;
    client: { id: string };
    user: { id: string };
  },
  id: string,
  subject: string,
) {
  const scopes = request.scope.split(/\s+/);
  return (
    !!clientId &&
    request.client.id === clientId &&
    request.user.id === subject &&
    request.authorization_id === id &&
    request.redirect_uri === callback &&
    validCallback(request.redirect_uri) &&
    scopes.includes("email") &&
    scopes.every((s) => s === "email" || s === "openid")
  );
}
