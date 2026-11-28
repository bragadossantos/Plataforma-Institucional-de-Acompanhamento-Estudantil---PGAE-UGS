-- Ocorrências (auscultação) com origem e local; desafios, análise SWOT e sugestões de melhoria.
-- Idempotente. Reversão: DROP TABLE sugestoes_melhoria, swot_itens, desafios; remover as colunas origem, local, exemplo de auditorias_sala.
ALTER TABLE auditorias_sala ADD COLUMN IF NOT EXISTS origem VARCHAR(10) NOT NULL DEFAULT 'DELEGADO';
ALTER TABLE auditorias_sala ADD COLUMN IF NOT EXISTS local VARCHAR(150);
ALTER TABLE auditorias_sala ADD COLUMN IF NOT EXISTS exemplo BOOLEAN NOT NULL DEFAULT FALSE;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_auditoria_origem') THEN
    ALTER TABLE auditorias_sala ADD CONSTRAINT chk_auditoria_origem CHECK (origem IN ('DELEGADO', 'GAE', 'INQUERITO'));
  END IF;
  -- Novas categorias: tecnologia (Wi-Fi, equipamentos) e serviços administrativos.
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auditorias_sala_categoria_check') THEN
    ALTER TABLE auditorias_sala DROP CONSTRAINT auditorias_sala_categoria_check;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_auditoria_categoria') THEN
    ALTER TABLE auditorias_sala ADD CONSTRAINT chk_auditoria_categoria CHECK (
      categoria IN ('DIDATICA', 'AVALIACAO', 'ASSIDUIDADE', 'INFRAESTRUTURA', 'TECNOLOGIA', 'ADMINISTRATIVO', 'CONDUTA', 'OUTRO')
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS desafios (
    id SERIAL PRIMARY KEY,
    titulo VARCHAR(150) NOT NULL,
    descricao TEXT,
    tema VARCHAR(20) NOT NULL DEFAULT 'OUTRO',
    prioridade VARCHAR(5) NOT NULL DEFAULT 'MEDIA' CHECK (prioridade IN ('ALTA', 'MEDIA', 'BAIXA')),
    estado VARCHAR(10) NOT NULL DEFAULT 'ABERTO' CHECK (estado IN ('ABERTO', 'EM_CURSO', 'RESOLVIDO')),
    fonte VARCHAR(150),
    evidencia TEXT,
    exemplo BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS swot_itens (
    id SERIAL PRIMARY KEY,
    quadrante VARCHAR(12) NOT NULL CHECK (quadrante IN ('FORCA', 'FRAQUEZA', 'OPORTUNIDADE', 'AMEACA')),
    texto VARCHAR(300) NOT NULL,
    evidencia VARCHAR(300),
    exemplo BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sugestoes_melhoria (
    id SERIAL PRIMARY KEY,
    titulo VARCHAR(150) NOT NULL,
    descricao TEXT,
    desafio_id INTEGER REFERENCES desafios(id) ON DELETE SET NULL,
    prioridade VARCHAR(5) NOT NULL DEFAULT 'MEDIA' CHECK (prioridade IN ('ALTA', 'MEDIA', 'BAIXA')),
    estado VARCHAR(10) NOT NULL DEFAULT 'PROPOSTA' CHECK (estado IN ('PROPOSTA', 'EM_CURSO', 'CONCLUIDA')),
    exemplo BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
