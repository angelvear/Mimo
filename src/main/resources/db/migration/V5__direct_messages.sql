CREATE TABLE direct_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sender UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body VARCHAR(2000) NOT NULL CHECK (length(trim(body)) > 0),
    sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    seen BOOLEAN NOT NULL DEFAULT false,
    CHECK (sender <> recipient)
);
CREATE INDEX dm_sent ON direct_messages(sender,recipient,id DESC);
CREATE INDEX dm_received ON direct_messages(recipient,sender,id DESC);
CREATE INDEX dm_unread ON direct_messages(recipient) WHERE NOT seen;

CREATE TABLE chat_blocks (
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (owner_id,blocked_id),
    CHECK (owner_id <> blocked_id)
);
