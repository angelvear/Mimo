CREATE TABLE photo_folders (
    id UUID PRIMARY KEY,
    pet_id UUID NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL CHECK (length(trim(name)) > 0),
    UNIQUE (pet_id, id)
);
CREATE UNIQUE INDEX photo_folders_name ON photo_folders(pet_id, lower(name));

ALTER TABLE posts ADD COLUMN folder_id UUID;
ALTER TABLE posts ADD CONSTRAINT posts_own_folder FOREIGN KEY (pet_id, folder_id)
    REFERENCES photo_folders(pet_id, id) ON DELETE SET NULL (folder_id);
CREATE INDEX posts_by_folder ON posts(pet_id, folder_id) WHERE folder_id IS NOT NULL;
