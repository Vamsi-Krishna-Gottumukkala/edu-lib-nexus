import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getPrograms } from "@/lib/services/catalog";
import { addProjectOrThesis, deleteProjectOrThesis, getProjectsAndTheses, ProjectRole, ProjectThesisRecord, updateProjectOrThesis } from "@/lib/services/projects";
import { useAuth } from "@/contexts/AuthContext";
import { Edit, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

type Candidate = { roll_no: string; name: string };
type RecordType = "project" | "thesis" | "";
type Form = { record_type: RecordType; role: ProjectRole | ""; program_id: string; faculty_number: string; designation: string; person_name: string; thesis_title: string; year: string; project_name: string; guide_name: string; no_of_candidates: string; candidates: Candidate[] };
const emptyForm = (): Form => ({ record_type: "", role: "", program_id: "", faculty_number: "", designation: "", person_name: "", thesis_title: "", year: String(new Date().getFullYear()), project_name: "", guide_name: "", no_of_candidates: "", candidates: [] });

const ProjectThesis = () => {
  const { role: authRole } = useAuth();
  const isAdmin = authRole === "admin";
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Form>(emptyForm());
  const [editing, setEditing] = useState<ProjectThesisRecord | null>(null);
  const [search, setSearch] = useState("");
  const { data: records = [], isLoading } = useQuery({ queryKey: ["projects-theses"], queryFn: getProjectsAndTheses });
  const { data: programs = [] } = useQuery({ queryKey: ["programs"], queryFn: () => getPrograms(), enabled: isAdmin });
  const filteredRecords = records.filter(record => [record.programs?.degree, record.programs?.branch_name, record.programs?.branch_code, record.library_branches?.name, record.person_name, record.faculty_number, record.thesis_title, record.project_name, record.guide_name, ...(record.candidates || []).flatMap(candidate => [candidate.name, candidate.roll_no])].some(value => String(value ?? "").toLowerCase().includes(search.trim().toLowerCase())));
  const count = Number(form.no_of_candidates) || 0;

  useEffect(() => {
    setForm(current => ({ ...current, candidates: count < 1 ? [] : current.candidates.length > count ? current.candidates.slice(0, count) : current.candidates.length === 0 ? [{ roll_no: "", name: "" }] : current.candidates }));
  }, [form.no_of_candidates]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const record = { role: form.role as ProjectRole, branch_id: null, program_id: form.program_id ? Number(form.program_id) : null, faculty_number: form.role === "faculty" ? form.faculty_number : null, designation: form.role === "faculty" ? form.designation : null, person_name: form.role === "faculty" ? form.person_name : null, thesis_title: form.record_type === "thesis" ? form.thesis_title : null, year: Number(form.year), project_name: form.record_type === "project" ? form.project_name : null, guide_name: form.role === "student" ? form.guide_name : null, no_of_candidates: form.role === "student" ? count : null, candidates: form.role === "student" ? form.candidates : null };
      return editing ? updateProjectOrThesis(editing.id, record) : addProjectOrThesis(record);
    },
    onSuccess: () => { toast.success(editing ? "Record updated" : "Record added"); setForm(emptyForm()); setEditing(null); queryClient.invalidateQueries({ queryKey: ["projects-theses"] }); },
    onError: (error: any) => toast.error(error.message || "Could not save record"),
  });
  const deleteMutation = useMutation({ mutationFn: deleteProjectOrThesis, onSuccess: () => { toast.success("Record deleted"); queryClient.invalidateQueries({ queryKey: ["projects-theses"] }); }, onError: (error: any) => toast.error(error.message || "Could not delete record") });
  const update = (key: keyof Form, value: string) => setForm(current => ({ ...current, [key]: value }));
  const updateCandidate = (index: number, key: keyof Candidate, value: string) => setForm(current => ({ ...current, candidates: current.candidates.map((candidate, candidateIndex) => candidateIndex === index ? { ...candidate, [key]: value } : candidate) }));
  const editRecord = (record: ProjectThesisRecord) => { setEditing(record); setForm({ record_type: record.thesis_title ? "thesis" : "project", role: record.role, program_id: record.program_id?.toString() || "", faculty_number: record.faculty_number || "", designation: record.designation || "", person_name: record.person_name || "", thesis_title: record.thesis_title || "", year: String(record.year), project_name: record.project_name || "", guide_name: record.guide_name || "", no_of_candidates: record.no_of_candidates?.toString() || "", candidates: record.candidates || [] }); };
  const valid = Boolean(form.record_type && form.role && (form.record_type !== "project" || form.role === "student") && form.year && form.program_id && (form.record_type === "thesis" ? form.thesis_title && (form.role === "student" || (form.faculty_number && form.designation && form.person_name)) : form.project_name && form.guide_name && count >= 1 && form.candidates.length === count && form.candidates.every(candidate => candidate.roll_no && candidate.name)));

  return <div className="animate-fade-in">
    <PageHeader title="Projects & Thesis" description={isAdmin ? "Add and manage faculty theses and student projects" : "Browse projects and theses from all branches"} />
    {isAdmin && <form className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4 mb-6" onSubmit={event => { event.preventDefault(); if (!valid) { toast.error("Complete all required fields before submitting"); return; } saveMutation.mutate(); }}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div><Label>Type *</Label><Select value={form.record_type} onValueChange={value => setForm({ ...emptyForm(), record_type: value as RecordType })}><SelectTrigger><SelectValue placeholder="Select project or thesis" /></SelectTrigger><SelectContent><SelectItem value="project">Project</SelectItem><SelectItem value="thesis">Thesis</SelectItem></SelectContent></Select></div>
        {form.record_type && <div><Label>Role *</Label><Select value={form.role} onValueChange={value => setForm(current => ({ ...current, role: value as ProjectRole }))}><SelectTrigger><SelectValue placeholder="Select role" /></SelectTrigger><SelectContent>{form.record_type === "project" ? <SelectItem value="student">Student</SelectItem> : <><SelectItem value="student">Student</SelectItem><SelectItem value="faculty">Faculty</SelectItem></>}</SelectContent></Select></div>}
        {form.role && <div><Label>Program *</Label><Select value={form.program_id} onValueChange={value => update("program_id", value)}><SelectTrigger><SelectValue placeholder="Select program" /></SelectTrigger><SelectContent>{programs.map((program: any) => <SelectItem key={program.program_id} value={String(program.program_id)}>{program.degree} {program.branch_name} {program.branch_code ? `(${program.branch_code})` : ""}</SelectItem>)}</SelectContent></Select></div>}
        {form.role && <div><Label>Year *</Label><Input type="number" min="1900" max="2200" value={form.year} onChange={event => update("year", event.target.value)} /></div>}
        {form.role === "faculty" && <><div><Label>Faculty Number *</Label><Input value={form.faculty_number} onChange={event => update("faculty_number", event.target.value)} /></div><div><Label>Designation *</Label><Input value={form.designation} onChange={event => update("designation", event.target.value)} /></div><div><Label>Name *</Label><Input value={form.person_name} onChange={event => update("person_name", event.target.value)} /></div></>}
        {form.record_type === "thesis" && <div className="sm:col-span-2 lg:col-span-3"><Label>Thesis Title *</Label><Input value={form.thesis_title} onChange={event => update("thesis_title", event.target.value)} /></div>}
        {form.record_type === "project" && <><div><Label>Project Name *</Label><Input value={form.project_name} onChange={event => update("project_name", event.target.value)} /></div>{form.role === "student" && <><div><Label>Guide Name *</Label><Input value={form.guide_name} onChange={event => update("guide_name", event.target.value)} /></div><div><Label>No. of Candidates *</Label><Select value={form.no_of_candidates} onValueChange={value => update("no_of_candidates", value)}><SelectTrigger><SelectValue placeholder="1-10" /></SelectTrigger><SelectContent>{Array.from({ length: 10 }, (_, index) => <SelectItem key={index + 1} value={String(index + 1)}>{index + 1}</SelectItem>)}</SelectContent></Select></div></>}</>}
      </div>
      {form.record_type === "project" && form.role === "student" && count > 0 && <div className="space-y-2"><Label>Student Details ({form.candidates.length}/{count})</Label>{form.candidates.map((candidate, index) => <div key={index} className="flex gap-2 items-end"><div className="flex-1"><Label className="text-xs">Roll No. {index + 1}</Label><Input value={candidate.roll_no} onChange={event => updateCandidate(index, "roll_no", event.target.value)} /></div><div className="flex-1"><Label className="text-xs">Name {index + 1}</Label><Input value={candidate.name} onChange={event => updateCandidate(index, "name", event.target.value)} /></div>{index === form.candidates.length - 1 && form.candidates.length < count && <Button type="button" variant="outline" size="icon" onClick={() => setForm(current => ({ ...current, candidates: [...current.candidates, { roll_no: "", name: "" }] }))}><Plus className="w-4 h-4" /></Button>}</div>)}</div>}
      <div className="flex gap-2"><Button type="submit" disabled={!valid || saveMutation.isPending}>{saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : editing ? "Update Record" : "Submit"}</Button>{editing && <Button type="button" variant="outline" onClick={() => { setEditing(null); setForm(emptyForm()); }}>Cancel</Button>}</div>
    </form>}
    <div className="mb-4 max-w-md"><Input aria-label="Search projects and theses" placeholder="Search title, guide, program or student" value={search} onChange={event => setSearch(event.target.value)} /></div>
    {isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div> : <DataTable columns={[{ header: "Role", accessor: (row: ProjectThesisRecord) => row.thesis_title ? (row.role === "faculty" ? "Faculty Thesis" : "Student Thesis") : "Student Project" }, { header: "Program", accessor: (row: ProjectThesisRecord) => row.programs ? `${row.programs.degree} ${row.programs.branch_name}` : row.library_branches?.name || "—" }, { header: "Year", accessor: "year" }, { header: "Thesis title/Project name", accessor: (row: ProjectThesisRecord) => row.thesis_title || row.project_name }, { header: "Name/Guide", accessor: (row: ProjectThesisRecord) => row.role === "faculty" ? row.person_name : row.guide_name }, { header: "Details", accessor: (row: ProjectThesisRecord) => row.role === "faculty" ? `${row.designation || ""} ${row.faculty_number || ""}` : (row.candidates || []).map(candidate => `${candidate.name} (${candidate.roll_no})`).join(", ") }, ...(isAdmin ? [{ header: "Actions", accessor: (row: ProjectThesisRecord) => <div className="flex gap-1"><Button variant="ghost" size="sm" onClick={() => editRecord(row)}><Edit className="w-3.5 h-3.5" /></Button><Button variant="ghost" size="sm" className="text-destructive" onClick={() => deleteMutation.mutate(row.id)}><Trash2 className="w-3.5 h-3.5" /></Button></div> }] : [])]} data={filteredRecords} emptyMessage="No projects or theses match your search" />}
  </div>;
};

export default ProjectThesis;

