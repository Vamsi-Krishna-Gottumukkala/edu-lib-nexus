import React, { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { StatsCard } from "@/components/StatsCard";
import { StatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  History, Clock, Users, Download, Star, TrendingUp, Plus, Settings,
  Building2, BookOpen, AlertTriangle, XCircle, DoorOpen, FileText, Search,
  CalendarDays, User, Mail, BookCopy, Eye, Loader2, Trash2, ExternalLink, Newspaper, Pencil
} from "lucide-react";
import { toast } from "sonner";
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { fmtDate, exportToCSV } from "@/lib/utils";

// Services
import { getAttendanceLogs, getStudentAttendanceLogs, getAttendanceStats } from "@/lib/services/attendance";
import { getBooks, getTransferLogs } from "@/lib/services/books";
import { getEbooks, isValidEbookUrl } from "@/lib/services/ebooks";
import { getIssuedBooks } from "@/lib/services/issues";
import { getPapers, deletePaper, incrementDownload, updatePaper } from "@/lib/services/papers";
import {
  addEJournal, addJournal, deleteEJournal, deleteJournal, getEJournals, getJournals,
  getEJournalViewReport, recordEJournalView, updateEJournal, updateJournal,
} from "@/lib/services/journals";
import { getBranches, addBranch, getBranchStats } from "@/lib/services/branches";
import { getUsers, getTotalUserCount } from "@/lib/services/users";
import { getSettings, updateSettings } from "@/lib/services/settings";
import { supabase } from "@/lib/supabase";
import * as XLSX from "xlsx";
import { bulkAddEJournals, bulkAddJournals } from "@/lib/services/journals";

const MultiCheckboxFilter = ({ label, options, selected, onChange }: { label: string; options: string[]; selected: string[]; onChange: (value: string[]) => void }) => {
  const root = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => { if (root.current && !root.current.contains(event.target as Node)) root.current.open = false; };
    document.addEventListener("click", closeOnOutsideClick);
    return () => document.removeEventListener("click", closeOnOutsideClick);
  }, []);
  return <details ref={root} className="group relative min-w-40">
    <summary className="flex h-10 cursor-pointer list-none items-center justify-between gap-3 rounded-lg border border-input bg-background px-3 text-sm shadow-sm transition hover:border-primary/60 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="font-medium">{label}{selected.length ? ` (${selected.length})` : ""}</span><span className="text-muted-foreground transition group-open:rotate-180" aria-hidden="true">▾</span></summary>
    <div className="absolute left-0 top-full z-30 mt-1 max-h-64 w-64 overflow-auto rounded-lg border border-border bg-popover p-2 shadow-lg">
      {selected.length > 0 && <button type="button" className="mb-1 w-full rounded px-2 py-1 text-left text-xs text-primary hover:bg-muted" onClick={() => onChange([])}>Clear selection</button>}
      {options.map(option => <label key={option} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"><input type="checkbox" checked={selected.includes(option)} onChange={event => onChange(event.target.checked ? [...selected, option] : selected.filter(value => value !== option))}/><span>{option}</span></label>)}
      {options.length === 0 && <p className="p-2 text-sm text-muted-foreground">No options available</p>}
    </div>
  </details>;
};

const PaperFilterBar = ({ papers, filters, setFilters }: { papers: any[]; filters: Record<string, string[]>; setFilters: (filters: Record<string, string[]>) => void }) => {
  const fields = [{ key: "subject_name", label: "Subject", get: (paper: any) => paper.subject_name }, { key: "department", label: "Department", get: (paper: any) => paper.department }, { key: "semester", label: "Semester", get: (paper: any) => paper.semester }, { key: "exam_type", label: "Exam", get: (paper: any) => paper.exam_type }, { key: "academic_year", label: "Year", get: (paper: any) => paper.academic_year }];
  return <div className="mb-6 flex flex-wrap gap-3">{fields.map(field => {
    const options = [...new Set(papers.map(field.get).filter(value => value != null && String(value).trim() !== "").map(String))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return <MultiCheckboxFilter key={field.key} label={field.label} options={options} selected={filters[field.key] || []} onChange={values => setFilters({ ...filters, [field.key]: values })}/>;
  })}</div>;
};

type JournalFormValues = {
  branch_id: number | null;
  subject: string;
  journal_name: string;
  url: string;
  academic_year: string;
  author: string;
  purchase_from: string;
  cost: string;
  bill_date: string;
  bill_no: string;
  source: "purchased" | "donated";
  donated_by: string;
  donor_email: string;
  donor_phone: string;
  donated_date: string;
};

const emptyJournalForm = (): JournalFormValues => ({
  branch_id: null, subject: "", journal_name: "", url: "", academic_year: "",
  author: "", purchase_from: "", cost: "", bill_date: "", bill_no: "", source: "purchased", donated_by: "", donor_email: "", donor_phone: "", donated_date: "",
});

const JournalForm = ({ eJournal, branchId, initialValues, onSubmit, isPending }: {
  eJournal: boolean;
  branchId: number | null;
  initialValues?: JournalFormValues;
  onSubmit: (values: JournalFormValues) => void;
  isPending: boolean;
}) => {
  const [form, setForm] = useState<JournalFormValues>(initialValues || { ...emptyJournalForm(), branch_id: branchId });
  const { data: branches = [] } = useQuery({ queryKey: ["branches"], queryFn: getBranches });
  const update = (key: keyof JournalFormValues, value: string | number | null) => setForm(f => ({ ...f, [key]: value }));
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.subject || !form.journal_name || (!form.branch_id && branchId == null)) {
      toast.error("Branch, subject and journal name are required"); return;
    }
    if (eJournal && !/^https?:\/\//i.test(form.url)) {
      toast.error("Enter a valid journal URL starting with http:// or https://"); return;
    }
    onSubmit({ ...form, branch_id: branchId ?? form.branch_id });
    if (!initialValues) setForm({ ...emptyJournalForm(), branch_id: branchId });
  };

  return <form onSubmit={submit} className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4 mb-6">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {branchId == null && <div><Label>Branch *</Label><Select value={form.branch_id?.toString() || ""} onValueChange={v => update("branch_id", Number(v))}>
        <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger><SelectContent>{branches.map((b: any) => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}</SelectContent>
      </Select></div>}
      <div><Label>Subject *</Label><Input value={form.subject} onChange={e => update("subject", e.target.value)} placeholder="e.g. Computer Science" /></div>
      <div><Label>Journal Name *</Label><Input value={form.journal_name} onChange={e => update("journal_name", e.target.value)} placeholder="e.g. IEEE Spectrum" /></div>
      {eJournal && <div><Label>Journal URL *</Label><Input value={form.url} onChange={e => update("url", e.target.value)} placeholder="https://..." /></div>}
      <div><Label>Academic Year</Label><Input value={form.academic_year} onChange={e => update("academic_year", e.target.value)} placeholder="2025-26" /></div>
      <div><Label>Author</Label><Input value={form.author} onChange={e => update("author", e.target.value)} /></div>
      <div><Label>Source *</Label><Select value={form.source} onValueChange={value => update("source", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="purchased">Purchased</SelectItem><SelectItem value="donated">Donated</SelectItem></SelectContent></Select></div>
      {form.source === "purchased" ? <><div><Label>Vendor Name</Label><Input value={form.purchase_from} onChange={e => update("purchase_from", e.target.value)} /></div><div><Label>Bill Number</Label><Input value={form.bill_no} onChange={e => update("bill_no", e.target.value)} /></div><div><Label>Bill Date</Label><Input type="date" value={form.bill_date} onChange={e => update("bill_date", e.target.value)} /></div></> : <><div><Label>Donated By</Label><Input value={form.donated_by} onChange={e => update("donated_by", e.target.value)} /></div><div><Label>Email</Label><Input type="email" value={form.donor_email} onChange={e => update("donor_email", e.target.value)} /></div><div><Label>Phone Number</Label><Input value={form.donor_phone} onChange={e => update("donor_phone", e.target.value)} /></div><div><Label>Donated Date</Label><Input type="date" value={form.donated_date} onChange={e => update("donated_date", e.target.value)} /></div></>}
      <div><Label>Cost</Label><Input type="number" min="0" step="0.01" value={form.cost} onChange={e => update("cost", e.target.value)} /></div>
    </div>
    <Button type="submit" disabled={isPending}><Plus className="w-4 h-4 mr-1" />{isPending ? "Saving..." : `${initialValues ? "Save" : "Add"} ${eJournal ? "E-Journal" : "Journal"}`}</Button>
  </form>;
};

const journalPayload = (values: JournalFormValues) => ({
  branch_id: values.branch_id,
  subject: values.subject,
  journal_name: values.journal_name,
  academic_year: values.academic_year || null,
  author: values.author || null,
  purchase_from: values.source === "purchased" ? values.purchase_from || null : null,
  cost: values.cost ? Number(values.cost) : null,
  bill_date: values.source === "purchased" ? values.bill_date || null : null,
  bill_no: values.source === "purchased" ? values.bill_no || null : null,
  source: values.source,
  donated_by: values.source === "donated" ? values.donated_by || null : null,
  donor_email: values.source === "donated" ? values.donor_email || null : null,
  donor_phone: values.source === "donated" ? values.donor_phone || null : null,
  donated_date: values.source === "donated" ? values.donated_date || null : null,
});

const JournalTable = ({ journals, eJournal, onDelete, onEdit }: { journals: any[]; eJournal: boolean; onDelete?: (id: number) => void; onEdit?: (journal: any) => void }) => <DataTable columns={[
  { header: "Branch", accessor: (row: any) => row.library_branches?.name || "All branches" },
  { header: "Subject", accessor: "subject" },
  { header: "Journal", accessor: "journal_name" },
  { header: "Author", accessor: (row: any) => row.author || "-" },
  { header: "Purchased From", accessor: (row: any) => row.purchase_from || "-" },
  { header: "Academic Year", accessor: (row: any) => row.academic_year || "—" },
  { header: "Cost", accessor: (row: any) => row.cost == null ? "—" : `₹${Number(row.cost).toLocaleString()}` },
  { header: "Bill Date", accessor: (row: any) => row.bill_date ? fmtDate(row.bill_date) : "—" },
  { header: "Bill", accessor: (row: any) => row.bill_no || "—" },
  ...(eJournal ? [{ header: "URL", accessor: (row: any) => <Button variant="outline" size="sm" onClick={() => window.open(row.url, "_blank", "noopener,noreferrer")}><ExternalLink className="w-3.5 h-3.5 mr-1" />Open</Button> }] : []),
  ...(onDelete || onEdit ? [{ header: "Actions", accessor: (row: any) => <div className="flex gap-1">{onEdit && <Button variant="ghost" size="sm" onClick={() => onEdit(row)}><Pencil className="w-3.5 h-3.5" /></Button>}{onDelete && <Button variant="ghost" size="sm" className="text-destructive" onClick={() => onDelete(row.id)}><Trash2 className="w-3.5 h-3.5" /></Button>}</div> }] : []),
]} data={journals} />;

const ManageJournalRecords = ({ eJournal }: { eJournal: boolean }) => {
  const queryClient = useQueryClient();
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);
  const queryKey = [eJournal ? "e-journals" : "journals", branchId];
  const [editingJournal, setEditingJournal] = useState<any | null>(null);
  const [bulkImporting, setBulkImporting] = useState(false);
  const { data: journals = [], isLoading } = useQuery({ queryKey, queryFn: () => eJournal ? getEJournals({ branch_id: branchId }) : getJournals({ branch_id: branchId }) });
  const addMutation = useMutation({
    mutationFn: (values: JournalFormValues) => eJournal ? addEJournal({ ...journalPayload(values), url: values.url }) : addJournal(journalPayload(values)),
    onSuccess: () => { toast.success(`${eJournal ? "E-Journal" : "Journal"} added`); queryClient.invalidateQueries({ queryKey }); },
    onError: (error: any) => toast.error(error.message || "Could not add journal"),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: number) => eJournal ? deleteEJournal(id) : deleteJournal(id),
    onSuccess: () => { toast.success("Journal deleted"); queryClient.invalidateQueries({ queryKey }); },
    onError: (error: any) => toast.error(error.message || "Could not delete journal"),
  });
  const editMutation = useMutation({
    mutationFn: (values: JournalFormValues) => eJournal ? updateEJournal(editingJournal.id, { ...journalPayload(values), url: values.url }) : updateJournal(editingJournal.id, journalPayload(values)),
    onSuccess: () => { toast.success(`${eJournal ? "E-Journal" : "Journal"} updated`); setEditingJournal(null); queryClient.invalidateQueries({ queryKey }); },
    onError: (error: any) => toast.error(error.message || "Could not update journal"),
  });
  const formValues = editingJournal ? { ...emptyJournalForm(), ...editingJournal, source: editingJournal.source || "purchased", cost: editingJournal.cost == null ? "" : String(editingJournal.cost), url: editingJournal.url || "", donated_date: editingJournal.donated_date || "" } : undefined;
  const handleBulkUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    setBulkImporting(true);
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(workbook.Sheets[workbook.SheetNames[0]]);
      const records = rows.map(row => {
        const values = Object.fromEntries(Object.entries(row).map(([key, value]) => [key.trim().toLowerCase(), value]));
        const get = (...keys: string[]) => keys.map(key => values[key.toLowerCase()]).find(value => value != null && String(value).trim() !== "");
        const date = (value: any) => value instanceof Date ? value.toISOString().slice(0, 10) : value ? String(value).slice(0, 10) : null;
        const source = String(get("source") || "purchased").toLowerCase() === "donated" ? "donated" as const : "purchased" as const;
        return { branch_id: branchId ?? (Number(get("branch id")) || null), subject: String(get("subject") || "").trim(), journal_name: String(get("journal name", "title") || "").trim(), url: String(get("url") || "").trim(), academic_year: String(get("academic year") || "").trim() || null, author: String(get("author") || "").trim() || null, source, purchase_from: source === "purchased" ? String(get("vendor name", "vendor") || "").trim() || null : null, bill_no: source === "purchased" ? String(get("bill number", "bill no") || "").trim() || null : null, bill_date: source === "purchased" ? date(get("bill date")) : null, donated_by: source === "donated" ? String(get("donated by") || "").trim() || null : null, donor_email: source === "donated" ? String(get("email") || "").trim() || null : null, donor_phone: source === "donated" ? String(get("phone number", "phone") || "").trim() || null : null, donated_date: source === "donated" ? date(get("donated date")) : null, cost: Number(get("cost")) || null };
      }).filter(record => record.subject && record.journal_name && (branchId != null || record.branch_id != null) && (!eJournal || /^https?:\/\//i.test(record.url)));
      if (!records.length) { toast.error(`No valid rows. Required: Subject, Journal Name${eJournal ? ", URL" : ""}${branchId == null ? ", Branch ID" : ""}.`); return; }
      if (eJournal) await bulkAddEJournals(records as any); else await bulkAddJournals(records);
      toast.success(`${records.length} records imported`); queryClient.invalidateQueries({ queryKey });
    } catch (error: any) { toast.error(error.message || "Excel import failed"); }
    finally { setBulkImporting(false); event.target.value = ""; }
  };
  const downloadTemplate = () => {
    const headers = ["Subject", "Journal Name", ...(eJournal ? ["URL"] : []), "Academic Year", "Author", "Source", "Vendor Name", "Bill Number", "Bill Date", "Donated By", "Email", "Phone Number", "Donated Date", "Cost", ...(branchId == null ? ["Branch ID"] : [])];
    const sample = ["Computer Science", "Example Journal", ...(eJournal ? ["https://example.com"] : []), "2025-2026", "Author name", "purchased", "Vendor", "INV-001", "2025-04-01", "", "", "", "", 500, ...(branchId == null ? [1] : [])];
    const worksheet = XLSX.utils.aoa_to_sheet([headers, sample]);
    const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, eJournal ? "E-Journals" : "Journals"); XLSX.writeFile(workbook, `${eJournal ? "ejournals" : "journals"}-template.xlsx`);
  };
  return <div className="animate-fade-in">
    <PageHeader title={eJournal ? "E-Journals" : "Journals"} description={eJournal ? "Manage online journals available to students and faculty" : "Maintain physical journal purchase records"} />
    <JournalForm key={editingJournal?.id || "new"} eJournal={eJournal} branchId={branchId} initialValues={formValues} onSubmit={values => editingJournal ? editMutation.mutate(values) : addMutation.mutate(values)} isPending={editingJournal ? editMutation.isPending : addMutation.isPending} />
    <div className="mb-6 rounded-xl border border-border bg-card p-4"><Label htmlFor={`journal-bulk-${eJournal ? "e" : "p"}`}>Bulk upload from Excel</Label><p className="my-2 text-sm text-muted-foreground">Headers: Subject, Journal Name{eJournal ? ", URL" : ""}, Academic Year, Author, Source, Vendor Name, Bill Number, Bill Date, Donated By, Email, Phone Number, Donated Date, Cost{branchId == null ? ", Branch ID" : ""}.</p><Button type="button" variant="outline" className="mb-2" onClick={downloadTemplate}>Download Excel template</Button><Input id={`journal-bulk-${eJournal ? "e" : "p"}`} type="file" accept=".xlsx,.xls" disabled={bulkImporting} onChange={handleBulkUpload}/>{bulkImporting && <p className="mt-2 text-sm text-muted-foreground">Importing…</p>}</div>
    {editingJournal && <Button variant="outline" className="mb-6" onClick={() => setEditingJournal(null)}>Cancel edit</Button>}
    {isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div> : journals.length === 0 ? <div className="bg-card rounded-xl p-12 border border-border/50 text-center"><Newspaper className="w-12 h-12 mx-auto text-muted-foreground mb-3" /><p className="text-muted-foreground">No {eJournal ? "e-" : ""}journals added yet.</p></div> : <JournalTable journals={journals} eJournal={eJournal} onEdit={setEditingJournal} onDelete={id => deleteMutation.mutate(id)} />}
  </div>;
};

export const ManageEJournals = () => <ManageJournalRecords eJournal />;
export const ManageJournals = () => <ManageJournalRecords eJournal={false} />;

export const BrowseJournals = () => {
  const { studentData, facultyData, userId, role } = useAuth();
  const branchId = studentData?.branch_id ?? facultyData?.branch_id ?? null;
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const { data: eJournals = [], isLoading: eLoading } = useQuery({ queryKey: ["e-journals", branchId], queryFn: () => getEJournals({ branch_id: branchId }) });
  const { data: journals = [], isLoading: jLoading } = useQuery({ queryKey: ["journals", branchId], queryFn: () => getJournals({ branch_id: branchId }) });
  const matchesSearch = (journal: any) => `${journal.subject || ""} ${journal.journal_name || ""}`.toLowerCase().includes(search.trim().toLowerCase());
  const filteredEJournals = eJournals.filter(matchesSearch);
  const filteredJournals = journals.filter(matchesSearch);
  const openEJournal = async (journal: any) => {
    window.open(journal.url, "_blank", "noopener,noreferrer");
    try { await recordEJournalView(journal.id, userId, role || "student"); queryClient.invalidateQueries({ queryKey: ["e-journal-report"] }); } catch (error) { console.error("Could not record journal view", error); }
  };
  const cards = (items: any[], eJournal: boolean) => <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{items.map((journal: any) => <div key={`${eJournal ? "e" : "j"}-${journal.id}`} className="bg-card rounded-xl p-5 border border-border/50 card-shadow"><div className="flex items-start gap-3"><div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0"><Newspaper className="h-5 w-5 text-primary" /></div><div className="min-w-0"><h3 className="font-semibold text-card-foreground text-sm">{journal.journal_name}</h3><p className="text-xs text-muted-foreground">Subject: {journal.subject || "Not specified"}</p><p className="text-xs text-muted-foreground mt-1">Author: {journal.author || "Not specified"}</p><p className="text-xs text-muted-foreground mt-1">Academic year: {journal.academic_year || "Not specified"}</p><p className="text-xs text-muted-foreground mt-1">Campus: {journal.library_branches?.name || "All campuses"}</p></div></div>{eJournal ? <Button variant="outline" className="w-full mt-4" size="sm" onClick={() => openEJournal(journal)}><ExternalLink className="h-3.5 w-3.5 mr-1" />Open</Button> : <div className="mt-4 text-xs text-muted-foreground">Available as a library record</div>}</div>)}</div>;
  return <div className="animate-fade-in"><PageHeader title="Journals" description="Browse electronic journals and library journal records" /><div className="mb-6 max-w-md"><Input aria-label="Search journals" placeholder="Search by journal name or subject" value={search} onChange={event => setSearch(event.target.value)} /></div><h2 className="text-lg font-semibold mb-3">E-Journals</h2>{eLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : filteredEJournals.length ? cards(filteredEJournals, true) : <p className="text-muted-foreground mb-8">No matching e-journals available.</p>}<h2 className="text-lg font-semibold mt-10 mb-3">Journals</h2>{jLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : filteredJournals.length ? cards(filteredJournals, false) : <p className="text-muted-foreground">No matching journal records.</p>}</div>;
};

export const JournalInventoryReport = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);
  const [activeType, setActiveType] = useState<"journals" | "e-journals">("journals");
  const [source, setSource] = useState<"purchased" | "donated">("purchased");
  const [subject, setSubject] = useState("");
  const [year, setYear] = useState("all");
  const [purchaseFrom, setPurchaseFrom] = useState("");
  const [billNo, setBillNo] = useState("");
  const [donor, setDonor] = useState("");
  const [minCost, setMinCost] = useState("");
  const [maxCost, setMaxCost] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const { data: eJournals = [], isLoading: loadingE } = useQuery({ queryKey: ["e-journals-report-data", branchId], queryFn: () => getEJournals({ branch_id: branchId }) });
  const { data: journals = [], isLoading: loadingJ } = useQuery({ queryKey: ["journals-report-data", branchId], queryFn: () => getJournals({ branch_id: branchId }) });
  const exportRecords = (items: any[], type: string) => exportToCSV(items.map(row => ({ Type: type, Source: source, Branch: row.library_branches?.name || "All branches", Subject: row.subject, Journal: row.journal_name, Author: row.author || "", "Purchased From": row.purchase_from || "", "Bill No": row.bill_no || "", "Bill Date": row.bill_date || "", "Donated By": row.donated_by || "", "Donor Email": row.donor_email || "", "Donor Phone": row.donor_phone || "", "Donated Date": row.donated_date || "", "Academic Year": row.academic_year || "", URL: row.url || "", Cost: row.cost ?? "" })), `${type.toLowerCase().replace(/\s+/g, "-")}-${source}-report.csv`);
  const isLoading = loadingE || loadingJ;
  const rows = activeType === "journals" ? journals : eJournals;
  const scopedRows = rows.filter((row: any) => isSuperAdmin || row.branch_id === branchId);
  const years = [...new Set(scopedRows.map((row: any) => row.academic_year).filter(Boolean))].sort();
  const filteredRows = scopedRows.filter((row: any) => row.source === source && (!subject || row.subject === subject) && (year === "all" || row.academic_year === year) && (source === "purchased" ? (!purchaseFrom || row.purchase_from?.toLowerCase().includes(purchaseFrom.toLowerCase())) && (!billNo || row.bill_no?.toLowerCase().includes(billNo.toLowerCase())) : (!donor || row.donated_by?.toLowerCase().includes(donor.toLowerCase()))) && (minCost === "" || Number(row.cost ?? 0) >= Number(minCost)) && (maxCost === "" || Number(row.cost ?? 0) <= Number(maxCost)) && (!(source === "purchased" ? dateFrom : dateFrom) || ((source === "purchased" ? row.bill_date : row.donated_date) && (source === "purchased" ? row.bill_date : row.donated_date) >= dateFrom)) && (!dateTo || ((source === "purchased" ? row.bill_date : row.donated_date) && (source === "purchased" ? row.bill_date : row.donated_date) <= dateTo)));
  return <div className="animate-fade-in"><PageHeader title="Journal Inventory Report" description="Filter and export journal catalog records" />
    <div role="tablist" aria-label="Journal report type" className="mb-5 inline-flex rounded-lg border border-border bg-muted/60 p-1">
      <button role="tab" aria-selected={activeType === "journals"} onClick={() => setActiveType("journals")} className={`rounded-md px-4 py-2 text-sm font-medium ${activeType === "journals" ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>Journals</button>
      <button role="tab" aria-selected={activeType === "e-journals"} onClick={() => setActiveType("e-journals")} className={`rounded-md px-4 py-2 text-sm font-medium ${activeType === "e-journals" ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>E-Journals</button>
    </div>
    <div role="tablist" aria-label="Acquisition type" className="mb-5 inline-flex rounded-lg border border-border bg-muted/60 p-1">
      {(["purchased", "donated"] as const).map(value => <button key={value} role="tab" aria-selected={source === value} onClick={() => setSource(value)} className={`rounded-md px-4 py-2 text-sm font-medium capitalize ${source === value ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{value}</button>)}
    </div>
    <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-border/60 bg-card p-4">
      <div><Label htmlFor="journal-report-subject">Subject</Label><Select value={subject || "all"} onValueChange={value => setSubject(value === "all" ? "" : value)}><SelectTrigger id="journal-report-subject" className="mt-1 w-44"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All subjects</SelectItem>{[...new Set(scopedRows.map((row: any) => row.subject).filter(Boolean))].map((value: string) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>
      <div><Label htmlFor="journal-report-year">Academic year</Label><Select value={year} onValueChange={setYear}><SelectTrigger id="journal-report-year" className="mt-1 w-44"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All years</SelectItem>{years.map((value: string) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>
      {source === "purchased" ? <><div><Label>Vendor name</Label><Input value={purchaseFrom} onChange={event => setPurchaseFrom(event.target.value)} placeholder="Any vendor"/></div><div><Label>Bill number</Label><Input value={billNo} onChange={event => setBillNo(event.target.value)} placeholder="Any bill"/></div></> : <div><Label>Donated by</Label><Input value={donor} onChange={event => setDonor(event.target.value)} placeholder="Any donor"/></div>}
      <div><Label htmlFor="journal-report-min-cost">Min cost</Label><Input id="journal-report-min-cost" type="number" min="0" className="mt-1 w-28" value={minCost} onChange={event => setMinCost(event.target.value)} placeholder="0"/></div>
      <div><Label htmlFor="journal-report-max-cost">Max cost</Label><Input id="journal-report-max-cost" type="number" min="0" className="mt-1 w-28" value={maxCost} onChange={event => setMaxCost(event.target.value)} placeholder="Any"/></div>
      <div><Label htmlFor="journal-report-date-from">{source === "purchased" ? "Bill date from" : "Donation date from"}</Label><Input id="journal-report-date-from" type="date" className="mt-1" value={dateFrom} onChange={event => setDateFrom(event.target.value)}/></div>
      <div><Label htmlFor="journal-report-date-to">{source === "purchased" ? "Bill date to" : "Donation date to"}</Label><Input id="journal-report-date-to" type="date" className="mt-1" value={dateTo} onChange={event => setDateTo(event.target.value)}/></div>
      <Button variant="outline" disabled={isLoading || filteredRows.length === 0} onClick={() => exportRecords(filteredRows, activeType === "journals" ? "Journal" : "E-Journal")}>Download filtered CSV</Button>
    </div>
    {isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin"/></div> : <DataTable columns={[{ header: "Campus", accessor: (row: any) => row.library_branches?.name || "All campuses" }, { header: "Subject", accessor: "subject" }, { header: "Journal", accessor: "journal_name" }, { header: "Author", accessor: (row: any) => row.author || "—" }, { header: "Purchased From", accessor: (row: any) => row.purchase_from || "—" }, { header: "Academic Year", accessor: (row: any) => row.academic_year || "—" }, { header: "Cost", accessor: (row: any) => row.cost == null ? "—" : `₹${Number(row.cost).toLocaleString()}` }, { header: "Bill Date", accessor: (row: any) => row.bill_date || "—" }, { header: "Bill No.", accessor: (row: any) => row.bill_no || "—" }]} data={filteredRows} emptyMessage="No journal records match the selected filters"/>}
  </div>;
};

export const EJournalReports = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);
  const { data: report = [], isLoading } = useQuery({ queryKey: ["e-journal-report", branchId], queryFn: () => getEJournalViewReport(branchId) });
  const totalViews = report.reduce((sum: number, row: any) => sum + row.total_views, 0);
  const uniqueViewers = new Set(report.flatMap((row: any) => (row.e_journal_views || []).map((view: any) => view.user_id))).size;
  return <div className="animate-fade-in"><PageHeader title="E-Journal Reports" description="See how many users opened each e-journal" /><div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6"><StatsCard title="E-Journals" value={report.length} icon={Newspaper} color="primary" /><StatsCard title="Total Opens" value={totalViews} icon={Eye} color="info" /><StatsCard title="Unique Viewers" value={uniqueViewers} icon={Users} color="success" /></div>{isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div> : <DataTable columns={[{ header: "Journal", accessor: "journal_name" }, { header: "Subject", accessor: "subject" }, { header: "Branch", accessor: (row: any) => row.library_branches?.name || "All branches" }, { header: "Total Opens", accessor: "total_views" }, { header: "Unique Viewers", accessor: "unique_viewers" }]} data={report} emptyMessage="No e-journals available" />}</div>;
};

/* ── Admin: Student Visit History ── */
export const VisitHistory = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["visit-history", branchId],
    queryFn: () => getVisitHistory(branchId),
  });

  async function getVisitHistory(branchId: number | null) {
    const { supabase } = await import("@/lib/supabase");
    let query = supabase
      .from("attendance_log")
      .select("user_id, log_date, users!inner(user_name, branch_id, programs(branch_name))")
      .order("log_date", { ascending: false });

    if (branchId != null) query = query.eq("users.branch_id", branchId);

    const { data } = await query;

    const grouped: Record<string, any> = {};
    data?.forEach((log: any) => {
      if (!grouped[log.user_id]) {
        grouped[log.user_id] = {
          user_id: log.user_id,
          user_name: log.users?.user_name || "—",
          program: log.users?.programs?.branch_name || "—",
          totalVisits: 0,
          lastVisit: log.log_date,
        };
      }
      grouped[log.user_id].totalVisits++;
    });
    return Object.values(grouped);
  }

  return (
    <div className="animate-fade-in">
      <PageHeader title="Student Visit History" description="Complete visit records for all registered users" />
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Roll No", accessor: "user_id" },
            { header: "Name", accessor: "user_name" },
            { header: "Program", accessor: "program" },
            { header: "Total Visits", accessor: "totalVisits" },
            { header: "Last Visit", accessor: "lastVisit" },
          ]}
          data={logs}
        />
      )}
    </div>
  );
};

/* ── Admin: Manage Papers ── */
export const ManagePapers = () => {
  const queryClient = useQueryClient();
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);

  const { data: papers = [], isLoading } = useQuery({
    queryKey: ["papers", branchId],
    queryFn: () => getPapers(branchId != null ? { branch_id: branchId } : undefined),
  });
  const [editingPaper, setEditingPaper] = useState<any | null>(null);
  const [paperForm, setPaperForm] = useState({ subject_name: "", subject_code: "", department: "", semester: "", exam_type: "", academic_year: "" });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deletePaper(id),
    onSuccess: () => {
      toast.success("Paper deleted");
      queryClient.invalidateQueries({ queryKey: ["papers"] });
    },
    onError: () => toast.error("Failed to delete"),
  });
  const editMutation = useMutation({
    mutationFn: () => updatePaper(editingPaper.id, { subject_name: paperForm.subject_name, subject_code: paperForm.subject_code || null, department: paperForm.department || null, semester: paperForm.semester ? Number(paperForm.semester) : null, exam_type: paperForm.exam_type || null, academic_year: paperForm.academic_year || null }),
    onSuccess: () => { toast.success("Paper updated"); setEditingPaper(null); queryClient.invalidateQueries({ queryKey: ["papers"] }); },
    onError: (error: any) => toast.error(error.message || "Failed to update paper"),
  });

  return (
    <div className="animate-fade-in">
      <PageHeader title="Manage Papers" description="Edit and delete uploaded question papers" />
      {editingPaper && <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4 mb-6"><h3 className="font-semibold">Edit Question Paper</h3><div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">{([['subject_name','Subject'],['subject_code','Code'],['department','Department'],['semester','Semester'],['exam_type','Exam Type'],['academic_year','Academic Year']] as const).map(([key, label]) => <div key={key}><Label>{label}</Label><Input value={paperForm[key]} onChange={event => setPaperForm(current => ({ ...current, [key]: event.target.value }))} /></div>)}</div><div className="flex gap-2"><Button onClick={() => editMutation.mutate()} disabled={!paperForm.subject_name || editMutation.isPending}>Save Changes</Button><Button variant="outline" onClick={() => setEditingPaper(null)}>Cancel</Button></div></div>}
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : papers.length === 0 ? (
        <div className="bg-card rounded-xl p-12 border border-border/50 text-center">
          <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">No papers uploaded yet.</p>
        </div>
      ) : (
        <DataTable
          columns={[
            { header: "Subject", accessor: "subject_name" },
            { header: "Code", accessor: (row: any) => row.subject_code || "—" },
            { header: "Dept", accessor: (row: any) => row.department || "—" },
            { header: "Sem", accessor: (row: any) => row.semester || "—" },
            { header: "Exam", accessor: (row: any) => row.exam_type || "—" },
            { header: "Year", accessor: (row: any) => row.academic_year || "—" },
            { header: "Downloads", accessor: "downloads" },
            {
              header: "Actions",
              accessor: (row: any) => (
                <div className="flex gap-1">
                  {row.file_url && (
                    <Button variant="ghost" size="sm" onClick={() => window.open(row.file_url, "_blank")}>
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => { setEditingPaper(row); setPaperForm({ subject_name: row.subject_name || "", subject_code: row.subject_code || "", department: row.department || "", semester: row.semester?.toString() || "", exam_type: row.exam_type || "", academic_year: row.academic_year || "" }); }}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost" size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => deleteMutation.mutate(row.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ),
            },
          ]}
          data={papers}
        />
      )}
    </div>
  );
};

/* ── Admin: Download Analytics ── */
export const DownloadAnalytics = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);

  const { data: papers = [] } = useQuery({
    queryKey: ["papers", branchId],
    queryFn: () => getPapers(branchId != null ? { branch_id: branchId } : undefined),
  });

  const totalDownloads = papers.reduce((a: number, p: any) => a + (p.downloads || 0), 0);
  const avgDownloads = papers.length > 0 ? Math.round(totalDownloads / papers.length) : 0;

  const chartData = papers
    .filter((p: any) => p.subject_code)
    .sort((a: any, b: any) => (b.downloads || 0) - (a.downloads || 0))
    .slice(0, 10)
    .map((p: any) => ({ subject: p.subject_code, downloads: p.downloads || 0 }));

  return (
    <div className="animate-fade-in">
      <PageHeader title="Download Analytics" description="Track question paper download metrics" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <StatsCard title="Total Downloads" value={totalDownloads} icon={Download} color="primary" />
        <StatsCard title="Papers Available" value={papers.length} icon={FileText} color="info" />
        <StatsCard title="Avg Downloads/Paper" value={avgDownloads} icon={TrendingUp} color="success" />
      </div>
      {chartData.length > 0 && (
        <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow">
          <h3 className="text-sm font-semibold text-card-foreground mb-4">Top 10 Most Downloaded Papers</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(214, 20%, 90%)" />
              <XAxis dataKey="subject" fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip />
              <Bar dataKey="downloads" fill="hsl(217, 91%, 50%)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

/* ── Admin: Subject Popularity ── */
export const SubjectPopularity = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);

  const { data: papers = [] } = useQuery({
    queryKey: ["papers", branchId],
    queryFn: () => getPapers(branchId != null ? { branch_id: branchId } : undefined),
  });

  const sorted = [...papers].sort((a: any, b: any) => (b.downloads || 0) - (a.downloads || 0));

  return (
    <div className="animate-fade-in">
      <PageHeader title="Subject Popularity" description="Most downloaded question papers" />
      <DataTable
        columns={[
          { header: "Subject", accessor: "subject_name" },
          { header: "Code", accessor: (row: any) => row.subject_code || "—" },
          { header: "Department", accessor: (row: any) => row.department || "—" },
          { header: "Downloads", accessor: "downloads" },
        ]}
        data={sorted}
      />
    </div>
  );
};

/* ── Admin: Add Branch ── */
export const AddBranch = () => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: "", location: "", librarian: "" });

  const addMutation = useMutation({
    mutationFn: () => addBranch(form),
    onSuccess: () => {
      toast.success("Branch added successfully");
      setForm({ name: "", location: "", librarian: "" });
      queryClient.invalidateQueries({ queryKey: ["branches"] });
      queryClient.invalidateQueries({ queryKey: ["branch-stats"] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to add branch"),
  });

  return (
    <div className="animate-fade-in">
      <PageHeader title="Add Branch" description="Add a new library branch" />
      <div className="max-w-2xl">
        <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Branch Name *</Label>
              <Input placeholder="e.g. Central Library" value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <Label>Location</Label>
              <Input placeholder="e.g. Main Block, Floor 1" value={form.location}
                onChange={e => setForm(f => ({ ...f, location: e.target.value }))} />
            </div>
            <div>
              <Label>Librarian Name</Label>
              <Input placeholder="e.g. Dr. Lakshmi Prasad" value={form.librarian}
                onChange={e => setForm(f => ({ ...f, librarian: e.target.value }))} />
            </div>
          </div>
          <Button onClick={() => addMutation.mutate()} className="w-full" disabled={!form.name || addMutation.isPending}>
            {addMutation.isPending ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Adding...</> : "Add Branch"}
          </Button>
        </div>
      </div>
    </div>
  );
};

/* ── Admin: Manage Branches ── */
export const ManageBranches = () => {
  const { data: branches = [], isLoading } = useQuery({
    queryKey: ["branch-stats"],
    queryFn: getBranchStats,
  });

  return (
    <div className="animate-fade-in">
      <PageHeader title="Manage Branches" description="Library branches and their statistics" />
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : branches.length === 0 ? (
        <div className="bg-card rounded-xl p-12 border border-border/50 text-center">
          <Building2 className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">No branches yet. Add a branch first.</p>
        </div>
      ) : (
        <DataTable
          columns={[
            { header: "Branch", accessor: "name" },
            { header: "Location", accessor: (row: any) => row.location || "—" },
            { header: "Total Books", accessor: "total" },
            { header: "Available", accessor: "available" },
            { header: "Issued", accessor: "issued" },
            { header: "Librarian", accessor: (row: any) => row.librarian || "—" },
          ]}
          data={branches}
        />
      )}
    </div>
  );
};

/* ── Admin: Report Lost ── */
export const ReportLost = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");

  const { data: lost = [], isLoading } = useQuery({
    queryKey: ["books", "lost", branchId, appliedFrom, appliedTo],
    queryFn: () => getBooks({ status: "Lost", branch_id: branchId, dateFrom: appliedFrom || undefined, dateTo: appliedTo || undefined }),
  });

  const handleFilter = () => { setAppliedFrom(dateFrom); setAppliedTo(dateTo); };
  const handleClear = () => { setDateFrom(""); setDateTo(""); setAppliedFrom(""); setAppliedTo(""); };

  return (
    <div className="animate-fade-in">
      <PageHeader title="Lost Books Report" description={`${lost.length} books reported lost`}>
        <Button variant="outline" onClick={() => {
          if (!lost || lost.length === 0) { toast.error("Nothing to export"); return; }
          exportToCSV(lost.map((l: any) => ({
            'Accession No': l.accession_number,
            'Title': l.title,
            'Author': l.author,
            'Branch': l.library_branches?.name || '—',
            'Status': 'Lost',
            ...(appliedFrom || appliedTo ? { 'Filter Period': `${appliedFrom || 'any'} to ${appliedTo || 'any'}` } : {})
          })), `lost_books_report${appliedFrom ? `_from_${appliedFrom}` : ''}${appliedTo ? `_to_${appliedTo}` : ''}`);
        }}>
          <Download className="h-4 w-4 mr-1" /> Download
        </Button>
      </PageHeader>

      {/* Date Filters */}
      <div className="flex flex-wrap items-end gap-3 mb-6 p-4 rounded-xl border bg-card">
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground">From Date</Label>
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-40" />
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground">To Date</Label>
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-40" />
        </div>
        <Button onClick={handleFilter} disabled={!dateFrom && !dateTo}>Apply Filter</Button>
        {(appliedFrom || appliedTo) && <Button variant="outline" onClick={handleClear}>Clear</Button>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <StatsCard title="Total Lost" value={lost.length} icon={AlertTriangle} color="destructive" />
        <StatsCard title="Est. Value" value={`₹${lost.reduce((a: number, b: any) => a + (b.cost || 0), 0).toLocaleString()}`} icon={BookOpen} color="warning" />
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Accession No.", accessor: "accession_number" },
            { header: "Title", accessor: "title" },
            { header: "Author", accessor: (row: any) => row.author || "—" },
            { header: "Campus", accessor: (row: any) => row.library_branches?.name || "—" },
            { header: "Marked Lost", accessor: (row: any) => fmtDate(row.created_at) },
            { header: "Status", accessor: () => <StatusBadge status="Lost" /> },
          ]}
          data={lost}
        />
      )}
    </div>
  );
};

/* ── Admin: Report Withdrawn ── */
export const ReportWithdrawn = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");

  const { data: withdrawn = [], isLoading } = useQuery({
    queryKey: ["books", "withdrawn", branchId, appliedFrom, appliedTo],
    queryFn: () => getBooks({ status: "Withdrawn", branch_id: branchId, dateFrom: appliedFrom || undefined, dateTo: appliedTo || undefined }),
  });

  const handleFilter = () => { setAppliedFrom(dateFrom); setAppliedTo(dateTo); };
  const handleClear = () => { setDateFrom(""); setDateTo(""); setAppliedFrom(""); setAppliedTo(""); };

  return (
    <div className="animate-fade-in">
      <PageHeader title="Withdrawn Books Report" description={`${withdrawn.length} books withdrawn`}>
        <Button variant="outline" onClick={() => {
          if (!withdrawn || withdrawn.length === 0) { toast.error("Nothing to export"); return; }
          exportToCSV(withdrawn.map((w: any) => ({
            'Accession No': w.accession_number,
            'Title': w.title,
            'Author': w.author,
            'Branch': w.library_branches?.name || '—',
            'Status': 'Withdrawn',
            ...(appliedFrom || appliedTo ? { 'Filter Period': `${appliedFrom || 'any'} to ${appliedTo || 'any'}` } : {})
          })), `withdrawn_books_report${appliedFrom ? `_from_${appliedFrom}` : ''}${appliedTo ? `_to_${appliedTo}` : ''}`);
        }}>
          <Download className="h-4 w-4 mr-1" /> Download
        </Button>
      </PageHeader>

      {/* Date Filters */}
      <div className="flex flex-wrap items-end gap-3 mb-6 p-4 rounded-xl border bg-card">
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground">From Date</Label>
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-40" />
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground">To Date</Label>
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-40" />
        </div>
        <Button onClick={handleFilter} disabled={!dateFrom && !dateTo}>Apply Filter</Button>
        {(appliedFrom || appliedTo) && <Button variant="outline" onClick={handleClear}>Clear</Button>}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Accession No.", accessor: "accession_number" },
            { header: "Title", accessor: "title" },
            { header: "Author", accessor: (row: any) => row.author || "—" },
            { header: "Branch", accessor: (row: any) => row.library_branches?.name || "—" },
            { header: "Marked Withdrawn", accessor: (row: any) => fmtDate(row.created_at) },
            { header: "Status", accessor: () => <StatusBadge status="Withdrawn" /> },
          ]}
          data={withdrawn}
        />
      )}
    </div>
  );
};

/* ── Admin: Report Transferred ── */
export const ReportTransferred = () => {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");

  const { data: transferred = [], isLoading } = useQuery({
    queryKey: ["transfer-logs", "all", appliedFrom, appliedTo],
    queryFn: () => getTransferLogs(null, appliedFrom || undefined, appliedTo || undefined),
  });

  const handleFilter = () => { setAppliedFrom(dateFrom); setAppliedTo(dateTo); };
  const handleClear = () => { setDateFrom(""); setDateTo(""); setAppliedFrom(""); setAppliedTo(""); };

  return (
    <div className="animate-fade-in">
      <PageHeader title="Transferred Books Report" description={`${transferred.length} books transferred`}>
        <Button variant="outline" onClick={() => {
          if (!transferred || transferred.length === 0) { toast.error("Nothing to export"); return; }
          exportToCSV(transferred.map((t: any) => ({
            'Accession No': t.accession_number,
            'Title': t.book_title,
            'Author': t.book_author,
            'From Branch': t.from_branch?.name || '—',
            'To Branch': t.to_branch?.name || '—',
            'Transfer Date': fmtDate(t.transfer_date),
            ...(appliedFrom || appliedTo ? { 'Filter Period': `${appliedFrom || 'any'} to ${appliedTo || 'any'}` } : {})
          })), `transferred_books_report${appliedFrom ? `_from_${appliedFrom}` : ''}${appliedTo ? `_to_${appliedTo}` : ''}`);
        }}>
          <Download className="h-4 w-4 mr-1" /> Download
        </Button>
      </PageHeader>

      {/* Date Filters */}
      <div className="flex flex-wrap items-end gap-3 mb-6 p-4 rounded-xl border bg-card">
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground">From Date</Label>
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-40" />
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground">To Date</Label>
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-40" />
        </div>
        <Button onClick={handleFilter} disabled={!dateFrom && !dateTo}>Apply Filter</Button>
        {(appliedFrom || appliedTo) && <Button variant="outline" onClick={handleClear}>Clear</Button>}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Accession No.", accessor: "accession_number" },
            { header: "Title", accessor: (row: any) => row.book_title || "—" },
            { header: "From Branch", accessor: (row: any) => row.from_branch?.name || "—" },
            { header: "To Branch", accessor: (row: any) => row.to_branch?.name || "—" },
            { header: "Transfer Date", accessor: (row: any) => fmtDate(row.transfer_date) },
          ]}
          data={transferred}
        />
      )}
    </div>
  );
};

/* ── Admin: Report Gate ── */
export const ReportGate = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["rfid-logs", branchId],
    queryFn: () => getAttendanceLogs(undefined, branchId),
  });
  const today = new Date().toISOString().split("T")[0];
  const todayCount = logs.filter((l: any) => l.log_date === today).length;

  return (
    <div className="animate-fade-in">
      <PageHeader title="Gate Register Report" description="Library gate entry/exit attendance report" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <StatsCard title="Today's Visitors" value={todayCount} icon={DoorOpen} color="primary" />
        <StatsCard title="Total Records" value={logs.length} icon={Users} color="info" />
        <StatsCard title="Currently In" value={logs.filter((l: any) => !l.logout_time && l.log_date === today).length} icon={Clock} color="success" />
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Roll No", accessor: "user_id" },
            { header: "Name", accessor: (row: any) => row.users?.user_name || "—" },
            { header: "Program", accessor: (row: any) => row.users?.programs?.branch_name || "—" },
            { header: "Date", accessor: (row: any) => fmtDate(row.log_date) },
            { header: "Entry", accessor: "login_time" },
            { header: "Exit", accessor: (row: any) => row.logout_time || <Badge variant="warning">In Library</Badge> },
          ]}
          data={logs}
        />
      )}
    </div>
  );
};

/* ── Admin: Report Visits ── */
export const ReportVisits = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);
  const { data: stats = [] } = useQuery({
    queryKey: ["attendance-stats", branchId],
    queryFn:  () => getAttendanceStats(branchId),
  });
  const { data: logs = [] } = useQuery({
    queryKey: ["rfid-logs", branchId],
    queryFn:  () => getAttendanceLogs(undefined, branchId),
  });

  const chartData = stats.slice(-14);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Library Visits Report" description="Comprehensive visit analytics" />
      <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow mb-6">
        <h3 className="text-sm font-semibold text-card-foreground mb-4">Daily Visits (Last 14 Days)</h3>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(214, 20%, 90%)" />
            <XAxis dataKey="date" fontSize={11} tickFormatter={(d: string) => d.slice(5)} />
            <YAxis fontSize={12} />
            <Tooltip />
            <Bar dataKey="count" fill="hsl(142, 71%, 45%)" radius={[4, 4, 0, 0]} name="Visitors" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        columns={[
          { header: "Roll No", accessor: "user_id" },
          { header: "Name", accessor: (row: any) => row.users?.user_name || "—" },
          { header: "Date", accessor: (row: any) => fmtDate(row.log_date) },
          { header: "Entry", accessor: "login_time" },
          {
            header: "Duration",
            accessor: (row: any) => {
              if (!row.logout_time) return "Ongoing";
              const [eh, em] = row.login_time.split(":").map(Number);
              const [xh, xm] = row.logout_time.split(":").map(Number);
              const mins = (xh * 60 + xm) - (eh * 60 + em);
              return mins > 0 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : "< 1m";
            },
          },
        ]}
        data={logs}
      />
    </div>
  );
};

/* ── Admin: User Management ── */
export const UserManagement = () => {
  const { data: users = [], isLoading } = useQuery({
    queryKey: ["users"],
    queryFn: () => getUsers(),
  });
  const { data: count = 0 } = useQuery({
    queryKey: ["user-count"],
    queryFn:  () => getTotalUserCount(),
  });

  return (
    <div className="animate-fade-in">
      <PageHeader title="User Management" description="Registered students and faculty">
      </PageHeader>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <StatsCard title="Total Users" value={count} icon={Users} color="primary" />
        <StatsCard title="Students" value={users.filter((u: any) => u.user_type === "student").length} icon={User} color="success" />
        <StatsCard title="Faculty" value={users.filter((u: any) => u.user_type === "faculty").length} icon={Settings} color="info" />
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Roll No / ID", accessor: "user_id" },
            { header: "Name", accessor: "user_name" },
            { header: "Type", accessor: (row: any) => <Badge variant={row.user_type === "student" ? "default" : "secondary"}>{row.user_type}</Badge> },
            { header: "Program", accessor: (row: any) => row.programs?.branch_name || "—" },
            { header: "Year", accessor: (row: any) => row.year ? `Year ${row.year}` : "—" },
          ]}
          data={users}
        />
      )}
    </div>
  );
};

/* ── Admin: System Settings ── */
export const SystemSettings = () => {
  const queryClient = useQueryClient();
  const { adminBranch, isSuperAdmin } = useAuth();
  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const { data: branches = [] } = useQuery({ queryKey: ["branches"], queryFn: getBranches });
  const [form, setForm] = useState<Record<string, string>>({});

  const dwkBranch = (branches as any[]).find(b => b.id === 2 || b.name?.toLowerCase().includes("dwaraka"));
  const mvpBranch = (branches as any[]).find(b => b.id === 1 || b.name?.toLowerCase().includes("mvp"));

  const isDwk = adminBranch?.branch_id === 2 || adminBranch?.branch_name?.toLowerCase().includes("dwaraka") || adminBranch?.admin_email === "gvpdwk@gvpcdpgc.edu.in";
  const isMvp = !isDwk && (adminBranch?.branch_id === 1 || adminBranch?.branch_name?.toLowerCase().includes("mvp") || adminBranch?.admin_email === "gvpmvp@gvpcdpgc.edu.in" || !isSuperAdmin);

  // Initialize form from settings & branch-specific data
  React.useEffect(() => {
    if (settings) {
      const initial: Record<string, string> = { ...settings };
      const defaultMvpEmail = mvpBranch?.admin_email || settings.admin_email_mvp || "gvpmvp@gvpcdpgc.edu.in";
      const defaultDwkEmail = dwkBranch?.admin_email || settings.admin_email_dwk || "gvpdwk@gvpcdpgc.edu.in";

      initial.admin_email_mvp = initial.admin_email_mvp || defaultMvpEmail;
      initial.admin_email_dwk = initial.admin_email_dwk || defaultDwkEmail;

      if (isDwk) {
        initial.admin_email = initial.admin_email_dwk || defaultDwkEmail;
      } else {
        initial.admin_email = initial.admin_email_mvp || defaultMvpEmail;
      }
      setForm(initial);
    }
  }, [settings, branches, adminBranch, isDwk]);

  const updateMutation = useMutation({
    mutationFn: async (data: Record<string, string>) => {
      const toSave = { ...data };
      if (isDwk) {
        toSave.admin_email_dwk = data.admin_email || "gvpdwk@gvpcdpgc.edu.in";
      } else if (isMvp) {
        toSave.admin_email_mvp = data.admin_email || "gvpmvp@gvpcdpgc.edu.in";
      }
      await updateSettings(toSave);

      // Sync with library_branches table
      if (isDwk) {
        const email = data.admin_email || data.admin_email_dwk || "gvpdwk@gvpcdpgc.edu.in";
        await supabase
          .from("library_branches")
          .update({ admin_email: email })
          .eq("id", dwkBranch?.id ?? 2);
      } else if (isMvp) {
        const email = data.admin_email || data.admin_email_mvp || "gvpmvp@gvpcdpgc.edu.in";
        await supabase
          .from("library_branches")
          .update({ admin_email: email })
          .eq("id", mvpBranch?.id ?? 1);
      } else if (isSuperAdmin) {
        if (data.admin_email_mvp) {
          await supabase.from("library_branches").update({ admin_email: data.admin_email_mvp }).eq("id", mvpBranch?.id ?? 1);
        }
        if (data.admin_email_dwk) {
          await supabase.from("library_branches").update({ admin_email: data.admin_email_dwk }).eq("id", dwkBranch?.id ?? 2);
        }
      }
    },
    onSuccess: () => {
      toast.success("Settings saved successfully!");
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["branches"] });
    },
    onError: () => toast.error("Failed to save settings"),
  });

  const upd = (key: string, value: string) => setForm(f => ({ ...f, [key]: value }));

  return (
    <div className="animate-fade-in">
      <PageHeader title="Settings" description="System configuration and preferences" />
      <div className="max-w-2xl space-y-6">
        <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4">
          <h3 className="text-sm font-semibold text-card-foreground">Library Configuration</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Fine Per Day (₹)</Label>
              <Input type="number" value={form.fine_per_day || ""} onChange={e => upd("fine_per_day", e.target.value)} />
            </div>
            <div>
              <Label>Max Issue Days</Label>
              <Input type="number" value={form.max_issue_days || ""} onChange={e => upd("max_issue_days", e.target.value)} />
            </div>
            <div>
              <Label>Max Books Per Student</Label>
              <Input type="number" value={form.max_books_per_student || ""} onChange={e => upd("max_books_per_student", e.target.value)} />
            </div>
            <div>
              <Label>Library Open Time</Label>
              <Input type="time" value={form.library_open_time || ""} onChange={e => upd("library_open_time", e.target.value)} />
            </div>
            <div>
              <Label>Library Close Time</Label>
              <Input type="time" value={form.library_close_time || ""} onChange={e => upd("library_close_time", e.target.value)} />
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-card-foreground">Institution Details</h3>
            {isSuperAdmin ? (
              <Badge variant="secondary" className="text-xs">Super Admin (Central Library)</Badge>
            ) : (
              <Badge variant="outline" className="text-xs">
                {adminBranch?.branch_name || (isDwk ? "Dwaraka Nagar Campus" : "MVP Campus")}
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="col-span-2">
              <Label>Institution Name</Label>
              <Input value={form.institution_name || ""} onChange={e => upd("institution_name", e.target.value)} />
            </div>
            {isSuperAdmin ? (
              <>
                <div>
                  <Label>MVP Campus Admin Email</Label>
                  <Input
                    type="email"
                    value={form.admin_email_mvp ?? "gvpmvp@gvpcdpgc.edu.in"}
                    onChange={e => upd("admin_email_mvp", e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground mt-1">Official library admin for MVP Campus</p>
                </div>
                <div>
                  <Label>Dwaraka Nagar Campus Admin Email</Label>
                  <Input
                    type="email"
                    value={form.admin_email_dwk ?? "gvpdwk@gvpcdpgc.edu.in"}
                    onChange={e => upd("admin_email_dwk", e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground mt-1">Official library admin for Dwaraka Nagar Campus</p>
                </div>
              </>
            ) : (
              <div className="col-span-2">
                <Label>Admin Email ({isDwk ? "Dwaraka Nagar Campus" : "MVP Campus"})</Label>
                <Input
                  type="email"
                  value={
                    form.admin_email !== undefined
                      ? form.admin_email
                      : (isDwk ? (form.admin_email_dwk || "gvpdwk@gvpcdpgc.edu.in") : (form.admin_email_mvp || "gvpmvp@gvpcdpgc.edu.in"))
                  }
                  onChange={e => {
                    upd("admin_email", e.target.value);
                    if (isDwk) upd("admin_email_dwk", e.target.value);
                    else upd("admin_email_mvp", e.target.value);
                  }}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Official admin email for {isDwk ? "Dwaraka Nagar Campus (gvpdwk@gvpcdpgc.edu.in)" : "MVP Campus (gvpmvp@gvpcdpgc.edu.in)"}
                </p>
              </div>
            )}
          </div>
        </div>
        <Button onClick={() => updateMutation.mutate(form)} className="w-full" disabled={updateMutation.isPending}>
          {updateMutation.isPending ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Saving...</> : "Save All Settings"}
        </Button>
      </div>
    </div>
  );
};

/* ═══════════════ STUDENT PAGES ═══════════════ */

/* ── Student: Issued Books ── */
export const StudentIssuedBooks = () => {
  const { userId } = useAuth();
  const { data: myBooks = [], isLoading } = useQuery({
    queryKey: ["student-issued", userId],
    queryFn: () => getIssuedBooks(userId),
    enabled: !!userId,
  });

  return (
    <div className="animate-fade-in">
      <PageHeader title="My Issued Books" description="Books currently issued to your account" />
      <StatsCard title="Books Issued" value={myBooks.length} icon={BookOpen} color="primary" />
      <div className="mt-4">
        {isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
        ) : (
          <DataTable
            columns={[
              { header: "Accession No.", accessor: "accession_number" },
              { header: "Title", accessor: (row: any) => row.book_copies?.title || "—" },
              { header: "Author", accessor: (row: any) => row.book_copies?.author || "—" },
              { header: "Issue Date", accessor: (row: any) => fmtDate(row.issue_date) },
              { header: "Due Date", accessor: (row: any) => fmtDate(row.due_date) },
              {
                header: "Status",
                accessor: (row: any) => {
                  if (new Date(row.due_date) < new Date()) return <StatusBadge status="Overdue" />;
                  return <StatusBadge status="Issued" />;
                },
              },
            ]}
            data={myBooks}
            emptyMessage="No books currently issued"
          />
        )}
      </div>
    </div>
  );
};

/* ── Student: Due Books ── */
export const StudentDueBooks = () => {
  const { userId } = useAuth();
  const { data: myBooks = [], isLoading } = useQuery({
    queryKey: ["student-issued", userId],
    queryFn: () => getIssuedBooks(userId),
    enabled: !!userId,
  });

  const { data: settingsData } = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const finePerDay = settingsData?.fine_per_day ? Number(settingsData.fine_per_day) : 5;

  const overdue = myBooks.filter((b: any) => b.due_date && new Date(b.due_date) < new Date());
  const upcoming = myBooks.filter((b: any) => b.due_date && new Date(b.due_date) >= new Date());

  return (
    <div className="animate-fade-in">
      <PageHeader title="Due Books" description="Books approaching or past due date" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <StatsCard title="Overdue" value={overdue.length} icon={AlertTriangle} color="destructive" />
        <StatsCard title="Upcoming Due" value={upcoming.length} icon={Clock} color="warning" />
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <>
          {overdue.length > 0 && (
            <div className="mb-6">
              <h3 className="text-base font-semibold text-destructive mb-3">Overdue Books</h3>
              <DataTable
                columns={[
                  { header: "Title", accessor: (row: any) => row.book_copies?.title || row.accession_number },
                  { header: "Due Date", accessor: (row: any) => fmtDate(row.due_date) },
                  {
                    header: "Days Overdue",
                    accessor: (row: any) => {
                      const diff = Math.floor((new Date().getTime() - new Date(row.due_date).getTime()) / (1000 * 60 * 60 * 24));
                      return <span className="font-semibold text-destructive">{diff} days</span>;
                    },
                  },
                  {
                    header: "Fine",
                    accessor: (row: any) => {
                      const diff = Math.floor((new Date().getTime() - new Date(row.due_date).getTime()) / (1000 * 60 * 60 * 24));
                      return <span className="font-semibold">₹{diff * finePerDay}</span>;
                    },
                  },
                ]}
                data={overdue}
              />
            </div>
          )}
          {upcoming.length > 0 && (
            <DataTable
              columns={[
                { header: "Title", accessor: (row: any) => row.book_copies?.title || row.accession_number },
                { header: "Due Date", accessor: (row: any) => fmtDate(row.due_date) },
                { header: "Status", accessor: () => <Badge variant="info">On Time</Badge> },
              ]}
              data={upcoming}
            />
          )}
          {myBooks.length === 0 && (
            <div className="bg-card rounded-xl p-12 border border-border/50 text-center">
              <p className="text-muted-foreground">No books currently issued.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
};

/* ── Student: Browse Books ── */
export const BrowseBooks = () => {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [searchField, setSearchField] = useState<"" | "accession_number" | "call_no" | "title" | "author" | "publisher" | "isbn">("");
  const [branchId, setBranchId] = useState("all");
  const [searchError, setSearchError] = useState("");

  const { data: branches = [], isLoading: branchesLoading } = useQuery({
    queryKey: ["library-branches"],
    queryFn: getBranches,
  });

  const { data: books = [], isLoading } = useQuery({
    queryKey: ["books", "available", search, searchField, branchId],
    queryFn: () => getBooks({
      status: "Available",
      search: search || undefined,
      searchField: searchField || undefined,
      branch_id: branchId === "all" ? undefined : Number(branchId),
    }),
  });

  function runSearch() {
    const value = searchInput.trim();
    if (!value) {
      setSearch("");
      setSearchError("");
      return;
    }
    if (!searchField) {
      setSearchError("Select a field before searching.");
      return;
    }
    setSearchError("");
    setSearch(value);
  }

  return (
    <div className="animate-fade-in">
      <PageHeader title="Browse Books" description="Search and browse the library catalog" />
      <div className="mb-6 rounded-lg border border-border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[220px_minmax(0,1fr)_220px_auto]">
          <div>
            <Label htmlFor="book-search-field">Search field</Label>
            <Select value={searchField} onValueChange={(value) => {
              setSearchField(value as typeof searchField);
              setSearchError("");
            }}>
              <SelectTrigger id="book-search-field" className="mt-1">
                <SelectValue placeholder="Select field" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="accession_number">Accession Number</SelectItem>
                <SelectItem value="call_no">Call Number</SelectItem>
                <SelectItem value="title">Title</SelectItem>
                <SelectItem value="author">Author</SelectItem>
                <SelectItem value="publisher">Publisher</SelectItem>
                <SelectItem value="isbn">ISBN</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="book-search">Search value</Label>
            <div className="relative mt-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="book-search"
                placeholder={searchField ? "Enter search value" : "Choose a field first"}
                className="pl-9"
                value={searchInput}
                onChange={e => {
                  setSearchInput(e.target.value);
                  if (e.target.value.trim() && !searchField) setSearchError("Select a field before searching.");
                }}
                onKeyDown={e => e.key === "Enter" && runSearch()}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="book-branch">Branch</Label>
            <Select value={branchId} onValueChange={setBranchId} disabled={branchesLoading}>
              <SelectTrigger id="book-branch" className="mt-1">
                <SelectValue placeholder={branchesLoading ? "Loading branches…" : "All branches"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All branches</SelectItem>
                {(branches as any[]).map(branch => (
                  <SelectItem key={branch.id} value={String(branch.id)}>{branch.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button className="self-end" onClick={runSearch}>Search</Button>
        </div>
        {searchError && <p className="mt-2 text-sm text-destructive">{searchError}</p>}
        {!searchField && !searchError && (
          <p className="mt-2 text-xs text-muted-foreground">Choose a search field before entering a search value.</p>
        )}
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Accession No.", accessor: "accession_number" },
            { header: "Call No.", accessor: (row: any) => row.call_no || "—" },
            { header: "Title", accessor: "title" },
            { header: "Author", accessor: (row: any) => row.author || "—" },
            { header: "Publisher", accessor: (row: any) => row.publisher || "—" },
            { header: "Year", accessor: (row: any) => row.year_of_publication || "—" },
            { header: "Branch", accessor: (row: any) => row.library_branches?.name || "—" },
            { header: "Status", accessor: () => <StatusBadge status="Available" /> },
          ]}
          data={books}
          emptyMessage="No books found"
        />
      )}
    </div>
  );
};

/* ── Student: Browse E-Books ── */
export const BrowseEbooks = () => {
  const [subject, setSubject] = useState("");
  const [bookName, setBookName] = useState("");
  const [appliedFilters, setAppliedFilters] = useState({ subject: "", bookName: "" });

  const { data: ebooks = [], isLoading } = useQuery({
    queryKey: ["ebooks", appliedFilters.subject, appliedFilters.bookName],
    queryFn: () => getEbooks({
      subject: appliedFilters.subject || undefined,
      bookName: appliedFilters.bookName || undefined,
    }),
  });

  function search() {
    setAppliedFilters({ subject: subject.trim(), bookName: bookName.trim() });
  }

  function clearSearch() {
    setSubject("");
    setBookName("");
    setAppliedFilters({ subject: "", bookName: "" });
  }

  return (
    <div className="animate-fade-in">
      <PageHeader title="E-Books" description="Search e-books by subject or book name" />
      <div className="mb-6 rounded-lg border border-border bg-card p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto_auto] md:items-end">
          <div>
            <Label htmlFor="ebook-search-subject">Subject</Label>
            <Input id="ebook-search-subject" className="mt-1" placeholder="Search by subject" value={subject} onChange={e => setSubject(e.target.value)} onKeyDown={e => e.key === "Enter" && search()} />
          </div>
          <div>
            <Label htmlFor="ebook-search-name">Book name</Label>
            <Input id="ebook-search-name" className="mt-1" placeholder="Search by book name" value={bookName} onChange={e => setBookName(e.target.value)} onKeyDown={e => e.key === "Enter" && search()} />
          </div>
          <Button onClick={search}>Search</Button>
          {(appliedFilters.subject || appliedFilters.bookName) && <Button variant="ghost" onClick={clearSearch}>Clear</Button>}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Title", accessor: "subject_name" },
            { header: "Author", accessor: (row: any) => row.author || row.book_name || "—" },
            { header: "Academic Year", accessor: (row: any) => row.academic_year || "Not specified" },
            {
              header: "Action",
              accessor: (row: any) => isValidEbookUrl(row.url) ? (
                <a href={row.url} rel="noreferrer">
                  <Button size="sm" className="gap-1.5"><ExternalLink className="h-3.5 w-3.5" />Open</Button>
                </a>
              ) : <span className="text-sm text-destructive">Link unavailable</span>,
            },
          ]}
          data={ebooks}
          emptyMessage="No e-books found"
        />
      )}
    </div>
  );
};

/* ── Student: Branch Availability ── */
export const BranchAvailability = () => {
  const { data: branches = [], isLoading } = useQuery({
    queryKey: ["branch-stats"],
    queryFn: getBranchStats,
  });

  return (
    <div className="animate-fade-in">
      <PageHeader title="Branch Availability" description="Check book availability by branch" />
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : branches.length === 0 ? (
        <div className="bg-card rounded-xl p-12 border border-border/50 text-center">
          <Building2 className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">No branches configured yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(branches as any[]).map((branch: any) => (
            <div key={branch.id} className="bg-card rounded-xl p-5 border border-border/50 card-shadow">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Building2 className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-card-foreground">{branch.name}</h3>
                  <p className="text-xs text-muted-foreground">{branch.location || "—"}</p>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Books</span>
                  <span className="font-medium">{branch.total}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Available</span>
                  <span className="font-medium text-green-600">{branch.available}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Issued</span>
                  <span className="font-medium">{branch.issued}</span>
                </div>
                {branch.total > 0 && (
                  <>
                    <div className="w-full h-2 bg-muted rounded-full mt-2">
                      <div className="h-2 bg-primary rounded-full"
                        style={{ width: `${(branch.available / branch.total) * 100}%` }} />
                    </div>
                    <p className="text-xs text-muted-foreground text-right">
                      {Math.round((branch.available / branch.total) * 100)}% available
                    </p>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ── Student: Browse Papers ── */
export const BrowsePapers = () => {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const { studentData } = useAuth();
  const branchId = studentData?.branch_id ?? null;

  const { data: papers = [], isLoading } = useQuery({
    queryKey: ["papers", branchId],
    queryFn: () => getPapers(branchId != null ? { branch_id: branchId } : undefined),
  });
  const filteredPapers = papers.filter((paper: any) => {
    const matchesSearch = `${paper.subject_name || ""} ${paper.subject_code || ""}`.toLowerCase().includes(search.trim().toLowerCase());
    return matchesSearch && Object.entries(filters).every(([field, values]) => values.length === 0 || values.includes(String(paper[field] ?? "")));
  });

  return (
    <div className="animate-fade-in">
      <PageHeader title="Browse Papers" description="Find papers using subject, department, semester, exam and year filters" />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search by subject name or code..." className="pl-9"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>
      <PaperFilterBar papers={papers} filters={filters} setFilters={setFilters}/>
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Subject", accessor: "subject_name" },
            { header: "Code", accessor: (row: any) => row.subject_code || "—" },
            { header: "Dept", accessor: (row: any) => row.department || "—" },
            { header: "Sem", accessor: (row: any) => row.semester || "—" },
            { header: "Exam", accessor: (row: any) => row.exam_type || "—" },
            { header: "Year", accessor: (row: any) => row.academic_year || "—" },
            {
              header: "Action",
              accessor: (row: any) => row.file_url ? (
                <Button variant="ghost" size="sm" onClick={() => window.open(row.file_url, "_blank")}>
                  <Eye className="h-3.5 w-3.5 mr-1" /> Preview
                </Button>
              ) : <span className="text-muted-foreground text-xs">No file</span>,
            },
          ]}
          data={filteredPapers}
          emptyMessage="No papers found"
        />
      )}
    </div>
  );
};

/* ── Student: Download Papers ── */
export const DownloadPapers = () => {
  const queryClient = useQueryClient();
  const { studentData } = useAuth();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const branchId = studentData?.branch_id ?? null;

  const { data: papers = [], isLoading } = useQuery({
    queryKey: ["papers", branchId],
    queryFn: () => getPapers(branchId != null ? { branch_id: branchId } : undefined),
  });

  const handleDownload = async (paper: any) => {
    if (!paper.file_url) { toast.error("No file available"); return; }
    window.open(paper.file_url, "_blank");
    await incrementDownload(paper.id);
    queryClient.invalidateQueries({ queryKey: ["papers"] });
  };
  const filteredPapers = papers.filter((paper: any) => {
    const matchesSearch = [paper.subject_name, paper.subject_code, paper.department, paper.semester, paper.exam_type, paper.academic_year].some(value => String(value ?? "").toLowerCase().includes(search.trim().toLowerCase()));
    return matchesSearch && Object.entries(filters).every(([field, values]) => values.length === 0 || values.includes(String(paper[field] ?? "")));
  });

  return (
    <div className="animate-fade-in">
      <PageHeader title="Download Papers" description="Filter papers by subject, department, semester, exam and year" />
      <div className="mb-6 max-w-md"><Input aria-label="Search question papers" placeholder="Search by subject, code, department or year" value={search} onChange={event => setSearch(event.target.value)} /></div>
      <PaperFilterBar papers={papers} filters={filters} setFilters={setFilters}/>
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : filteredPapers.length === 0 ? (
        <div className="bg-card rounded-xl p-12 border border-border/50 text-center">
          <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">{papers.length ? "No question papers match your search." : "No question papers uploaded yet."}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPapers.map((paper: any) => (
            <div key={paper.id} className="bg-card rounded-xl p-5 border border-border/50 card-shadow hover:shadow-md transition-shadow">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <FileText className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-card-foreground text-sm">{paper.subject_name}</h3>
                  <p className="text-xs text-muted-foreground">{paper.subject_code || "—"} • Sem {paper.semester || "—"}</p>
                  <p className="text-xs text-muted-foreground">{paper.exam_type || "—"} • {paper.academic_year || "—"}</p>
                  <div className="flex items-center gap-2 mt-2">
                    {paper.department && <Badge variant="secondary">{paper.department}</Badge>}
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Download className="h-3 w-3" /> {paper.downloads}
                    </span>
                  </div>
                </div>
              </div>
              <Button
                variant="outline" className="w-full mt-3" size="sm"
                onClick={() => handleDownload(paper)}
                disabled={!paper.file_url}
              >
                <Download className="h-3.5 w-3.5 mr-1" />
                {paper.file_url ? "Download PDF" : "No File"}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ── Student: My Visits ── */
export const MyVisits = () => {
  const { userId } = useAuth();
  const { data: myLogs = [], isLoading } = useQuery({
    queryKey: ["student-logs", userId],
    queryFn: () => getStudentAttendanceLogs(userId),
    enabled: !!userId,
  });

  const thisMonth = new Date().toISOString().slice(0, 7);
  const thisMonthCount = myLogs.filter((l: any) => l.log_date.startsWith(thisMonth)).length;

  return (
    <div className="animate-fade-in">
      <PageHeader title="My Visits" description="Your library visit records" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <StatsCard title="Total Visits" value={myLogs.length} icon={CalendarDays} color="primary" />
        <StatsCard title="This Month" value={thisMonthCount} icon={Clock} color="info" />
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Date", accessor: (row: any) => fmtDate(row.log_date) },
            { header: "Entry Time", accessor: "login_time" },
            { header: "Exit Time", accessor: (row: any) => row.logout_time || <Badge variant="warning">In Library</Badge> },
            {
              header: "Duration",
              accessor: (row: any) => {
                if (!row.logout_time) return "Ongoing";
                const [eh, em] = row.login_time.split(":").map(Number);
                const [xh, xm] = row.logout_time.split(":").map(Number);
                const mins = (xh * 60 + xm) - (eh * 60 + em);
                return mins > 0 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : "< 1m";
              },
            },
          ]}
          data={myLogs}
          emptyMessage="No visit records found"
        />
      )}
    </div>
  );
};

/* ── Student: Attendance History ── */
export const AttendanceHistory = () => {
  const { userId } = useAuth();
  const { data: myLogs = [] } = useQuery({
    queryKey: ["student-logs", userId],
    queryFn: () => getStudentAttendanceLogs(userId),
    enabled: !!userId,
  });

  const totalMinutes = myLogs.reduce((acc: number, l: any) => {
    if (!l.logout_time) return acc;
    const [eh, em] = l.login_time.split(":").map(Number);
    const [xh, xm] = l.logout_time.split(":").map(Number);
    return acc + (xh * 60 + xm) - (eh * 60 + em);
  }, 0);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Attendance History" description="Your complete library attendance record" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <StatsCard title="Total Visits" value={myLogs.length} icon={History} color="primary" />
        <StatsCard title="Total Hours" value={`${Math.floor(totalMinutes / 60)}h`} icon={Clock} color="info" />
        <StatsCard title="Avg Per Visit" value={`${Math.round(totalMinutes / Math.max(myLogs.length, 1))}m`} icon={TrendingUp} color="success" />
      </div>
      <DataTable
        columns={[
          { header: "Date", accessor: (row: any) => fmtDate(row.log_date) },
          { header: "Entry", accessor: "login_time" },
          { header: "Exit", accessor: (row: any) => row.logout_time || "—" },
          {
            header: "Duration",
            accessor: (row: any) => {
              if (!row.logout_time) return "Ongoing";
              const [eh, em] = row.login_time.split(":").map(Number);
              const [xh, xm] = row.logout_time.split(":").map(Number);
              const mins = (xh * 60 + xm) - (eh * 60 + em);
              return mins > 0 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : "< 1m";
            },
          },
        ]}
        data={myLogs}
      />
    </div>
  );
};

/* ── Student: Profile ── */
export const StudentProfile = () => {
  const { userId, userName, studentData, role, facultyData } = useAuth();
  const isFaculty = role === "faculty";
  const { data: myBooks = [] } = useQuery({
    queryKey: ["student-issued", userId],
    queryFn: () => getIssuedBooks(userId),
    enabled: !!userId,
  });
  const { data: myLogs = [] } = useQuery({
    queryKey: ["student-logs", userId],
    queryFn: () => getStudentAttendanceLogs(userId),
    enabled: !!userId,
  });

  const initials = userName.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="animate-fade-in">
      <PageHeader title="Profile" description="Your library account information" />
      <div className="max-w-2xl space-y-6">
        <div className="bg-card rounded-xl p-6 border border-border/50 card-shadow">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
              <span className="text-xl font-bold text-primary">{initials}</span>
            </div>
            <div>
              <h2 className="text-xl font-bold text-card-foreground">{userName}</h2>
              <p className="text-sm text-muted-foreground">{userId}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-muted-foreground text-xs">Full Name</Label>
              <p className="text-sm font-medium">{userName}</p>
            </div>
            <div>
              <Label className="text-muted-foreground text-xs">{isFaculty ? "Faculty Number" : "Roll Number"}</Label>
              <p className="text-sm font-medium">{userId}</p>
            </div>
            {isFaculty && facultyData?.designation && (
              <div>
                <Label className="text-muted-foreground text-xs">Designation</Label>
                <p className="text-sm font-medium">{facultyData.designation}</p>
              </div>
            )}
            {!isFaculty && studentData?.program_id && (
              <div>
                <Label className="text-muted-foreground text-xs">Year</Label>
                <p className="text-sm font-medium">{studentData.year ? `Year ${studentData.year}` : "—"}</p>
              </div>
            )}
          </div>
        </div>
        <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow">
          <h3 className="text-sm font-semibold text-card-foreground mb-3">Library Summary</h3>
          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-primary">{myBooks.length}</p>
              <p className="text-xs text-muted-foreground">Books Issued</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-primary">{myLogs.length}</p>
              <p className="text-xs text-muted-foreground">Total Visits</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

