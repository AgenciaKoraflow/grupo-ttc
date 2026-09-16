-- ═══════════════════════════════════════════════════════════════════════════
-- 011: Cadastros de ATs e Gerentes Icomon + vínculo em ocorrencias
--
-- Contexto: até aqui `at`, `nome_at` e `gerente_icomon` em `ocorrencias` são
-- texto livre, preenchidos apenas via importação de planilha. Esta migração
-- cria tabelas de domínio (`ats`, `gerentes`) para o cadastro manual de
-- ocorrências com seleção em cascata (município -> AT), e acrescenta FKs
-- opcionais `at_id`/`gerente_id` em `ocorrencias` para integridade referencial.
--
-- As colunas de texto (`at`, `nome_at`, `gerente_icomon`) são MANTIDAS e
-- continuam sendo a fonte de leitura no app (denormalizadas no insert) —
-- registros legados de planilha não têm FK e não devem ficar com esses
-- campos vazios. Ver src/routes/ocorrencias.index.tsx.
--
-- Numeração: 009 foi criada e revertida (ver header da 010); 010 é a última
-- migração existente, então este arquivo é o 011.
--
-- Convenções seguidas (herdadas da 004, não da 003/005):
--   - uuid_generate_v4() e TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
--   - DROP POLICY IF EXISTS antes de cada CREATE POLICY (CREATE POLICY IF NOT
--     EXISTS não existe em Postgres — foi o bug corrigido na 004)
--   - policies usam get_my_profile_role(), nunca subquery inline em profiles
--     (evita a recursão de RLS corrigida na 004)
--   - trigger set_updated_at() em toda tabela nova
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Tabelas ──────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS ats (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  municipio   VARCHAR(255) NOT NULL,
  sigla_at    VARCHAR(50)  NOT NULL,
  nome_at     VARCHAR(255) NOT NULL,
  ativo       BOOLEAN DEFAULT true,
  created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS gerentes (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nome        VARCHAR(255) NOT NULL,
  ativo       BOOLEAN DEFAULT true,
  created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE ats IS 'Assistências Técnicas — cadastro usado no formulário de nova ocorrência (seleção em cascata por município)';
COMMENT ON TABLE gerentes IS 'Gerentes Icomon — cadastro usado no formulário de nova ocorrência';

-- ── Vínculo em ocorrencias ───────────────────────────────────────────────────
-- ON DELETE RESTRICT: o banco recusa apagar um AT/gerente em uso. A UI checa
-- antes e mostra mensagem amigável (ver src/routes/ats.tsx e gerentes.tsx).

ALTER TABLE ocorrencias
  ADD COLUMN IF NOT EXISTS at_id      UUID REFERENCES ats(id)      ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS gerente_id UUID REFERENCES gerentes(id) ON DELETE RESTRICT;

COMMENT ON COLUMN ocorrencias.at_id IS 'FK opcional para ats — populada apenas em ocorrências criadas pelo formulário manual, não pela importação de planilha';
COMMENT ON COLUMN ocorrencias.gerente_id IS 'FK opcional para gerentes — populada apenas em ocorrências criadas pelo formulário manual, não pela importação de planilha';

-- ── Índices ──────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_ats_municipio        ON ats(municipio);
CREATE INDEX IF NOT EXISTS idx_ocorrencias_at_id     ON ocorrencias(at_id);
CREATE INDEX IF NOT EXISTS idx_ocorrencias_gerente_id ON ocorrencias(gerente_id);

-- ── Triggers updated_at ──────────────────────────────────────────────────────
-- set_updated_at() já existe (definida na 004).

DROP TRIGGER IF EXISTS set_ats_updated_at ON ats;
CREATE TRIGGER set_ats_updated_at
  BEFORE UPDATE ON ats
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS set_gerentes_updated_at ON gerentes;
CREATE TRIGGER set_gerentes_updated_at
  BEFORE UPDATE ON gerentes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── logs: novas categorias ───────────────────────────────────────────────────
-- logs.categoria tem CHECK (definido na 004); AT/GERENTE precisam ser
-- adicionadas para que a auditoria de CRUD dessas telas não seja rejeitada.

ALTER TABLE logs DROP CONSTRAINT IF EXISTS logs_categoria_check;
ALTER TABLE logs ADD CONSTRAINT logs_categoria_check
  CHECK (categoria IN (
    'OCORRENCIA', 'USUARIO', 'EQUIPE', 'TIPO_SERVICO', 'AUTENTICACAO', 'AT', 'GERENTE'
  ));

-- ── RLS ──────────────────────────────────────────────────────────────────────
-- Leitura: qualquer autenticado (necessário para os selects em cascata do
-- formulário de nova ocorrência). Escrita: apenas admin.

ALTER TABLE ats ENABLE ROW LEVEL SECURITY;
ALTER TABLE gerentes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ats_select" ON ats;
CREATE POLICY "ats_select"
  ON ats FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "ats_insert" ON ats;
CREATE POLICY "ats_insert"
  ON ats FOR INSERT TO authenticated
  WITH CHECK (get_my_profile_role() = 'admin');

DROP POLICY IF EXISTS "ats_update" ON ats;
CREATE POLICY "ats_update"
  ON ats FOR UPDATE TO authenticated
  USING  (get_my_profile_role() = 'admin')
  WITH CHECK (get_my_profile_role() = 'admin');

DROP POLICY IF EXISTS "ats_delete" ON ats;
CREATE POLICY "ats_delete"
  ON ats FOR DELETE TO authenticated
  USING (get_my_profile_role() = 'admin');

DROP POLICY IF EXISTS "gerentes_select" ON gerentes;
CREATE POLICY "gerentes_select"
  ON gerentes FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "gerentes_insert" ON gerentes;
CREATE POLICY "gerentes_insert"
  ON gerentes FOR INSERT TO authenticated
  WITH CHECK (get_my_profile_role() = 'admin');

DROP POLICY IF EXISTS "gerentes_update" ON gerentes;
CREATE POLICY "gerentes_update"
  ON gerentes FOR UPDATE TO authenticated
  USING  (get_my_profile_role() = 'admin')
  WITH CHECK (get_my_profile_role() = 'admin');

DROP POLICY IF EXISTS "gerentes_delete" ON gerentes;
CREATE POLICY "gerentes_delete"
  ON gerentes FOR DELETE TO authenticated
  USING (get_my_profile_role() = 'admin');
