-- Votações com descrição, âmbito (GERAL ou por FACULDADE) e referência própria.
-- Idempotente. Reversão: remover as colunas descricao, ambito, faculdade_id, referencia e a constraint chk_ciclo_ambito.
ALTER TABLE ciclos_avaliacao ADD COLUMN IF NOT EXISTS descricao TEXT;
ALTER TABLE ciclos_avaliacao ADD COLUMN IF NOT EXISTS ambito VARCHAR(10) NOT NULL DEFAULT 'GERAL';
ALTER TABLE ciclos_avaliacao ADD COLUMN IF NOT EXISTS faculdade_id INTEGER REFERENCES faculdades(id) ON DELETE RESTRICT;
ALTER TABLE ciclos_avaliacao ADD COLUMN IF NOT EXISTS referencia VARCHAR(16);
UPDATE ciclos_avaliacao SET referencia = 'VOT-' || LPAD(id::text, 4, '0') WHERE referencia IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ciclos_referencia ON ciclos_avaliacao (referencia) WHERE referencia IS NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_ciclo_ambito') THEN
    ALTER TABLE ciclos_avaliacao ADD CONSTRAINT chk_ciclo_ambito
      CHECK ((ambito = 'GERAL' AND faculdade_id IS NULL) OR (ambito = 'FACULDADE' AND faculdade_id IS NOT NULL));
  END IF;
END $$;
