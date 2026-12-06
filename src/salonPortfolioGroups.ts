import type { SupabaseClient } from '@supabase/supabase-js'
import type { PortfolioPair } from './lib/salonPortfolio'

export type ComparisonPhase = 'before' | 'after'
export const comparisonSlot = { before: 'before_id', after: 'after_id' } as const
export const newComparisonGroup = 'new'

export function comparisonTargets(pairs: PortfolioPair[], phase: ComparisonPhase) {
  return pairs.filter(pair => !pair[comparisonSlot[phase]])
}

export async function listComparisonNames(client: SupabaseClient) {
  const names = new Map<string, string>()
  for (let from = 0;; from += 250) {
    const { data, error } = await client.from('salon_portfolio_pair_names').select('pair_id,label').order('pair_id').range(from, from + 249)
    if (error) throw error
    for (const row of data) names.set(row.pair_id, row.label)
    if (data.length < 250) break
  }
  return names
}

export async function saveComparisonMember(client: SupabaseClient, media: string, phase: ComparisonPhase, groupId: string, label: string) {
  const { error } = await client.rpc('save_salon_portfolio_group', {
    p_media: media, p_phase: phase, p_group: groupId === newComparisonGroup ? null : groupId,
    p_label: groupId === newComparisonGroup ? label.trim() : null,
  })
  if (error) throw error
}
