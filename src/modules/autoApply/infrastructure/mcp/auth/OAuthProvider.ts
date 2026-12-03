import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import open from 'open';
import {
  type OAuthClientInformationContext,
  type OAuthClientMetadata,
  type OAuthClientProvider,
  type OAuthDiscoveryState,
  type StoredOAuthClientInformation,
  type StoredOAuthTokens,
} from '@modelcontextprotocol/client';
import { logger } from '../../../../../platform/logging/logger.js';
import { OAuthTokenStorage } from './OAuthTokenStorage.js';

export interface OAuthProviderOptions {
  clientName?: string;
  callbackPort: number;
  callbackPath: string;
  storage?: OAuthTokenStorage;
  /** HTTPS Client ID Metadata Document URL (preferred for Simplify). */
  clientMetadataUrl?: string;
  /** Pre-registered client id (alternative to CIMD / DCR). */
  staticClientId?: string;
  staticClientSecret?: string;
}

export class SimplifyOAuthProvider implements OAuthClientProvider {
  readonly storage: OAuthTokenStorage;
  readonly redirectUrl: string;
  readonly clientMetadata: OAuthClientMetadata;
  readonly clientMetadataUrl?: string;

  private readonly callbackPort: number;
  private readonly callbackPath: string;
  private readonly staticClientId?: string;
  private readonly staticClientSecret?: string;

  private memoryTokens?: StoredOAuthTokens;
  private memoryClients = new Map<string, StoredOAuthClientInformation>();
  private memoryDiscovery?: OAuthDiscoveryState;
  private memoryVerifier?: string;
  lastState?: string;

  constructor(options: OAuthProviderOptions) {
    this.storage = options.storage ?? new OAuthTokenStorage();
    this.callbackPort = options.callbackPort;
    this.callbackPath = options.callbackPath.startsWith('/')
      ? options.callbackPath
      : `/${options.callbackPath}`;
    this.redirectUrl = `http://127.0.0.1:${this.callbackPort}${this.callbackPath}`;
    if (options.clientMetadataUrl) {
      this.clientMetadataUrl = options.clientMetadataUrl;
    }
    if (options.staticClientId) this.staticClientId = options.staticClientId;
    if (options.staticClientSecret) this.staticClientSecret = options.staticClientSecret;
    this.clientMetadata = {
      client_name: options.clientName ?? 'JobScout',
      redirect_uris: [
        this.redirectUrl,
        `http://localhost:${this.callbackPort}${this.callbackPath}`,
      ],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      application_type: 'native',
      // Autopilot / jobs:auto-apply requires write (Apply) scope.
      scope: 'mcp:read mcp:write',
    };
  }

  async clientInformation(
    ctx?: OAuthClientInformationContext
  ): Promise<StoredOAuthClientInformation | undefined> {
    const issuer = ctx?.issuer;

    if (this.staticClientId) {
      const info: StoredOAuthClientInformation = {
        client_id: this.staticClientId,
        ...(this.staticClientSecret ? { client_secret: this.staticClientSecret } : {}),
        ...(issuer ? { issuer } : {}),
      };
      return info;
    }

    if (issuer && this.memoryClients.has(issuer)) {
      return this.memoryClients.get(issuer);
    }
    const stored = await this.storage.getClientInformation(issuer);
    if (stored && issuer) this.memoryClients.set(issuer, stored);
    return stored;
  }

  async saveClientInformation(
    info: StoredOAuthClientInformation,
    ctx?: OAuthClientInformationContext
  ): Promise<void> {
    const issuer = ctx?.issuer ?? info.issuer;
    if (issuer) this.memoryClients.set(issuer, info);
    await this.storage.saveClientInformation(info, issuer);
  }

  async tokens(ctx?: OAuthClientInformationContext): Promise<StoredOAuthTokens | undefined> {
    if (!ctx?.issuer && this.memoryTokens) return this.memoryTokens;
    const stored = await this.storage.getTokens(ctx?.issuer);
    if (stored) this.memoryTokens = stored;
    return stored;
  }

  async saveTokens(
    tokens: StoredOAuthTokens,
    ctx?: OAuthClientInformationContext
  ): Promise<void> {
    this.memoryTokens = tokens;
    await this.storage.saveTokens(tokens, ctx?.issuer ?? tokens.issuer);
  }

  state(): string {
    this.lastState = crypto.randomUUID();
    void this.storage.saveLastState(this.lastState);
    return this.lastState;
  }

  async saveDiscoveryState(state: OAuthDiscoveryState): Promise<void> {
    this.memoryDiscovery = state;
    await this.storage.saveDiscoveryState(state);
  }

  async discoveryState(): Promise<OAuthDiscoveryState | undefined> {
    if (this.memoryDiscovery) return this.memoryDiscovery;
    const stored = await this.storage.getDiscoveryState();
    if (stored) this.memoryDiscovery = stored;
    return stored;
  }

  async redirectToAuthorization(authorizationUrl: URL): Promise<void> {
    const requestedScope = authorizationUrl.searchParams.get('scope') ?? '(none)';
    logger.info(
      { redirectUrl: this.redirectUrl, requestedScope },
      'Opening browser for Simplify OAuth authorization…'
    );
    // Always print to stdout so progress is visible even if the logger is misconfigured.
    console.log('\nOpening browser for Simplify OAuth…');
    console.log(`If no window appears, open this URL manually:\n${authorizationUrl.toString()}\n`);
    console.log(`Waiting for callback on ${this.redirectUrl}`);
    console.log(`Requested scope: ${requestedScope}`);
    console.log(
      'In the Simplify consent UI, approve BOTH read and write/Apply (mcp:write).'
    );
    console.log('If you only approve read, auto-apply will fail with insufficient_scope.\n');
    try {
      await open(authorizationUrl.toString());
    } catch (error) {
      console.error(
        'Failed to open the browser automatically:',
        error instanceof Error ? error.message : error
      );
      console.error('Open the URL above manually to continue.');
    }
  }

  async saveCodeVerifier(codeVerifier: string): Promise<void> {
    this.memoryVerifier = codeVerifier;
    await this.storage.saveCodeVerifier(codeVerifier);
  }

  async codeVerifier(): Promise<string> {
    if (this.memoryVerifier) return this.memoryVerifier;
    const stored = await this.storage.getCodeVerifier();
    if (!stored) throw new Error('No PKCE code verifier available');
    this.memoryVerifier = stored;
    return stored;
  }

  async invalidateCredentials(
    scope: 'all' | 'client' | 'tokens' | 'verifier' | 'discovery'
  ): Promise<void> {
    if (scope === 'all' || scope === 'tokens') delete this.memoryTokens;
    if (scope === 'all' || scope === 'client') this.memoryClients.clear();
    if (scope === 'all' || scope === 'verifier') delete this.memoryVerifier;
    if (scope === 'all' || scope === 'discovery') delete this.memoryDiscovery;
    await this.storage.invalidate(scope);
  }

  /**
   * Starts the loopback callback server immediately so redirects cannot race the listener.
   * Call `close()` if authentication ends up unused (e.g. cached tokens still valid).
   */
  startCallbackServer(timeoutMs = 5 * 60_000): {
    wait: () => Promise<URLSearchParams>;
    close: () => void;
  } {
    let settle: {
      resolve: (params: URLSearchParams) => void;
      reject: (error: Error) => void;
    } | null = null;

    const waitPromise = new Promise<URLSearchParams>((resolve, reject) => {
      settle = { resolve, reject };
    });

    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      try {
        const url = new URL(req.url ?? '/', `http://127.0.0.1:${this.callbackPort}`);
        if (url.pathname !== this.callbackPath) {
          res.writeHead(404).end('Not found');
          return;
        }

        const params = url.searchParams;
        const state = params.get('state');
        if (this.lastState && state !== this.lastState) {
          res.writeHead(400).end('Invalid OAuth state');
          cleanup();
          settle?.reject(new Error('OAuth state mismatch'));
          return;
        }

        if (params.get('error')) {
          res.writeHead(400).end('Authorization failed');
          cleanup();
          // Do not render attacker-controlled error_description
          settle?.reject(new Error('Authorization failed'));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<html><body><h1>JobScout authenticated</h1><p>You can close this window and return to the terminal.</p></body></html>'
        );
        cleanup();
        settle?.resolve(params);
      } catch (error) {
        res.writeHead(500).end('Callback error');
        cleanup();
        settle?.reject(error instanceof Error ? error : new Error(String(error)));
      }
    });

    const cleanup = () => {
      clearTimeout(timer);
      server.close();
    };

    server.on('error', (error) => {
      clearTimeout(timer);
      settle?.reject(error instanceof Error ? error : new Error(String(error)));
    });

    server.listen(this.callbackPort, '127.0.0.1');

    const timer = setTimeout(() => {
      server.close();
      settle?.reject(new Error('OAuth callback timed out'));
    }, timeoutMs);

    return {
      wait: () => waitPromise,
      close: () => cleanup(),
    };
  }
}
