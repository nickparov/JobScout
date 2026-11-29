import keytar from 'keytar';
import type {
  OAuthDiscoveryState,
  StoredOAuthClientInformation,
  StoredOAuthTokens,
} from '@modelcontextprotocol/client';

const SERVICE = 'jobscout';

type StoredBlob = {
  tokensByIssuer: Record<string, StoredOAuthTokens>;
  clientByIssuer: Record<string, StoredOAuthClientInformation>;
  discovery?: OAuthDiscoveryState;
  codeVerifier?: string;
  lastState?: string;
  latestIssuer?: string;
};

const ACCOUNT = 'simplify-oauth';

async function readBlob(): Promise<StoredBlob> {
  const raw = await keytar.getPassword(SERVICE, ACCOUNT);
  if (!raw) {
    return { tokensByIssuer: {}, clientByIssuer: {} };
  }
  try {
    return JSON.parse(raw) as StoredBlob;
  } catch {
    return { tokensByIssuer: {}, clientByIssuer: {} };
  }
}

async function writeBlob(blob: StoredBlob): Promise<void> {
  await keytar.setPassword(SERVICE, ACCOUNT, JSON.stringify(blob));
}

export class OAuthTokenStorage {
  async getTokens(issuer?: string): Promise<StoredOAuthTokens | undefined> {
    const blob = await readBlob();
    if (issuer) return blob.tokensByIssuer[issuer];
    if (blob.latestIssuer) return blob.tokensByIssuer[blob.latestIssuer];
    const first = Object.values(blob.tokensByIssuer)[0];
    return first;
  }

  async saveTokens(tokens: StoredOAuthTokens, issuer?: string): Promise<void> {
    const blob = await readBlob();
    const key = issuer ?? tokens.issuer ?? blob.latestIssuer ?? 'default';
    blob.tokensByIssuer[key] = tokens;
    blob.latestIssuer = key;
    await writeBlob(blob);
  }

  async getClientInformation(
    issuer?: string
  ): Promise<StoredOAuthClientInformation | undefined> {
    const blob = await readBlob();
    if (issuer) return blob.clientByIssuer[issuer];
    if (blob.latestIssuer) return blob.clientByIssuer[blob.latestIssuer];
    return Object.values(blob.clientByIssuer)[0];
  }

  async saveClientInformation(
    info: StoredOAuthClientInformation,
    issuer?: string
  ): Promise<void> {
    const blob = await readBlob();
    const key = issuer ?? info.issuer ?? blob.latestIssuer ?? 'default';
    blob.clientByIssuer[key] = info;
    blob.latestIssuer = key;
    await writeBlob(blob);
  }

  async getDiscoveryState(): Promise<OAuthDiscoveryState | undefined> {
    const blob = await readBlob();
    return blob.discovery;
  }

  async saveDiscoveryState(state: OAuthDiscoveryState): Promise<void> {
    const blob = await readBlob();
    blob.discovery = state;
    await writeBlob(blob);
  }

  async getCodeVerifier(): Promise<string | undefined> {
    const blob = await readBlob();
    return blob.codeVerifier;
  }

  async saveCodeVerifier(verifier: string): Promise<void> {
    const blob = await readBlob();
    blob.codeVerifier = verifier;
    await writeBlob(blob);
  }

  async getLastState(): Promise<string | undefined> {
    const blob = await readBlob();
    return blob.lastState;
  }

  async saveLastState(state: string): Promise<void> {
    const blob = await readBlob();
    blob.lastState = state;
    await writeBlob(blob);
  }

  async invalidate(scope: 'all' | 'client' | 'tokens' | 'verifier' | 'discovery'): Promise<void> {
    if (scope === 'all') {
      await keytar.deletePassword(SERVICE, ACCOUNT);
      return;
    }
    const blob = await readBlob();
    if (scope === 'tokens') blob.tokensByIssuer = {};
    if (scope === 'client') blob.clientByIssuer = {};
    if (scope === 'verifier') delete blob.codeVerifier;
    if (scope === 'discovery') delete blob.discovery;
    await writeBlob(blob);
  }

  async clearAll(): Promise<void> {
    await keytar.deletePassword(SERVICE, ACCOUNT);
  }
}
