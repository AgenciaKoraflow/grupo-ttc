import { supabase } from '@/lib/supabase';
import type { AT } from '@/types';

export async function fetchAts(): Promise<AT[]> {
  const { data, error } = await supabase.from('ats').select('*').order('municipio');
  if (error) {
    console.error('[ats.service] fetch:', error);
    return [];
  }
  return (data ?? []) as AT[];
}

export type ATInsert = Pick<AT, 'id' | 'municipio' | 'sigla_at' | 'nome_at' | 'ativo'>;

export async function insertAT(payload: ATInsert): Promise<void> {
  const { error } = await supabase.from('ats').insert(payload);
  if (error) console.error('[ats.service] insert:', error);
}

export type ATUpdate = {
  updated_at: string;
  municipio?: string;
  sigla_at?: string;
  nome_at?: string;
  ativo?: boolean;
};

export async function updateAT(id: string, data: ATUpdate): Promise<void> {
  const { error } = await supabase.from('ats').update(data).eq('id', id);
  if (error) console.error('[ats.service] update:', error);
}

export async function deleteAT(id: string): Promise<void> {
  const { error } = await supabase.from('ats').delete().eq('id', id);
  if (error) console.error('[ats.service] delete:', error);
}
