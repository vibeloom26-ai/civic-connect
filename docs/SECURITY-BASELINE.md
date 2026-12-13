# Security baseline

## Controls exercised locally

Local setup generates random secrets and refuses to overwrite an existing environment. Compose publishes three loopback ports. Application configuration validates mode, origin, protocols, credentials and ports. Development identity requires a loopback binding, explicit enablement, an operator key, an active synthetic persona and a 15-minute session. Tokens are hashed at rest. The session guard checks expiry and the active user on each request. The role grant must cover both ward and department. A logout revokes the session and appends an audit event in one transaction.

Inputs use allowlists and parameterized queries. Responses carry a server-generated request ID. Errors return short codes. Logs record event, request ID, method and status, excluding request bodies, tokens and contact data. The API sets security headers, limits requests per client process and restricts browser origins. The runtime database role has read privileges on reference data, limited session privileges and insert-only audit access. Migration credentials are for local development and migration jobs; inject only needed secrets in a deployment.

## Outstanding before live use

A production owner must define lawful collection, retention, deletion, disclosure, recording and publication consent, emergency referrals, redaction and incident response. Implement verified identity providers, officer MFA, secret rotation, encrypted transport to all services, upload scanning, managed backups, restore drills, centralized audit integrity and review, multi-instance abuse controls and external security/accessibility review. Validate Telugu/Hindi translations with local speakers. No real citizen, officer or case data belongs in the prototype. Local object-storage administrator credentials apply only to this isolated stack.

The environment example contains placeholders. Keep generated .env files private. If a credential is exposed, rotate it in the backing service and local configuration. Changing .env alone does not rotate existing database roles.
