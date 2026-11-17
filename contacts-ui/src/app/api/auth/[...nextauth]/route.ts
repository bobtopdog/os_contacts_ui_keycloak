import NextAuth, { AuthOptions } from 'next-auth';
import KeycloakProvider from 'next-auth/providers/keycloak';
import OktaProvider from 'next-auth/providers/okta';
import { keepKeycloakTokenFresh } from '@/libs/authTokenCallbacks';

// AUTH_PROVIDER=keycloak (production, default) | okta (dev/demo)
const useOkta = process.env.AUTH_PROVIDER === 'okta';

export const authOptions: AuthOptions = {
  providers: useOkta
    ? [
        OktaProvider({
          clientId: process.env.OKTA_CLIENT_ID!,
          clientSecret: process.env.OKTA_CLIENT_SECRET!,
          issuer: process.env.OKTA_ISSUER!,   // e.g. https://<your-okta-domain>/oauth2/default
          authorization: { params: { scope: 'openid profile email groups' } },
        }),
      ]
    : [
        KeycloakProvider({
          clientId: process.env.KEYCLOAK_CLIENT_ID!,
          clientSecret: process.env.KEYCLOAK_CLIENT_SECRET!,
          issuer: process.env.KEYCLOAK_ISSUER!,
          authorization: { params: { scope: 'openid profile email' } },
        }),
      ],

  session: { maxAge: 10 * 60 * 60 },   // match Keycloak's SSO Session Max

  callbacks: {
    async jwt({ token, account, profile }) {
      // Sign-in only: copy identity claims onto the token
      if (account && profile) {
        const p = profile as Record<string, unknown>;
        token.username = (p.preferred_username as string) ?? profile.email ?? token.email ?? 'unknown';
        token.groups = (p.groups as string[]) ?? [];
        token.roles = account.provider === 'keycloak'
          ? (p.realm_access as { roles?: string[] } | undefined)?.roles ?? []
          : [];                                   // Okta has no realm roles; admin comes from groups
        token.rawClaims = p;
      }
      // Stores + refreshes Keycloak tokens; does nothing for other providers
      return keepKeycloakTokenFresh(token, account);
    },

    async session({ session, token }) {
      session.user = {
        ...session.user,
        username: token.username as string,
        roles: (token.roles as string[]) ?? [],
        groups: (token.groups as string[]) ?? [],
        rawClaims: (token.rawClaims as Record<string, unknown>) ?? {},
      };
      session.error = token.error;   // a flag only, never the tokens
      return session;
    },
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };