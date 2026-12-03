import {
  Client,
  StreamableHTTPClientTransport,
  UnauthorizedError,
  IssuerMismatchError,
} from '@modelcontextprotocol/client';
import type { IMcpClient, McpToolDefinition } from '../../application/ports/IMcpClient.js';
import { DiscoveryError } from '../../../discovery/domain/errors/DiscoveryError.js';
import { DiscoveryErrorCode } from '../../../discovery/domain/enums/DiscoveryErrorCode.js';
import { logger } from '../../../../platform/logging/logger.js';
import { sleep } from '../../../../platform/util/sleep.js';
import { SimplifyOAuthProvider } from './auth/OAuthProvider.js';

export interface McpClientOptions {
  serverUrl: string;
  authProvider: SimplifyOAuthProvider;
  requestTimeoutMs?: number;
  maxRetries?: number;
}

function mapTransportError(error: unknown): DiscoveryError {
  if (error instanceof DiscoveryError) return error;
  if (error instanceof UnauthorizedError) {
    return new DiscoveryError(
      DiscoveryErrorCode.AUTHENTICATION_REQUIRED,
      'Authentication required for Simplify MCP',
      { cause: error }
    );
  }
  const message = error instanceof Error ? error.message : String(error);
  if (/does not support dynamic client registration/i.test(message)) {
    return new DiscoveryError(
      DiscoveryErrorCode.AUTHORIZATION_FAILED,
      [
        'Simplify OAuth does not support Dynamic Client Registration.',
        'It does support Client ID Metadata Documents (CIMD).',
        'Host public/oauth-client-metadata.json at a public HTTPS URL',
        '(set client_id in that JSON to the same URL), then set',
        'OAUTH_CLIENT_METADATA_URL in .env and re-run npm run auth:simplify.',
        'See docs/simplify-mcp-capabilities.md.',
      ].join(' '),
      { cause: error }
    );
  }
  if (/timeout/i.test(message)) {
    return new DiscoveryError(DiscoveryErrorCode.REQUEST_TIMEOUT, message, {
      retryable: true,
      cause: error,
    });
  }
  if (/429|rate.?limit/i.test(message)) {
    return new DiscoveryError(DiscoveryErrorCode.RATE_LIMITED, message, {
      retryable: true,
      cause: error,
    });
  }
  return new DiscoveryError(DiscoveryErrorCode.CONNECTION_FAILED, message, {
    retryable: true,
    cause: error,
  });
}

export class McpClient implements IMcpClient {
  private client: Client | null = null;
  private transport: StreamableHTTPClientTransport | null = null;
  private readonly serverUrl: URL;
  private readonly authProvider: SimplifyOAuthProvider;
  private readonly requestTimeoutMs: number;
  private readonly maxRetries: number;

  constructor(options: McpClientOptions) {
    this.serverUrl = new URL(options.serverUrl);
    this.authProvider = options.authProvider;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 30_000;
    this.maxRetries = options.maxRetries ?? 3;
  }

  async connect(): Promise<void> {
    await this.connectInternal(true);
  }

  private async connectInternal(allowInteractiveAuth: boolean): Promise<void> {
    await this.disconnect();

    // Listen before connect so browser redirect cannot race the callback server.
    const callback = allowInteractiveAuth
      ? this.authProvider.startCallbackServer()
      : null;

    this.client = new Client({ name: 'jobscout', version: '1.0.0' });
    this.transport = new StreamableHTTPClientTransport(this.serverUrl, {
      authProvider: this.authProvider,
    });

    try {
      await this.client.connect(this.transport);
      callback?.close();
      logger.info({ url: this.serverUrl.href }, 'Connected to Simplify MCP');
      return;
    } catch (error) {
      if (!(error instanceof UnauthorizedError) || !allowInteractiveAuth || !callback) {
        callback?.close();
        throw mapTransportError(error);
      }
    }

    // Interactive OAuth: browser opened by provider.redirectToAuthorization
    const callbackParams = await callback.wait();
    try {
      await this.transport.finishAuth(callbackParams);
    } catch (error) {
      if (error instanceof IssuerMismatchError) {
        throw new DiscoveryError(
          DiscoveryErrorCode.AUTHORIZATION_FAILED,
          'Authorization failed: issuer mismatch',
          { cause: error }
        );
      }
      throw new DiscoveryError(
        DiscoveryErrorCode.AUTHORIZATION_FAILED,
        'Failed to complete OAuth token exchange',
        { cause: error }
      );
    }

    // Fresh transport required after finishAuth
    this.client = new Client({ name: 'jobscout', version: '1.0.0' });
    this.transport = new StreamableHTTPClientTransport(this.serverUrl, {
      authProvider: this.authProvider,
    });
    try {
      await this.client.connect(this.transport);
      logger.info('Simplify MCP authenticated and connected');
    } catch (error) {
      throw mapTransportError(error);
    }
  }

  async listTools(): Promise<McpToolDefinition[]> {
    const client = this.requireClient();
    try {
      const result = await client.listTools(undefined, {
        timeout: this.requestTimeoutMs,
      });
      return result.tools.map((tool) => {
        const mapped: McpToolDefinition = { name: tool.name };
        if (tool.description !== undefined) mapped.description = tool.description;
        if (tool.inputSchema !== undefined) mapped.inputSchema = tool.inputSchema;
        if ('outputSchema' in tool && tool.outputSchema !== undefined) {
          mapped.outputSchema = tool.outputSchema;
        }
        return mapped;
      });
    } catch (error) {
      throw mapTransportError(error);
    }
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    let attempt = 0;
    let lastError: unknown;

    while (attempt <= this.maxRetries) {
      attempt += 1;
      try {
        const client = this.requireClient();
        const result = await client.callTool(
          { name, arguments: args },
          { timeout: this.requestTimeoutMs }
        );
        return result;
      } catch (error) {
        lastError = error;
        const mapped = mapTransportError(error);
        if (!mapped.retryable || attempt > this.maxRetries) {
          throw mapped;
        }
        const backoff = Math.min(30_000, 500 * 2 ** (attempt - 1));
        const jitter = Math.floor(Math.random() * 250);
        logger.warn(
          { attempt, backoff, tool: name },
          'Transient MCP failure; retrying'
        );
        await sleep(backoff + jitter);
      }
    }

    throw mapTransportError(lastError);
  }

  async disconnect(): Promise<void> {
    try {
      await this.transport?.close();
    } catch {
      // ignore close errors
    }
    try {
      await this.client?.close();
    } catch {
      // ignore close errors
    }
    this.transport = null;
    this.client = null;
  }

  private requireClient(): Client {
    if (!this.client) {
      throw new DiscoveryError(
        DiscoveryErrorCode.CONNECTION_FAILED,
        'MCP client is not connected'
      );
    }
    return this.client;
  }
}
