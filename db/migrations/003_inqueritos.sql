-- Inquéritos: questionários criados no GAE (à mão ou a partir de PDF), respondidos por estudantes ou delegados.
-- Idempotente. Reversão: DROP TABLE inquerito_controlo, inquerito_itens, inquerito_respostas, inquerito_opcoes, inquerito_perguntas, inqueritos;
CREATE TABLE IF NOT EXISTS inqueritos (
    id SERIAL PRIMARY KEY,
    titulo VARCHAR(150) NOT NULL,
    descricao TEXT,
    introducao TEXT,
    publico VARCHAR(10) NOT NULL CHECK (publico IN ('ESTUDANTES', 'DELEGADOS')),
    ambito VARCHAR(10) NOT NULL DEFAULT 'GERAL' CHECK (ambito IN ('GERAL', 'FACULDADE')),
    faculdade_id INTEGER REFERENCES faculdades(id) ON DELETE RESTRICT,
    referencia VARCHAR(16) NOT NULL UNIQUE,
    estado VARCHAR(10) NOT NULL DEFAULT 'RASCUNHO' CHECK (estado IN ('RASCUNHO', 'ATIVO', 'ENCERRADO')),
    origem VARCHAR(10) NOT NULL DEFAULT 'MANUAL' CHECK (origem IN ('MANUAL', 'PDF')),
    criado_por INTEGER REFERENCES utilizadores(id) ON DELETE SET NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_inquerito_ambito CHECK (
        (ambito = 'GERAL' AND faculdade_id IS NULL) OR (ambito = 'FACULDADE' AND faculdade_id IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS inquerito_perguntas (
    id SERIAL PRIMARY KEY,
    inquerito_id INTEGER NOT NULL REFERENCES inqueritos(id) ON DELETE CASCADE,
    ordem SMALLINT NOT NULL,
    secao VARCHAR(120),
    tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('UNICA', 'MULTIPLA', 'TEXTO')),
    texto TEXT NOT NULL,
    max_opcoes SMALLINT CHECK (max_opcoes IS NULL OR max_opcoes >= 1),
    permite_outra BOOLEAN NOT NULL DEFAULT FALSE,
    obrigatoria BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (inquerito_id, ordem)
);

CREATE TABLE IF NOT EXISTS inquerito_opcoes (
    id SERIAL PRIMARY KEY,
    pergunta_id INTEGER NOT NULL REFERENCES inquerito_perguntas(id) ON DELETE CASCADE,
    ordem SMALLINT NOT NULL,
    texto VARCHAR(300) NOT NULL,
    UNIQUE (pergunta_id, ordem)
);

-- Resposta: sem identificador de quem respondeu (só data e, para agregação, faculdade/curso/turma).
CREATE TABLE IF NOT EXISTS inquerito_respostas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    inquerito_id INTEGER NOT NULL REFERENCES inqueritos(id) ON DELETE CASCADE,
    faculdade_id INTEGER REFERENCES faculdades(id) ON DELETE SET NULL,
    curso_id INTEGER REFERENCES cursos(id) ON DELETE SET NULL,
    turma_id INTEGER REFERENCES turmas(id) ON DELETE SET NULL,
    ano_curricular SMALLINT,
    estudantes_estimados INTEGER,
    origem VARCHAR(10) NOT NULL DEFAULT 'ONLINE' CHECK (origem IN ('ONLINE', 'IMPORTADO')),
    data_registo DATE NOT NULL DEFAULT CURRENT_DATE
);
CREATE INDEX IF NOT EXISTS idx_inq_respostas_inquerito ON inquerito_respostas (inquerito_id, data_registo);

CREATE TABLE IF NOT EXISTS inquerito_itens (
    id BIGSERIAL PRIMARY KEY,
    resposta_id UUID NOT NULL REFERENCES inquerito_respostas(id) ON DELETE CASCADE,
    pergunta_id INTEGER NOT NULL REFERENCES inquerito_perguntas(id) ON DELETE CASCADE,
    opcao_id INTEGER REFERENCES inquerito_opcoes(id) ON DELETE CASCADE,
    texto TEXT
);
CREATE INDEX IF NOT EXISTS idx_inq_itens_pergunta ON inquerito_itens (pergunta_id);
CREATE INDEX IF NOT EXISTS idx_inq_itens_resposta ON inquerito_itens (resposta_id);

-- Controlo de unicidade (sem ligação à resposta): HMAC(identificador | inquérito, VOTE_PEPPER).
CREATE TABLE IF NOT EXISTS inquerito_controlo (
    inquerito_id INTEGER NOT NULL REFERENCES inqueritos(id) ON DELETE CASCADE,
    nullifier_hash CHAR(64) NOT NULL,
    PRIMARY KEY (inquerito_id, nullifier_hash)
);
