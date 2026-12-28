ALTER TABLE adoptions ADD COLUMN gallery JSONB NOT NULL DEFAULT '[]';
UPDATE adoptions SET gallery=jsonb_build_array(jsonb_build_object('url',photo,'video',false));
