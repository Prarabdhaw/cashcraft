import { OAuth2Client } from 'google-auth-library';

export function googleVerifier(clientId) {
  const client = new OAuth2Client(clientId);
  return async (idToken) => {
    const ticket = await client.verifyIdToken({ idToken, audience: clientId });
    return ticket.getPayload();
  };
}
