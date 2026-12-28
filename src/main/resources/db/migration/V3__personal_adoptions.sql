ALTER TABLE adoptions DROP CONSTRAINT adoptions_owner_id_fkey;
ALTER TABLE adoptions ADD FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE adoptions ADD COLUMN publisher TEXT NOT NULL DEFAULT 'individual'
    CHECK (publisher IN ('individual','foster','shelter'));
ALTER TABLE adoptions ADD COLUMN moderated BOOLEAN NOT NULL DEFAULT false;
UPDATE adoptions SET publisher='shelter' WHERE owner_id IS NOT NULL;

-- Only verified organizations can appear in the directory or act as a shelter.
CREATE VIEW active_adoptions AS
SELECT a.*, s.title FROM adoptions a
LEFT JOIN shelters s ON a.publisher='shelter' AND s.user_id=a.owner_id AND s.verified
WHERE NOT a.moderated AND (a.publisher<>'shelter' OR s.user_id IS NOT NULL);
