import { loadEnvironment } from '../../../../platform/config/environment.js';

/**
 * Prints a ready-to-host CIMD JSON document for the configured callback URL.
 * Usage: npm run auth:metadata -- --url https://example.com/oauth-client-metadata.json
 */
export function printClientMetadataDocument(metadataUrl: string): void {
  const env = loadEnvironment();
  const redirect = `http://127.0.0.1:${env.OAUTH_CALLBACK_PORT}${env.OAUTH_CALLBACK_PATH}`;
  const localhostRedirect = `http://localhost:${env.OAUTH_CALLBACK_PORT}${env.OAUTH_CALLBACK_PATH}`;

  const document = {
    client_id: metadataUrl,
    client_name: 'JobScout',
    redirect_uris: [redirect, localhostRedirect],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    application_type: 'native',
    scope: 'mcp:read mcp:write',
  };

  console.log(JSON.stringify(document, null, 2));
  console.log('\n# Host the JSON above at:');
  console.log(`#   ${metadataUrl}`);
  console.log('# Then add to .env:');
  console.log(`OAUTH_CLIENT_METADATA_URL=${metadataUrl}`);
}
