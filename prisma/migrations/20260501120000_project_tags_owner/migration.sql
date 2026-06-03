-- Add tags array and ownerId to projects
ALTER TABLE projects ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS owner_id TEXT REFERENCES users(id) ON DELETE SET NULL;

-- Default owner to creator for existing rows
UPDATE projects SET owner_id = "creatorId" WHERE owner_id IS NULL;
