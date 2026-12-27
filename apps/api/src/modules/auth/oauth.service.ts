import type { OAuthProvider } from "@queuesys/contracts";
import type { AppEnv } from "../../config/env.js";
import { AppError } from "../../shared/errors.js";
import { deriveCodeChallenge, generateCodeVerifier, generateOAuthState } from "../../shared/security/pkce.js";

export interface OAuthProfile {
  provider: OAuthProvider;
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export interface OAuthStartData {
  authorizationUrl: string;
  state: string;
  codeVerifier: string;
}

interface ProviderConfig {
  authEndpoint: string;
  tokenEndpoint: string;
  userInfoEndpoint: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scope: string;
}

function getProviderConfig(provider: OAuthProvider, env: AppEnv): ProviderConfig {
  if (provider === "google") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_REDIRECT_URI) {
      throw AppError.notImplemented("Google OAuth is not configured on this server yet");
    }
    return {
      authEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenEndpoint: "https://oauth2.googleapis.com/token",
      userInfoEndpoint: "https://openidconnect.googleapis.com/v1/userinfo",
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri: env.GOOGLE_REDIRECT_URI,
      scope: "openid email profile",
    };
  }

  if (!env.MICROSOFT_CLIENT_ID || !env.MICROSOFT_CLIENT_SECRET || !env.MICROSOFT_REDIRECT_URI) {
    throw AppError.notImplemented("Microsoft OAuth is not configured on this server yet");
  }
  const tenant = encodeURIComponent(env.MICROSOFT_TENANT_ID);
  return {
    authEndpoint: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`,
    tokenEndpoint: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
    userInfoEndpoint: "https://graph.microsoft.com/oidc/userinfo",
    clientId: env.MICROSOFT_CLIENT_ID,
    clientSecret: env.MICROSOFT_CLIENT_SECRET,
    redirectUri: env.MICROSOFT_REDIRECT_URI,
    scope: "openid email profile",
  };
}

export function buildOAuthStart(provider: OAuthProvider, env: AppEnv): OAuthStartData {
  const cfg = getProviderConfig(provider, env);
  const state = generateOAuthState();
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = deriveCodeChallenge(codeVerifier);

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: cfg.scope,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  if (provider === "google") {
    params.set("prompt", "select_account");
  }

  return {
    authorizationUrl: `${cfg.authEndpoint}?${params.toString()}`,
    state,
    codeVerifier,
  };
}

export async function exchangeOAuthCode(
  provider: OAuthProvider,
  code: string,
  codeVerifier: string,
  env: AppEnv,
): Promise<OAuthProfile> {
  const cfg = getProviderConfig(provider, env);

  const body = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: cfg.redirectUri,
    grant_type: "authorization_code",
    code,
    code_verifier: codeVerifier,
  });

  const tokenRes = await fetch(cfg.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    throw AppError.unauthorized(`Failed to exchange ${provider} authorization code`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw AppError.unauthorized(`${provider} did not return an access token`);
  }

  const userRes = await fetch(cfg.userInfoEndpoint, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!userRes.ok) {
    throw AppError.unauthorized(`Failed to fetch ${provider} user profile`);
  }

  const profile = (await userRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (!profile.sub || !profile.email) {
    throw AppError.unauthorized(`${provider} profile is missing required email or subject`);
  }

  return {
    provider,
    providerUserId: profile.sub,
    email: profile.email.toLowerCase(),
    emailVerified: Boolean(profile.email_verified),
    name: profile.name || profile.email.split("@")[0] || "QueueSys User",
  };
}
