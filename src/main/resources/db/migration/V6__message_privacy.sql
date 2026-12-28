ALTER TABLE users ADD COLUMN message_privacy VARCHAR(12) NOT NULL DEFAULT 'everyone'
    CHECK (message_privacy IN ('everyone','followers','mutual','nobody'));

-- Applied both to the composer and to each insert, including existing threads.
CREATE FUNCTION can_message(src UUID, dst UUID) RETURNS BOOLEAN
LANGUAGE SQL STABLE AS $$
    SELECT src <> dst AND NOT EXISTS (
        SELECT 1 FROM chat_blocks
        WHERE (owner_id=src AND blocked_id=dst) OR (owner_id=dst AND blocked_id=src)
    ) AND EXISTS (
        SELECT 1 FROM users u WHERE u.id=dst AND (
            u.message_privacy='everyone' OR (
                u.message_privacy IN ('followers','mutual') AND EXISTS (
                    SELECT 1 FROM pets a
                    JOIN pet_follows f ON f.follower_pet_id=a.id
                    JOIN pets b ON b.id=f.followed_pet_id
                    WHERE a.user_id=src AND a.is_primary AND b.user_id=dst AND b.is_primary
                    AND (u.message_privacy='followers' OR EXISTS (
                        SELECT 1 FROM pet_follows r
                        WHERE r.follower_pet_id=b.id AND r.followed_pet_id=a.id
                    ))
                )
            )
        )
    )
$$;
