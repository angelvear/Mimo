ALTER TABLE direct_messages
    ADD COLUMN media_id UUID UNIQUE,
    ADD COLUMN media_type VARCHAR(32),
    DROP CONSTRAINT direct_messages_body_check,
    ADD CONSTRAINT dm_content CHECK (
        (media_id IS NULL AND media_type IS NULL AND length(trim(body)) > 0) OR
        (media_id IS NOT NULL AND media_type IS NOT NULL AND
         media_type IN ('image/jpeg','image/png','image/webp','video/mp4','video/webm'))
    );
