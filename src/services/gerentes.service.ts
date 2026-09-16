import { supabase } from '@/lib/supabase';
import type { Gerente } from '@/types';

export async function fetchGerentes(): Promise<Gerente[]> {
  const { data, error } = await supabase.from('gerentes').select('*').order('nome');
  if (error) {
    console.error('[gerentes.service] fetch:', error);
    return [];
  }
  return (data ?? []) as Gerente[];
}

export type GerenteInsert = Pick<Gerente, 'id' | 'nome' | 'ativo'>;

export async function insertGerente(payload: GerenteInsert): Promise<void> {
  const { error } = await supabase.from('gerentes').insert(payload);
  if (error) console.error('[gerentes.service] insert:', error);
}

export type GerenteUpdate = {
  updated_at: string;
  nome?: string;
  ativo?: boolean;
};

export async function updateGerente(id: string, data: GerenteUpdate): Promise<void> {
  const { error } = await supabase.from('gerentes').update(data).eq('id', id);
  if (error) console.error('[gerentes.service] update:', error);
}

export async function deleteGerente(id: string): Promise<void> {
  const { error } = await supabase.from('gerentes').delete().eq('id', id);
  if (error) console.error('[gerentes.service] delete:', error);
}
