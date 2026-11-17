/**
 * Migration: community enhancements.
 *
 *   - communities: classification (open / closed_1..3) and a "hidden" flag
 *   - community_join_requests: membership requests for closed communities
 *   - community_documents: uploaded files (stored in the database, like contact documents)
 *   - community_links: document links (like contact links)
 *
 * Safe to re-run: nothing is deleted and existing communities become "open".
 *
 * Run with: npm run db:migrate:community-enhancements
 *
 * To bring a hidden community back (database administrator only):
 *   UPDATE communities SET hidden = false, hidden_at = NULL, hidden_by = NULL
 *   WHERE community_id = '<id>';
 */
require('dotenv').config({ path: '.env.local' });

const { Pool } = require('pg');

const pool = new Pool(
  process.env.NOTES_DATABASE_URL
    ? { connectionString: process.env.NOTES_DATABASE_URL }
    : {
        host: process.env.NOTES_PGHOST ?? 'localhost',
        port: parseInt(process.env.NOTES_PGPORT ?? '5432', 10),
        database: process.env.NOTES_PGDATABASE ?? 'contacts_notes_db',
        user: process.env.NOTES_PGUSER,
        password: process.env.NOTES_PGPASSWORD,
      }
);

const SQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Classification + hidden flag on communities
ALTER TABLE communities
  ADD COLUMN IF NOT EXISTS classification VARCHAR(20) NOT NULL DEFAULT 'open',
  ADD COLUMN IF NOT EXISTS hidden         BOOLEAN     NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS hidden_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS hidden_by      VARCHAR(255);

-- Keep this list in step with src/libs/communityConfig.ts
ALTER TABLE communities DROP CONSTRAINT IF EXISTS chk_community_classification;
ALTER TABLE communities ADD CONSTRAINT chk_community_classification
  CHECK (classification IN ('open', 'closed_1', 'closed_2', 'closed_3'));

-- 2. Membership requests
CREATE TABLE IF NOT EXISTS community_join_requests (
  request_id   UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID         NOT NULL REFERENCES communities(community_id) ON DELETE CASCADE,
  username     VARCHAR(255) NOT NULL,
  status       VARCHAR(20)  NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'approved', 'declined')),
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  decided_at   TIMESTAMPTZ,
  decided_by   VARCHAR(255)
);
-- One open request per person per community; history of decided ones is kept
CREATE UNIQUE INDEX IF NOT EXISTS uq_community_join_pending
  ON community_join_requests (community_id, username) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_community_join_community
  ON community_join_requests (community_id, status, created_at);

-- 3. Uploaded documents
CREATE TABLE IF NOT EXISTS community_documents (
  document_id  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID         NOT NULL REFERENCES communities(community_id) ON DELETE CASCADE,
  username     VARCHAR(255) NOT NULL,
  filename     VARCHAR(255) NOT NULL,
  mime_type    VARCHAR(255) NOT NULL,
  file_size    INTEGER      NOT NULL,
  category     VARCHAR(100) NOT NULL DEFAULT '',
  file_data    BYTEA        NOT NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_community_documents_community
  ON community_documents (community_id, created_at DESC);

-- 4. Document links
CREATE TABLE IF NOT EXISTS community_links (
  link_id      UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID         NOT NULL REFERENCES communities(community_id) ON DELETE CASCADE,
  username     VARCHAR(255) NOT NULL,
  reference    TEXT         NOT NULL,
  label        VARCHAR(255) NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_community_links_community
  ON community_links (community_id, created_at DESC);

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_community_links_updated ON community_links;
CREATE TRIGGER trg_community_links_updated
  BEFORE UPDATE ON community_links FOR EACH ROW EXECUTE FUNCTION set_updated_at();
`;

async function migrate() {
  const client = await pool.connect();
  try {
    console.log('Running community enhancements migration...');
    await client.query(SQL);
    console.log('✅ communities.classification/hidden, community_join_requests, community_documents, community_links ready.');
  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
