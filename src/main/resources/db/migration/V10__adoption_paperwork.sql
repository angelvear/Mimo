CREATE TABLE IF NOT EXISTS adopter_paperwork (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data JSONB NOT NULL CHECK (jsonb_typeof(data) = 'object')
);

-- Legacy Adoptado rows include unsuccessful applications. Never infer consent from closure.
ALTER TABLE adoption_requests ADD COLUMN IF NOT EXISTS matched_at_close BOOLEAN NOT NULL DEFAULT false;