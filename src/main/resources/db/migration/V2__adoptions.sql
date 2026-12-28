CREATE TABLE shelters (
    user_id UUID PRIMARY KEY REFERENCES users ON DELETE CASCADE,
    title VARCHAR(100) NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE adopter_profiles (
    user_id UUID PRIMARY KEY REFERENCES users ON DELETE CASCADE,
    answers JSONB NOT NULL
);
CREATE TABLE adoptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID REFERENCES shelters(user_id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL,
    species VARCHAR(40) NOT NULL,
    age VARCHAR(40) NOT NULL,
    city VARCHAR(80) NOT NULL,
    story VARCHAR(800) NOT NULL,
    details JSONB NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'Disponible',
    photo TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE adoption_choices (
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    adoption_id UUID REFERENCES adoptions(id) ON DELETE CASCADE,
    choice TEXT NOT NULL CHECK (choice IN ('saved','passed')),
    PRIMARY KEY (user_id, adoption_id)
);

CREATE TABLE adoption_requests (
    adoption_id UUID REFERENCES adoptions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    id UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
    status TEXT NOT NULL DEFAULT 'Pendiente',
    profile JSONB NOT NULL,
    message VARCHAR(600) NOT NULL,
    PRIMARY KEY (adoption_id, user_id)
);

-- A null owner identifies a fictional example, never a contactable listing.
INSERT INTO adoptions (name,species,age,city,story,photo,created_at) VALUES
('Bruno','Perro','3 años','Madrid','Busca una familia que disfrute de los paseos largos. Le encanta traer piñas y se lleva bien con otros perros.','/seed/bruno.jpg',now()-interval '1 minute'),
('Mishi','Gato','2 años','Valencia','Le gustan las casas tranquilas y las siestas al sol. Necesita unos días para coger confianza.','/seed/mishi.jpg',now()-interval '2 minutes'),
('Copito','Conejo','8 meses','Madrid','Curioso y sociable. Necesita espacio para correr y un rincón tranquilo donde esconderse.','/seed/copito.jpg',now()-interval '3 minutes'),
('Kiwi','Ave','4 años','Sevilla','Disfruta de la compañía y silba cuando oye voces. Busca un hogar con experiencia en aves.','/seed/kiwi.jpg',now()-interval '4 minutes');
CREATE TABLE adoption_messages (
    id BIGSERIAL PRIMARY KEY,
    request_id UUID REFERENCES adoption_requests(id) ON DELETE CASCADE,
    sender UUID REFERENCES users ON DELETE CASCADE,
    body VARCHAR(1000) NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE adoption_reports (
    adoption_id UUID REFERENCES adoptions ON DELETE CASCADE,
    reporter UUID REFERENCES users ON DELETE CASCADE,
    reason VARCHAR(500) NOT NULL,
    PRIMARY KEY(adoption_id,reporter)
);
UPDATE adoptions SET details = CASE name
 WHEN 'Bruno' THEN '{"breed":"Golden retriever","sex":"Macho","size":"Grande","energy":"Alta","dogs":"Sí","cats":"No","kids":"Sí","health":"Vacunado y esterilizado","walk":90,"alone":5}'
 WHEN 'Mishi' THEN '{"breed":"Común europeo","sex":"Hembra","size":"Pequeño","energy":"Baja","dogs":"No","cats":"Sí","kids":"Sí","health":"Vacunada","walk":0,"alone":8}'
 WHEN 'Kiwi' THEN '{"sex":"Macho","size":"Pequeño","energy":"Media","experience":true,"alone":6}'
 ELSE '{"breed":"Belier","size":"Pequeño","energy":"Media","kids":"Sí","alone":6,"special":true}'
 END::jsonb;
