import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Loader2, Plus, Trash2, Pencil } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addEbook, deleteEbook, getEbooks, isValidEbookUrl, updateEbook } from "@/lib/services/ebooks";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { bulkAddEbooks } from "@/lib/services/ebooks";

export default function ManageEbooks() {
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState("");
  const [bookName, setBookName] = useState("");
  const [url, setUrl] = useState("");
  const { adminBranch, isSuperAdmin } = useAuth();
  const [author, setAuthor] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [source, setSource] = useState<"purchased" | "donated">("purchased");
  const [vendor, setVendor] = useState(""); const [billNo, setBillNo] = useState(""); const [billDate, setBillDate] = useState("");
  const [donatedBy, setDonatedBy] = useState(""); const [donorEmail, setDonorEmail] = useState(""); const [donorPhone, setDonorPhone] = useState(""); const [donatedDate, setDonatedDate] = useState(""); const [cost, setCost] = useState("");
  const [editing, setEditing] = useState<any>(null);
  const [isImporting, setIsImporting] = useState(false);

  const { data: ebooks = [], isLoading } = useQuery<any[]>({
    queryKey: ["ebooks"],
    queryFn: () => getEbooks({ branchId: isSuperAdmin ? undefined : adminBranch?.branch_id }),
  });

  const addMutation = useMutation({
    mutationFn: () => {
      const record = {
      subject_name: subject.trim(),
      book_name: author.trim(),
      url: url.trim(),
      author: author.trim() || null, academic_year: academicYear.trim() || null, source,
      vendor_name: source === "purchased" ? vendor.trim() || null : null,
      bill_no: source === "purchased" ? billNo.trim() || null : null,
      bill_date: source === "purchased" ? billDate || null : null,
      donated_by: source === "donated" ? donatedBy.trim() || null : null,
      donor_email: source === "donated" ? donorEmail.trim() || null : null,
      donor_phone: source === "donated" ? donorPhone.trim() || null : null,
      donated_date: source === "donated" ? donatedDate || null : null,
      cost: cost ? Number(cost) : null, branch_id: isSuperAdmin ? null : adminBranch?.branch_id ?? null,
      };
      return editing ? updateEbook(editing.id, record) : addEbook(record);
    },
    onSuccess: () => {
      toast.success("E-book added");
      setSubject("");
      setBookName("");
      setUrl("");
      setAuthor(""); setAcademicYear(""); setVendor(""); setBillNo(""); setBillDate(""); setDonatedBy(""); setDonorEmail(""); setDonorPhone(""); setDonatedDate(""); setCost(""); setEditing(null);
      queryClient.invalidateQueries({ queryKey: ["ebooks"] });
    },
    onError: (error: any) => toast.error(error.message || "Could not add e-book"),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteEbook,
    onSuccess: () => {
      toast.success("E-book removed");
      queryClient.invalidateQueries({ queryKey: ["ebooks"] });
    },
    onError: (error: any) => toast.error(error.message || "Could not remove e-book"),
  });

  function handleAdd() {
    if (!subject.trim() || !author.trim() || !url.trim()) {
      toast.error("Title, author, and URL are required.");
      return;
    }
    if (!isValidEbookUrl(url.trim())) {
      toast.error("Enter a valid http:// or https:// URL.");
      return;
    }
    addMutation.mutate();
  }

  async function handleExcelUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const sourceRows = XLSX.utils.sheet_to_json<Record<string, any>>(workbook.Sheets[workbook.SheetNames[0]]);
      const records = sourceRows.map(row => {
        const values = Object.fromEntries(Object.entries(row).map(([key, value]) => [key.trim().toLowerCase(), value]));
        const get = (...keys: string[]) => keys.map(key => values[key.toLowerCase()]).find(value => value != null && String(value).trim() !== "");
        const date = (value: any) => value instanceof Date ? value.toISOString().slice(0, 10) : value ? String(value).slice(0, 10) : null;
        const sourceValue = String(get("source") || "purchased").toLowerCase() === "donated" ? "donated" as const : "purchased" as const;
        const authorValue = String(get("author") || "").trim();
        return { subject_name: String(get("title") || "").trim(), book_name: authorValue, author: authorValue || null, url: String(get("url") || "").trim(), academic_year: String(get("academic year") || "").trim() || null, source: sourceValue, vendor_name: String(get("vendor name", "vendor") || "").trim() || null, bill_no: String(get("bill number", "bill no") || "").trim() || null, bill_date: date(get("bill date")), donated_by: String(get("donated by") || "").trim() || null, donor_email: String(get("email") || "").trim() || null, donor_phone: String(get("phone number", "phone") || "").trim() || null, donated_date: date(get("donated date")), cost: Number(get("cost")) || null, branch_id: isSuperAdmin ? null : adminBranch?.branch_id ?? null };
      }).filter(row => row.subject_name && row.author && isValidEbookUrl(row.url));
      if (!records.length) { toast.error("No valid rows. Required headers: Title, Author, URL."); return; }
      await bulkAddEbooks(records);
      toast.success(`${records.length} e-books imported`);
      queryClient.invalidateQueries({ queryKey: ["ebooks"] });
    } catch (error: any) { toast.error(error.message || "Excel import failed"); }
    finally { setIsImporting(false); event.target.value = ""; }
  }

  function downloadTemplate() {
    const headers = ["Title", "Author", "URL", "Academic Year", "Source", "Vendor Name", "Bill Number", "Bill Date", "Donated By", "Email", "Phone Number", "Donated Date", "Cost"];
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ["Example title", "Author name", "https://example.com", "2025-2026", "purchased", "Vendor", "INV-001", "2025-04-01", "", "", "", "", 500]]);
    const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, "Ebooks"); XLSX.writeFile(workbook, "ebooks-template.xlsx");
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader title="E-Books" description="Add and manage e-book acquisition and donation records" />

      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 xl:items-end">
            <div>
              <Label htmlFor="ebook-subject">Title</Label>
              <Input id="ebook-subject" className="mt-1" placeholder="E-book title" value={subject} onChange={e => setSubject(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ebook-name">Author</Label>
              <Input id="ebook-name" className="mt-1" placeholder="Author name" value={author} onChange={e => setAuthor(e.target.value)} />
            </div>
            <div><Label>Academic Year</Label><Input className="mt-1" value={academicYear} onChange={e => setAcademicYear(e.target.value)} placeholder="2025-2026"/></div>
            <div><Label>Source</Label><Select value={source} onValueChange={value => setSource(value as "purchased" | "donated")}><SelectTrigger className="mt-1"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="purchased">Purchased</SelectItem><SelectItem value="donated">Donated</SelectItem></SelectContent></Select></div>
            {source === "purchased" ? <><div><Label>Vendor Name</Label><Input value={vendor} onChange={e => setVendor(e.target.value)}/></div><div><Label>Bill Number</Label><Input value={billNo} onChange={e => setBillNo(e.target.value)}/></div><div><Label>Bill Date</Label><Input type="date" value={billDate} onChange={e => setBillDate(e.target.value)}/></div></> : <><div><Label>Donated By</Label><Input value={donatedBy} onChange={e => setDonatedBy(e.target.value)}/></div><div><Label>Email</Label><Input type="email" value={donorEmail} onChange={e => setDonorEmail(e.target.value)}/></div><div><Label>Phone Number</Label><Input value={donorPhone} onChange={e => setDonorPhone(e.target.value)}/></div><div><Label>Donated Date</Label><Input type="date" value={donatedDate} onChange={e => setDonatedDate(e.target.value)}/></div></>}
            <div><Label>Cost</Label><Input type="number" min="0" step="0.01" value={cost} onChange={e => setCost(e.target.value)}/></div>
            <div><Label>E-Book URL</Label><Input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com/book"/></div>
            <Button onClick={handleAdd} disabled={addMutation.isPending} className="gap-2">
              {addMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {editing ? "Update E-Book" : "Add E-Book"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card><CardContent className="space-y-2 pt-5"><Label htmlFor="ebook-bulk-file">Bulk upload from Excel</Label><p className="text-sm text-muted-foreground">Headers: Title, Author, URL, Academic Year, Source, Vendor Name, Bill Number, Bill Date, Donated By, Email, Phone Number, Donated Date, Cost.</p><Button variant="outline" onClick={downloadTemplate}>Download Excel template</Button><Input id="ebook-bulk-file" type="file" accept=".xlsx,.xls" disabled={isImporting} onChange={handleExcelUpload}/>{isImporting && <p className="text-sm text-muted-foreground">Importing…</p>}</CardContent></Card>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : (
        <DataTable
          columns={[
            { header: "Title", accessor: "subject_name" },
            { header: "Author", accessor: (row: any) => row.author || row.book_name || "—" },
            { header: "Academic Year", accessor: (row: any) => row.academic_year || "—" },
            { header: "Source", accessor: (row: any) => row.source || "—" },
            {
              header: "Edit",
              accessor: (row: any) => <Button variant="ghost" size="sm" onClick={() => { setEditing(row); setSubject(row.subject_name || ""); setAuthor(row.author || row.book_name || ""); setAcademicYear(row.academic_year || ""); setSource(row.source || "purchased"); setVendor(row.vendor_name || ""); setBillNo(row.bill_no || ""); setBillDate(row.bill_date || ""); setDonatedBy(row.donated_by || ""); setDonorEmail(row.donor_email || ""); setDonorPhone(row.donor_phone || ""); setDonatedDate(row.donated_date || ""); setCost(row.cost?.toString() || ""); setUrl(row.url || ""); }}><Pencil className="h-4 w-4"/></Button>,
            },
            {
              header: "Link",
              accessor: (row: any) => isValidEbookUrl(row.url) ? (
                <a href={row.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                  Open link <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : "Invalid URL",
            },
            {
              header: "Action",
              accessor: (row: any) => (
                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => deleteMutation.mutate(row.id)} disabled={deleteMutation.isPending}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ),
            },
          ]}
          data={ebooks}
          emptyMessage="No e-books added yet"
        />
      )}
    </div>
  );
}
