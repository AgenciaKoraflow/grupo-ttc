import { supabase } from "@/lib/supabase";
import { getSignedUrls } from "@/lib/storage";
import type { FotoServico, FotoOcorrenciaFinal } from "@/types";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/gif",
]);

const ALLOWED_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "heic",
  "heif",
  "gif",
]);

function validateImageFile(file: File): void {
  if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    throw new Error(
      `Tipo de arquivo não permitido: ${file.type}. Apenas imagens são aceitas.`,
    );
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Arquivo muito grande. O limite é 10 MB por foto.");
  }
}

function sanitizeFileName(name: string): string {
  return name
    .replace(/[/\\?%*:|"<>]/g, "_")
    .replace(/\.{2,}/g, "_")
    .slice(0, 200);
}

function safeExt(fileName: string): string {
  const raw = fileName.split(".").pop()?.toLowerCase() ?? "jpg";
  return ALLOWED_EXTENSIONS.has(raw) ? raw : "jpg";
}

/** Colunas explícitas — `url` é OMITIDO de propósito: é legado base64 no banco,
 *  sempre substituído por signed URL fresco abaixo. Ver migration 010. */
const COLS_FOTO_SERVICO =
  "id, servico_id, tipo_foto, storage_path, file_name, mime_type, ordem, created_at";
const COLS_FOTO_FINAL =
  "id, ocorrencia_id, categoria, storage_path, file_name, mime_type, ordem, created_at";

export async function fetchFotosServico(): Promise<FotoServico[]> {
  const { data, error } = await supabase
    .from("fotos_servico")
    .select(COLS_FOTO_SERVICO);
  if (error) {
    console.error("[fotos.service] fetch fotos_servico:", error);
    return [];
  }

  const paths = (data ?? [])
    .map((f) => f.storage_path as string)
    .filter(Boolean);
  const urlMap = await getSignedUrls("fotos-servico", paths);

  return (data ?? []).map((f) => ({
    ...f,
    url: urlMap.get(f.storage_path) ?? undefined,
  })) as FotoServico[];
}

export async function fetchFotosServicoByServicos(
  servicoIds: string[],
): Promise<FotoServico[]> {
  if (servicoIds.length === 0) return [];

  const { data, error } = await supabase
    .from("fotos_servico")
    .select(COLS_FOTO_SERVICO)
    .in("servico_id", servicoIds);

  if (error) {
    console.error("[fotos.service] fetchByServicos:", error);
    throw error; // lista vazia apagaria a tela na recarga forçada
  }

  const paths = (data ?? [])
    .map((f) => f.storage_path as string)
    .filter(Boolean);
  const urlMap = await getSignedUrls("fotos-servico", paths);

  return (data ?? []).map((f) => ({
    ...f,
    url: urlMap.get(f.storage_path) ?? undefined,
  })) as FotoServico[];
}

export async function fetchFotosFinais(): Promise<FotoOcorrenciaFinal[]> {
  const { data, error } = await supabase
    .from("fotos_finais")
    .select(COLS_FOTO_FINAL);
  if (error) {
    console.error("[fotos.service] fetch fotos_finais:", error);
    return [];
  }

  const paths = (data ?? [])
    .map((f) => f.storage_path as string)
    .filter(Boolean);
  const urlMap = await getSignedUrls("fotos-finais", paths);

  return (data ?? []).map((f) => ({
    ...f,
    url: urlMap.get(f.storage_path) ?? undefined,
  })) as FotoOcorrenciaFinal[];
}

export async function fetchFotosFinaisByOcorrencia(
  ocorrenciaId: string,
): Promise<FotoOcorrenciaFinal[]> {
  const { data, error } = await supabase
    .from("fotos_finais")
    .select(COLS_FOTO_FINAL)
    .eq("ocorrencia_id", ocorrenciaId);

  if (error) {
    console.error("[fotos.service] fetchFinaisByOcorrencia:", error);
    throw error; // lista vazia apagaria a tela na recarga forçada
  }

  const paths = (data ?? [])
    .map((f) => f.storage_path as string)
    .filter(Boolean);
  const urlMap = await getSignedUrls("fotos-finais", paths);

  return (data ?? []).map((f) => ({
    ...f,
    url: urlMap.get(f.storage_path) ?? undefined,
  })) as FotoOcorrenciaFinal[];
}

export type FotoServicoInsert = {
  id: string;
  servico_id: string;
  tipo_foto: "antes" | "depois";
  storage_path: string;
  file_name: string;
  mime_type: string;
  ordem: number;
};

export type FotoFinalInsert = {
  id: string;
  ocorrencia_id: string;
  categoria: "retirada_fios" | "ctop";
  storage_path: string;
  file_name: string;
  mime_type: string;
  ordem: number;
};

export async function createFotoServico(
  file: File,
  meta: { servico_id: string; tipo_foto: "antes" | "depois"; ordem: number },
): Promise<{
  id: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
}> {
  validateImageFile(file);

  const newId = crypto.randomUUID();
  const ext = safeExt(file.name);
  const storagePath = `${meta.servico_id}/${meta.tipo_foto}/${newId}.${ext}`;
  const mimeType = file.type;
  const safeFileName = sanitizeFileName(file.name);

  const { error: uploadError } = await supabase.storage
    .from("fotos-servico")
    .upload(storagePath, file, { contentType: mimeType });
  if (uploadError) throw uploadError;

  const { error } = await supabase.from("fotos_servico").insert({
    id: newId,
    servico_id: meta.servico_id,
    tipo_foto: meta.tipo_foto,
    storage_path: storagePath,
    file_name: safeFileName,
    mime_type: mimeType,
    ordem: meta.ordem,
  } satisfies FotoServicoInsert);
  if (error) {
    // rollback: remove o objeto órfão do bucket antes de propagar o erro
    const { error: rollbackError } = await supabase.storage
      .from("fotos-servico")
      .remove([storagePath]);
    if (rollbackError) {
      console.error(
        "[fotos.service] ÓRFÃO em fotos-servico — rollback falhou:",
        storagePath,
        rollbackError,
      );
    }
    throw error;
  }

  return { id: newId, storagePath, fileName: safeFileName, mimeType };
}

export async function removeFotoServico(
  id: string,
  storagePath: string,
): Promise<void> {
  // Ordem importa: apaga a linha primeiro. Se falhar, o objeto no bucket vira
  // um órfão inofensivo (detectável por scripts/reconcile-fotos.mjs) em vez
  // de deixar uma linha apontando para um objeto inexistente (imagem quebrada).
  // DELETE barrado por RLS não retorna erro (0 linhas) — checa e lança.
  const { data, error } = await supabase
    .from("fotos_servico")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("Sem permissão para excluir esta foto.");
  }

  const { error: storageError } = await supabase.storage
    .from("fotos-servico")
    .remove([storagePath]);
  if (storageError)
    console.error("[fotos.service] removeFotoServico storage:", storageError);
}

export async function createFotoFinal(
  file: File,
  meta: {
    ocorrencia_id: string;
    categoria: "retirada_fios" | "ctop";
    ordem: number;
  },
): Promise<{
  id: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
}> {
  validateImageFile(file);

  const newId = crypto.randomUUID();
  const ext = safeExt(file.name);
  const storagePath = `${meta.ocorrencia_id}/${meta.categoria}/${newId}.${ext}`;
  const mimeType = file.type;
  const safeFileName = sanitizeFileName(file.name);

  const { error: uploadError } = await supabase.storage
    .from("fotos-finais")
    .upload(storagePath, file, { contentType: mimeType });
  if (uploadError) throw uploadError;

  const { error } = await supabase.from("fotos_finais").insert({
    id: newId,
    ocorrencia_id: meta.ocorrencia_id,
    categoria: meta.categoria,
    storage_path: storagePath,
    file_name: safeFileName,
    mime_type: mimeType,
    ordem: meta.ordem,
  } satisfies FotoFinalInsert);
  if (error) {
    // rollback: remove o objeto órfão do bucket antes de propagar o erro
    const { error: rollbackError } = await supabase.storage
      .from("fotos-finais")
      .remove([storagePath]);
    if (rollbackError) {
      console.error(
        "[fotos.service] ÓRFÃO em fotos-finais — rollback falhou:",
        storagePath,
        rollbackError,
      );
    }
    throw error;
  }

  return { id: newId, storagePath, fileName: safeFileName, mimeType };
}

export async function removeFotoFinal(
  id: string,
  storagePath: string,
): Promise<void> {
  // Ordem importa: apaga a linha primeiro. Se falhar, o objeto no bucket vira
  // um órfão inofensivo (detectável por scripts/reconcile-fotos.mjs) em vez
  // de deixar uma linha apontando para um objeto inexistente (imagem quebrada).
  // DELETE barrado por RLS não retorna erro (0 linhas) — checa e lança.
  const { data, error } = await supabase
    .from("fotos_finais")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("Sem permissão para excluir esta foto.");
  }

  const { error: storageError } = await supabase.storage
    .from("fotos-finais")
    .remove([storagePath]);
  if (storageError)
    console.error("[fotos.service] removeFotoFinal storage:", storageError);
}

/** Remove objetos do bucket sem lançar (best-effort). Usado depois que as
 *  linhas já foram apagadas no banco (ex.: cascade ao excluir um serviço);
 *  o que sobrar é detectado por scripts/reconcile-fotos.mjs. */
export async function removeStorageObjects(
  bucket: "fotos-servico" | "fotos-finais",
  paths: string[],
): Promise<void> {
  const valid = paths.filter(Boolean);
  if (valid.length === 0) return;
  const { error } = await supabase.storage.from(bucket).remove(valid);
  if (error) console.error("[fotos.service] removeStorageObjects:", bucket, error);
}
