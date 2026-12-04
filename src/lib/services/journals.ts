import { supabase } from '../supabase'

export interface JournalRecord {
  id: number
  branch_id: number | null
  subject: string
  journal_name: string
  academic_year: string | null
  author: string | null
  purchase_from: string | null
  cost: number | null
  bill_date: string | null
  bill_no: string | null
  source?: 'purchased' | 'donated' | null
  donated_by?: string | null
  donor_email?: string | null
  donor_phone?: string | null
  donated_date?: string | null
  created_at: string
  url?: string
  view_count?: number
  unique_viewers?: number
  library_branches?: { name: string }
}

type JournalInput = Omit<JournalRecord, 'id' | 'created_at' | 'library_branches' | 'view_count' | 'unique_viewers'>

function applyBranch<T extends { or: (filters: string) => T }>(query: T, branchId?: number | null) {
  return branchId != null ? query.or(`branch_id.eq.${branchId},branch_id.is.null`) : query
}

export async function getEJournals(filters?: { branch_id?: number | null; search?: string }) {
  let query = supabase
    .from('e_journals')
    .select('*, library_branches(name)')
    .order('created_at', { ascending: false })
  query = applyBranch(query, filters?.branch_id)
  if (filters?.search) query = query.or(`subject.ilike.%${filters.search}%,journal_name.ilike.%${filters.search}%`)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as JournalRecord[]
}

export async function getJournals(filters?: { branch_id?: number | null; search?: string }) {
  let query = supabase
    .from('journals')
    .select('*, library_branches(name)')
    .order('created_at', { ascending: false })
  query = applyBranch(query, filters?.branch_id)
  if (filters?.search) query = query.or(`subject.ilike.%${filters.search}%,journal_name.ilike.%${filters.search}%`)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as JournalRecord[]
}

export async function addEJournal(record: JournalInput & { url: string }) {
  const { data, error } = await supabase.from('e_journals').insert(record).select().single()
  if (error) throw error
  return data as JournalRecord
}

export async function addJournal(record: JournalInput) {
  const { data, error } = await supabase.from('journals').insert(record).select().single()
  if (error) throw error
  return data as JournalRecord
}

export async function bulkAddEJournals(records: (JournalInput & { url: string })[]) {
  const { data, error } = await supabase.from('e_journals').insert(records).select()
  if (error) throw error
  return (data ?? []) as JournalRecord[]
}

export async function bulkAddJournals(records: JournalInput[]) {
  const { data, error } = await supabase.from('journals').insert(records).select()
  if (error) throw error
  return (data ?? []) as JournalRecord[]
}

export async function updateEJournal(id: number, record: Partial<JournalInput> & { url?: string }) {
  const { data, error } = await supabase.from('e_journals').update(record).eq('id', id).select().single()
  if (error) throw error
  return data as JournalRecord
}

export async function updateJournal(id: number, record: Partial<JournalInput>) {
  const { data, error } = await supabase.from('journals').update(record).eq('id', id).select().single()
  if (error) throw error
  return data as JournalRecord
}

export async function deleteEJournal(id: number) {
  const { error } = await supabase.from('e_journals').delete().eq('id', id)
  if (error) throw error
}

export async function deleteJournal(id: number) {
  const { error } = await supabase.from('journals').delete().eq('id', id)
  if (error) throw error
}

export async function recordEJournalView(journalId: number, userId: string, userType: string) {
  const { error } = await supabase.from('e_journal_views').insert({
    journal_id: journalId,
    user_id: userId,
    user_type: userType,
  })
  if (error) throw error
}

export async function getEJournalViewReport(branchId?: number | null) {
  let query = supabase
    .from('e_journals')
    .select('id, subject, journal_name, academic_year, branch_id, library_branches(name), e_journal_views(user_id)')
    .order('journal_name')
  if (branchId != null) query = query.or(`branch_id.eq.${branchId},branch_id.is.null`)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []).map((journal: any) => {
    const viewers = (journal.e_journal_views ?? []).map((view: any) => view.user_id).filter(Boolean)
    return {
      ...journal,
      total_views: viewers.length,
      unique_viewers: new Set(viewers).size,
    }
  })
}
