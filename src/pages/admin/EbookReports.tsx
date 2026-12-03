import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { DataTable } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { getEbooks } from "@/lib/services/ebooks";
import { exportToCSV } from "@/lib/utils";

type Source = "purchased" | "donated";

export default function EbookReports() {
  const { adminBranch, isSuperAdmin } = useAuth();
  const campusId = isSuperAdmin ? undefined : adminBranch?.branch_id;
  const [source, setSource] = useState<Source>("purchased");
  const [vendor, setVendor] = useState("");
  const [billNo, setBillNo] = useState("");
  const [donor, setDonor] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [minCost, setMinCost] = useState("");
  const [maxCost, setMaxCost] = useState("");
  const { data: records = [], isLoading } = useQuery({
    queryKey: ["ebooks-report", campusId],
    queryFn: () => getEbooks({ branchId: campusId }),
  });
  // Non-super-admins only see records explicitly assigned to their campus.
  const campusRecords = records.filter(row => isSuperAdmin || row.branch_id === campusId);
  const matchingRows = useMemo(() => campusRecords.filter(row => {
    const date = source === "purchased" ? row.bill_date : row.donated_date;
    return row.source === source &&
      (!vendor || row.vendor_name?.toLowerCase().includes(vendor.toLowerCase())) &&
      (!billNo || row.bill_no?.toLowerCase().includes(billNo.toLowerCase())) &&
      (!donor || row.donated_by?.toLowerCase().includes(donor.toLowerCase())) &&
      (!from || Boolean(date && date >= from)) && (!to || Boolean(date && date <= to)) &&
      (minCost === "" || Number(row.cost ?? 0) >= Number(minCost)) &&
      (maxCost === "" || Number(row.cost ?? 0) <= Number(maxCost));
  }), [campusRecords, source, vendor, billNo, donor, from, to, minCost, maxCost]);
  const download = () => exportToCSV(matchingRows.map(row => ({
    Title: row.subject_name, Author: row.author || row.book_name, "Academic Year": row.academic_year,
    Source: row.source, "Vendor Name": row.vendor_name, "Bill Number": row.bill_no, "Bill Date": row.bill_date,
    "Donated By": row.donated_by, Email: row.donor_email, Phone: row.donor_phone, "Donated Date": row.donated_date, Cost: row.cost,
  })), `ebooks-${source}-report.csv`);
  const columns = source === "purchased"
    ? [{ header: "Title", accessor: "subject_name" }, { header: "Author", accessor: (row: any) => row.author || row.book_name || "—" }, { header: "Vendor", accessor: (row: any) => row.vendor_name || "—" }, { header: "Bill No.", accessor: (row: any) => row.bill_no || "—" }, { header: "Bill Date", accessor: (row: any) => row.bill_date || "—" }, { header: "Cost", accessor: (row: any) => row.cost ?? "—" }]
    : [{ header: "Title", accessor: "subject_name" }, { header: "Author", accessor: (row: any) => row.author || row.book_name || "—" }, { header: "Donated By", accessor: (row: any) => row.donated_by || "—" }, { header: "Email", accessor: (row: any) => row.donor_email || "—" }, { header: "Phone", accessor: (row: any) => row.donor_phone || "—" }, { header: "Donated Date", accessor: (row: any) => row.donated_date || "—" }, { header: "Cost", accessor: (row: any) => row.cost ?? "—" }];
  return <div className="animate-fade-in"><PageHeader title="E-Book Reports" description="Filter and download purchased or donated e-book records" />
    <div role="tablist" className="mb-5 inline-flex rounded-lg border bg-muted/60 p-1">
      {(["purchased", "donated"] as Source[]).map(tab => <button key={tab} role="tab" aria-selected={source === tab} className={`rounded-md px-4 py-2 text-sm font-medium capitalize ${source === tab ? "bg-background text-primary shadow-sm" : "text-muted-foreground"}`} onClick={() => setSource(tab)}>{tab}</button>)}
    </div>
    <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
      {source === "purchased" ? <><div><Label>Vendor name</Label><Input value={vendor} onChange={e => setVendor(e.target.value)} placeholder="Any vendor"/></div><div><Label>Bill number</Label><Input value={billNo} onChange={e => setBillNo(e.target.value)} placeholder="Any bill"/></div></> : <div><Label>Donated by</Label><Input value={donor} onChange={e => setDonor(e.target.value)} placeholder="Any donor"/></div>}
      <div><Label>From date</Label><Input type="date" value={from} onChange={e => setFrom(e.target.value)}/></div><div><Label>To date</Label><Input type="date" value={to} onChange={e => setTo(e.target.value)}/></div>
      <div><Label>Minimum cost</Label><Input type="number" min="0" value={minCost} onChange={e => setMinCost(e.target.value)} className="w-32"/></div><div><Label>Maximum cost</Label><Input type="number" min="0" value={maxCost} onChange={e => setMaxCost(e.target.value)} className="w-32"/></div>
      <Button onClick={download} disabled={isLoading || matchingRows.length === 0}><Download className="mr-2 h-4 w-4"/>Download CSV</Button>
    </div>
    {isLoading ? <div className="py-12 text-center text-muted-foreground">Loading e-book records…</div> : <DataTable columns={columns as any} data={matchingRows} emptyMessage={`No ${source} e-book records match these filters`}/>}
  </div>;
}
