CREATE TABLE IF NOT EXISTS dsh_newsletter_consent (
  email TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK (state IN ('pending','confirming','confirmed','unsubscribing','revoked')),
  consent_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS dsh_newsletter_consent_expiry ON dsh_newsletter_consent(expires_at);

ALTER TABLE dsh_newsletter_consent ADD COLUMN revision INTEGER DEFAULT 0;
ALTER TABLE dsh_newsletter_consent ADD COLUMN operation_at INTEGER DEFAULT 0;
-- Historical tokens were issued against an external directory, which could
-- receive opt-outs independently. Only newly issued tokens can activate a member.
ALTER TABLE dsh_newsletter_consent ADD COLUMN local_claim INTEGER DEFAULT 0;

-- Membership survives token expiry. A withdrawn address can subscribe again only
-- after a fresh application and a new email confirmation.
CREATE TABLE IF NOT EXISTS dsh_newsletter_members (
  email TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('confirmed','revoked')),
  consent_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
