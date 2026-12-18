-- ═══════════════════════════════════════════════════════════════════════════
-- 012: Trava de finalização no servidor + exclusão de serviço pelo operador
--
-- Bug corrigido ("serviço fantasma", dez/2026):
--   O operador via o botão de excluir serviço, o app removia o serviço da tela
--   na hora, mas a policy servicos_delete só permitia admin/supervisor. DELETE
--   barrado por RLS não retorna erro (afeta 0 linhas), então o serviço
--   continuava no banco só com a foto de "antes". Como a validação de
--   finalização rodava só no cliente, sobre o estado da tela, a ocorrência era
--   finalizada e o relatório mostrava serviços sem a foto de "depois".
--
-- Esta migração:
--   1. Bloqueia no banco a transição para FINALIZADA se a ocorrência não tiver
--      serviços, ou se algum serviço não tiver ao menos uma foto "antes" e uma
--      "depois". Vale para qualquer cliente e qualquer perfil.
--   2. Permite ao operador da equipe excluir serviço e fotos SOMENTE enquanto a
--      ocorrência não estiver FINALIZADA (antes: serviço nunca, fotos sempre).
--
-- Ocorrências já finalizadas não são alteradas (o trigger só olha a transição
-- para FINALIZADA). Para listá-las, ver a query de diagnóstico no fim do arquivo.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Trava de finalização ──────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION validar_finalizacao_ocorrencia()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
DECLARE
  v_total       INT;
  v_incompletos INT;
BEGIN
  IF NEW.status <> 'FINALIZADA' OR OLD.status = 'FINALIZADA' THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_total
  FROM servicos sv
  WHERE sv.ocorrencia_id = NEW.id;

  IF v_total = 0 THEN
    RAISE EXCEPTION 'FINALIZACAO_BLOQUEADA: a ocorrência não possui serviços.'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT COUNT(*) INTO v_incompletos
  FROM servicos sv
  WHERE sv.ocorrencia_id = NEW.id
    AND (
      NOT EXISTS (SELECT 1 FROM fotos_servico f
                  WHERE f.servico_id = sv.id AND f.tipo_foto = 'antes')
      OR NOT EXISTS (SELECT 1 FROM fotos_servico f
                     WHERE f.servico_id = sv.id AND f.tipo_foto = 'depois')
    );

  IF v_incompletos > 0 THEN
    RAISE EXCEPTION 'FINALIZACAO_BLOQUEADA: % serviço(s) sem foto de antes e/ou depois.', v_incompletos
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validar_finalizacao ON ocorrencias;
CREATE TRIGGER trg_validar_finalizacao
  BEFORE UPDATE OF status ON ocorrencias
  FOR EACH ROW EXECUTE FUNCTION validar_finalizacao_ocorrencia();

-- ── 2. Exclusões: operador só com a ocorrência aberta ────────────────────────

DROP POLICY IF EXISTS "servicos_delete" ON servicos;
CREATE POLICY "servicos_delete"
  ON servicos FOR DELETE TO authenticated
  USING (
    get_my_profile_role() IN ('admin', 'supervisor')
    OR EXISTS (
      SELECT 1 FROM ocorrencias o
      WHERE o.id = servicos.ocorrencia_id
        AND o.equipe_id = get_my_profile_equipe_id()
        AND o.equipe_id IS NOT NULL
        AND o.status <> 'FINALIZADA'
    )
  );

DROP POLICY IF EXISTS "fotos_servico_delete" ON fotos_servico;
CREATE POLICY "fotos_servico_delete"
  ON fotos_servico FOR DELETE TO authenticated
  USING (
    get_my_profile_role() IN ('admin', 'supervisor')
    OR EXISTS (
      SELECT 1 FROM servicos sv
      JOIN ocorrencias o ON o.id = sv.ocorrencia_id
      WHERE sv.id = fotos_servico.servico_id
        AND o.equipe_id = get_my_profile_equipe_id()
        AND o.equipe_id IS NOT NULL
        AND o.status <> 'FINALIZADA'
    )
  );

DROP POLICY IF EXISTS "fotos_finais_delete" ON fotos_finais;
CREATE POLICY "fotos_finais_delete"
  ON fotos_finais FOR DELETE TO authenticated
  USING (
    get_my_profile_role() IN ('admin', 'supervisor')
    OR EXISTS (
      SELECT 1 FROM ocorrencias o
      WHERE o.id = fotos_finais.ocorrencia_id
        AND o.equipe_id = get_my_profile_equipe_id()
        AND o.equipe_id IS NOT NULL
        AND o.status <> 'FINALIZADA'
    )
  );

-- ── Diagnóstico (não executa; rode à parte) ──────────────────────────────────
-- Ocorrências FINALIZADAS com serviço sem foto de antes/depois:
--
-- SELECT o.id_ocorrencia, o.finalized_at, p.nome AS finalizado_por, p.role,
--        sv.id AS servico_id, ts.nome AS tipo_servico, sv.created_at,
--        EXISTS (SELECT 1 FROM fotos_servico f WHERE f.servico_id = sv.id AND f.tipo_foto = 'antes')  AS tem_antes,
--        EXISTS (SELECT 1 FROM fotos_servico f WHERE f.servico_id = sv.id AND f.tipo_foto = 'depois') AS tem_depois
-- FROM ocorrencias o
-- JOIN servicos sv ON sv.ocorrencia_id = o.id
-- LEFT JOIN tipos_servico ts ON ts.id = sv.tipo_servico_id
-- LEFT JOIN profiles p ON p.id = o.finalized_by
-- WHERE o.status = 'FINALIZADA'
--   AND (NOT EXISTS (SELECT 1 FROM fotos_servico f WHERE f.servico_id = sv.id AND f.tipo_foto = 'antes')
--     OR NOT EXISTS (SELECT 1 FROM fotos_servico f WHERE f.servico_id = sv.id AND f.tipo_foto = 'depois'))
-- ORDER BY o.finalized_at DESC, o.id_ocorrencia, sv.ordem;
