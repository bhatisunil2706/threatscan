-- Remove teams from projects (set teamId nullable first, then drop)
ALTER TABLE projects DROP COLUMN IF EXISTS "teamId";

-- Drop team_members and teams tables
DROP TABLE IF EXISTS team_members;
DROP TABLE IF EXISTS teams;

-- Drop TeamRole enum if it exists
DO $$ BEGIN
  DROP TYPE IF EXISTS "TeamRole";
EXCEPTION WHEN others THEN NULL;
END $$;
