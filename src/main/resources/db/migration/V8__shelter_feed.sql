ALTER TABLE posts ADD COLUMN adoption_id UUID REFERENCES adoptions(id) ON DELETE SET NULL;
CREATE INDEX idx_posts_adoption ON posts(adoption_id) WHERE adoption_id IS NOT NULL;

-- One community identity per association, even for accounts registered before onboarding.
INSERT INTO pets(id,user_id,handle,name,animal_type,breed,age)
SELECT gen_random_uuid(),s.user_id,'protectora_'||replace(s.user_id::text,'-',''),left(s.title,80),
       'Protectora','Asociación','—'
FROM shelters s WHERE NOT EXISTS (SELECT 1 FROM pets p WHERE p.user_id=s.user_id AND p.is_primary);
