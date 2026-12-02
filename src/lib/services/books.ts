import { supabase, BookCopy, TransferLog } from '../supabase'

export type BookSearchField =
  | 'accession_number'
  | 'call_no'
  | 'title'
  | 'author'
  | 'publisher'
  | 'isbn'

/** Bulk insert books from an Excel upload */
export async function bulkInsertBooks(rows: Array<Omit<BookCopy, 'created_at'>>) {
  const { error } = await supabase
    .from('book_copies')
    .upsert(rows, { onConflict: 'accession_number,branch_id' })
  if (error) throw error
  return rows.length
}

export async function getBooks(filters?: {
  status?: string
  category?: string
  branch_id?: number | null
  search?: string
  searchField?: BookSearchField
  dateFrom?: string
  dateTo?: string
}) {
  let query = supabase
    .from('book_copies')
    .select('*, library_branches(name)')
    .order('created_at', { ascending: false })

  if (filters?.status) query = query.eq('status', filters.status)
  if (filters?.category) query = query.eq('category', filters.category)
  if (filters?.branch_id != null) query = query.eq('branch_id', filters.branch_id)
  if (filters?.dateFrom) query = query.gte('created_at', filters.dateFrom)
  if (filters?.dateTo) query = query.lte('created_at', filters.dateTo + 'T23:59:59.999Z')
  if (filters?.search && filters.searchField) {
    if (filters.searchField === 'accession_number') {
      query = query.eq('accession_number', filters.search)
    } else {
      query = query.ilike(filters.searchField, `%${filters.search}%`)
    }
  } else if (filters?.search) {
    if (/^\d+$/.test(filters.search)) {
      query = query.or(
        `title.ilike.%${filters.search}%,author.ilike.%${filters.search}%,accession_number.eq.${filters.search},isbn.ilike.%${filters.search}%`
      )
    } else {
      query = query.or(
        `title.ilike.%${filters.search}%,author.ilike.%${filters.search}%,accession_number.ilike.%${filters.search}%,isbn.ilike.%${filters.search}%`
      )
    }
  }

  const { data, error } = await query
  if (error) throw error
  return data
}

export async function getBookByAccession(accessionNumber: string, branchId?: number | null) {
  let query = supabase
    .from('book_copies')
    .select('*, library_branches(name)')
    .eq('accession_number', accessionNumber)
    
  if (branchId != null) query = query.eq('branch_id', branchId)

  const { data, error } = await query.single()
  if (error) throw error
  return data
}

export async function addBook(book: Omit<BookCopy, 'created_at'>) {
  const { data, error } = await supabase
    .from('book_copies')
    .insert(book)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateBookStatus(accessionNumber: string, status: BookCopy['status'], branchId?: number | null) {
  let query = supabase
    .from('book_copies')
    .update({ status })
    .eq('accession_number', accessionNumber)

  if (branchId != null) query = query.eq('branch_id', branchId)

  const { data, error } = await query.select().single()
  if (error) throw error
  return data
}

export async function updateBook(accessionNumber: string, updates: Partial<BookCopy>, branchId?: number | null) {
  let query = supabase
    .from('book_copies')
    .update(updates)
    .eq('accession_number', accessionNumber)

  if (branchId != null) query = query.eq('branch_id', branchId)

  const { data, error } = await query.select().single()
  if (error) throw error
  return data
}

/** Returns accurate counts using server-side COUNT — bypasses Supabase 1000-row cap */
/** Returns a reconciled inventory snapshot using exact server-side counts. */
export async function getInventoryStats(branchId?: number | null) {
  const makeQuery = (status?: string) => {
    let q = supabase
      .from('book_copies')
      .select('*', { count: 'exact', head: true })
    if (branchId != null) q = q.eq('branch_id', branchId)
    if (status) q = q.eq('status', status)
    return q
  }

  let activeIssues = supabase
    .from('book_issues')
    .select('id', { count: 'exact', head: true })
    .eq('is_returned', false)
  if (branchId != null) activeIssues = activeIssues.eq('branch_id', branchId)

  const [total, lost, withdrawn, transferred, issued] = await Promise.all([
    makeQuery(),
    makeQuery('Lost'),
    makeQuery('Withdrawn'),
    makeQuery('Transferred'),
    activeIssues,
  ])

  for (const result of [total, lost, withdrawn, transferred, issued]) {
    if (result.error) throw result.error
  }

  const issuedCount = issued.count ?? 0
  const lostCount = lost.count ?? 0
  const withdrawnCount = withdrawn.count ?? 0
  const transferredCount = transferred.count ?? 0

  return {
    total:       total.count       ?? 0,
    available:   Math.max(0, (total.count ?? 0) - issuedCount - lostCount - withdrawnCount - transferredCount),
    issued:      issuedCount,
    lost:        lostCount,
    withdrawn:   withdrawnCount,
    transferred: transferredCount,
  }
}

/** Server-side paginated books — returns { data, totalCount } */
export async function getBooksPaginated(params: {
  page: number
  pageSize?: number
  status?: string
  branch_id?: number | null
  search?: string
  searchField?: BookSearchField
}) {
  const { page, pageSize = 100, status, branch_id, search, searchField } = params
  const from = page * pageSize
  const to   = from + pageSize - 1

  let query = supabase
    .from('book_copies')
    .select('*, library_branches(name)', { count: 'exact' })
    .order('accession_number', { ascending: true })
    .range(from, to)

  if (status) query = query.eq('status', status)
  if (branch_id != null) query = query.eq('branch_id', branch_id)
  if (search && searchField) {
    if (searchField === 'accession_number') {
      query = query.eq('accession_number', search)
    } else {
      query = query.ilike(searchField, `%${search}%`)
    }
  } else if (search) {
    if (/^\d+$/.test(search)) {
      query = query.or(
        `title.ilike.%${search}%,author.ilike.%${search}%,accession_number.eq.${search},isbn.ilike.%${search}%`
      )
    } else {
      query = query.or(
        `title.ilike.%${search}%,author.ilike.%${search}%,accession_number.ilike.%${search}%,isbn.ilike.%${search}%`
      )
    }
  }

  const { data, error, count } = await query
  if (error) throw error
  return { data: data ?? [], totalCount: count ?? 0 }
}

export async function getCategories() {
  const { data, error } = await supabase
    .from('book_copies')
    .select('category')
    .not('category', 'is', null)
  if (error) throw error
  const unique = [...new Set(data?.map(d => d.category).filter(Boolean))]
  return unique as string[]
}

export async function searchBooks(query: string, branchId?: number | null) {
  let q = supabase
    .from('book_copies')
    .select('accession_number, title, author, isbn, status')

  if (/^\d+$/.test(query)) {
    q = q.or(`title.ilike.%${query}%,author.ilike.%${query}%,accession_number.eq.${query}`)
  } else {
    q = q.or(`title.ilike.%${query}%,author.ilike.%${query}%,accession_number.ilike.%${query}%`)
  }

  q = q.limit(10)

  if (branchId != null) q = q.eq('branch_id', branchId)

  const { data, error } = await q
  if (error) throw error
  return data
}

/**
 * Returns active circulation records for the requested copies.
 *
 * Returned loans are retained as independent history snapshots and do not
 * prevent a copy being deleted. A currently issued copy cannot be deleted.
 */
export async function checkBookDependencies(accessionNumbers: string[], branchId?: number | null) {
  if (accessionNumbers.length === 0) return []

  let query = supabase
    .from('book_issues')
    .select('accession_number, user_id, issue_date, due_date, return_date, is_returned')
    .in('accession_number', accessionNumbers)
    .eq('is_returned', false)

  if (branchId != null) query = query.eq('branch_id', branchId)

  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

/** Permanently delete copies that are not currently issued. */
export async function deleteBooks(accessionNumbers: string[], branchId?: number | null) {
  if (accessionNumbers.length === 0) return 0

  // Check again at the data-service boundary. The UI checks first to show a
  // helpful explanation, while this prevents a direct caller from bypassing it.
  const dependencies = await checkBookDependencies(accessionNumbers, branchId)
  if (dependencies.length > 0) {
    throw new Error('Books currently issued to a student or faculty member cannot be deleted.')
  }

  let query = supabase
    .from('book_copies')
    .delete()
    .in('accession_number', accessionNumbers)

  if (branchId != null) query = query.eq('branch_id', branchId)

  const { data, error } = await query.select('accession_number')
  if (error) throw error
  return data?.length ?? 0
}

export async function logTransfer(log: Omit<TransferLog, 'id' | 'transfer_date' | 'book_copies' | 'from_branch' | 'to_branch'>) {
  const { error } = await supabase
    .from('transfer_logs')
    .insert(log)
  if (error) throw error
}

export async function getTransferLogs(branchId?: number | null, dateFrom?: string, dateTo?: string) {
  let query = supabase
    .from('transfer_logs')
    .select(`
      *,
      from_branch:library_branches!transfer_logs_from_branch_id_fkey(name),
      to_branch:library_branches!transfer_logs_to_branch_id_fkey(name)
    `)
    .order('transfer_date', { ascending: false })

  if (branchId != null) {
    query = query.eq('to_branch_id', branchId)
  }
  if (dateFrom) query = query.gte('transfer_date', dateFrom)
  if (dateTo) query = query.lte('transfer_date', dateTo + 'T23:59:59.999Z')

  const { data, error } = await query
  if (error) throw error
  return data
}

export async function getBookHistory(accessionNumber: string) {
  const { data: issues, error: issuesErr } = await supabase
    .from('book_issues')
    .select('user_id, issue_date, return_date, due_date, is_returned, fine_amount, users(user_id, user_name, user_type)')
    .eq('accession_number', accessionNumber)
    .order('issue_date', { ascending: false })

  if (issuesErr) throw issuesErr

  return { issues: issues || [] }
}
