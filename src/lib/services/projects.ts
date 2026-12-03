import { supabase } from '../supabase'

export type ProjectRole = 'faculty' | 'student'

export interface ProjectThesisRecord {
  id: number
  role: ProjectRole
  branch_id?: number | null
  program_id: number | null
  faculty_number: string | null
  designation: string | null
  person_name: string | null
  thesis_title: string | null
  year: number
  project_name: string | null
  guide_name: string | null
  no_of_candidates: number | null
  candidates: Array<{ roll_no: string; name: string }> | null
  created_at: string
  library_branches?: { name: string }
  programs?: { degree: string; branch_name: string; branch_code: string | null }
}

export async function getProjectsAndTheses() {
  const { data, error } = await supabase.from('projects_theses').select('*, library_branches(name), programs(degree, branch_name, branch_code)').order('year', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as ProjectThesisRecord[]
}

export async function addProjectOrThesis(record: Omit<ProjectThesisRecord, 'id' | 'created_at' | 'library_branches'>) {
  const { data, error } = await supabase.from('projects_theses').insert(record).select().single()
  if (error) throw error
  return data as ProjectThesisRecord
}

export async function updateProjectOrThesis(id: number, record: Partial<Omit<ProjectThesisRecord, 'id' | 'created_at' | 'library_branches'>>) {
  const { data, error } = await supabase.from('projects_theses').update(record).eq('id', id).select().single()
  if (error) throw error
  return data as ProjectThesisRecord
}

export async function deleteProjectOrThesis(id: number) {
  const { error } = await supabase.from('projects_theses').delete().eq('id', id)
  if (error) throw error
}
