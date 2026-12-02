import React, { useState, useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getIssueByAccession, returnBook, getIssuedBooks } from "@/lib/services/issues";
import { getSettings } from "@/lib/services/settings";
import { toast } from "sonner";
import { Loader2, CheckCircle, AlertTriangle, BookOpen, Pencil } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { DataTable } from "@/components/DataTable";
import { fmtDate, getLocalISODate } from "@/lib/utils";

const ReturnBook = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);
  const queryClient = useQueryClient();
  const [accessionNo, setAccessionNo] = useState("");
  const [lookupAccession, setLookupAccession] = useState<string | null>(null);
  const [userNo, setUserNo] = useState("");
  const [lookupUserNo, setLookupUserNo] = useState<string | null>(null);
  const [editingFine, setEditingFine] = useState(false);
  const [customFine, setCustomFine] = useState<string>("");

  const returnDate = getLocalISODate();

  // Fetch settings for dynamic fine_per_day
  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const finePerDay = settings?.fine_per_day ? Number(settings.fine_per_day) : 5;

  // Active issued books for this branch
  const { data: activeIssues = [], isLoading: loadingActive } = useQuery({
    queryKey: ["issued-books-active", branchId],
    queryFn: () => getIssuedBooks(undefined, branchId),
  });

  const { data: userIssues = [], isFetching: loadingUserIssues, error: userIssuesError } = useQuery({
    queryKey: ["return-user-lookup", lookupUserNo, branchId],
    queryFn: () => getIssuedBooks(lookupUserNo!, branchId),
    enabled: !!lookupUserNo,
    retry: false,
  });

  // Lookup specific issue
  const { data: issueRecord, isFetching, error } = useQuery({
    queryKey: ["return-lookup", lookupAccession, branchId],
    queryFn: () => getIssueByAccession(lookupAccession!, branchId),
    enabled: !!lookupAccession,
    retry: false,
  });

  // Calculate fine dynamically from settings — fine starts from the day AFTER due date
  const calculatedFine = issueRecord ? (() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [y, m, d] = issueRecord.due_date.split('-').map(Number);
    const due = new Date(y, m - 1, d);
    const diff = Math.round((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff * finePerDay : 0;
  })() : 0;

  // The fine to display and use — custom override or calculated
  const displayFine = editingFine ? Number(customFine) || 0 : calculatedFine;

  // Reset fine editing state when a new record is loaded
  useEffect(() => {
    if (issueRecord) {
      setEditingFine(false);
      setCustomFine(String(calculatedFine));
    }
  }, [issueRecord, calculatedFine]);

  const returnMutation = useMutation({
    mutationFn: () => {
      const fineToCharge = editingFine ? Number(customFine) || 0 : undefined;
      return returnBook(lookupAccession!, branchId, fineToCharge);
    },
    onSuccess: (data) => {
      toast.success(
        `Book returned successfully!${data.fine > 0 ? ` Fine collected: ₹${data.fine}` : ""}`
      );
      setAccessionNo("");
      setLookupAccession(null);
      setEditingFine(false);
      setCustomFine("");
      queryClient.invalidateQueries({ queryKey: ["issued-books"] });
      queryClient.invalidateQueries({ queryKey: ["issued-books-active"] });
      queryClient.invalidateQueries({ queryKey: ["returned-books"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-stats"] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to return book"),
  });

  const returnAllMutation = useMutation({
    mutationFn: () => Promise.all(userIssues.map((issue: any) => returnBook(issue.accession_number, branchId))),
    onSuccess: (results) => {
      toast.success(`${results.length} book${results.length === 1 ? "" : "s"} returned for ${lookupUserNo}`);
      setUserNo(""); setLookupUserNo(null);
      queryClient.invalidateQueries({ queryKey: ["issued-books-active"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-stats"] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to return books"),
  });

  const overdueColumns = [
    { header: "Accession No.", accessor: (row: any) => row.accession_number },
    { header: "Title", accessor: (row: any) => row.book_copies?.title || "—" },
    { header: "Issued To", accessor: (row: any) => row.users?.user_name || row.user_id },
    { header: "Issue Date", accessor: (row: any) => fmtDate(row.issue_date) },
    {
      header: "Due Date",
      accessor: (row: any) => {
        const isOverdue = new Date(row.due_date) < new Date();
        return (
          <span className={isOverdue ? "text-red-500 font-semibold" : ""}>
            {fmtDate(row.due_date)}{isOverdue ? " ⚠ Overdue" : ""}
          </span>
        );
      },
    },
    {
      header: "Action",
      accessor: (row: any) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setAccessionNo(row.accession_number);
            setLookupAccession(row.accession_number);
            document.getElementById('main-scroll-container')?.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          Return
        </Button>
      ),
    },
  ];

  return (
    <div className="animate-fade-in">
      <PageHeader title="Return Book" description="Process book return and calculate fines" />
      <div className="space-y-6">

        {/* Lookup & Return Form */}
        <div className="max-w-2xl space-y-6">
          <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4">
            <h3 className="text-sm font-semibold text-card-foreground">Enter Accession Number</h3>
            <div className="flex gap-3">
              <div className="flex-1">
                <Label>Accession Number</Label>
                <Input
                  placeholder="e.g. 10042"
                  value={accessionNo}
                  onChange={e => setAccessionNo(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && setLookupAccession(accessionNo)}
                />
              </div>
              <Button
                onClick={() => setLookupAccession(accessionNo)}
                disabled={isFetching || !accessionNo}
                className="mt-6"
              >
                {isFetching ? <Loader2 className="w-4 h-4 animate-spin" /> : "Lookup"}
              </Button>
            </div>
            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {(error as any)?.message || "No active issue found for this accession number."}
              </div>
            )}
          </div>

          <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4">
            <h3 className="text-sm font-semibold text-card-foreground">Return All Books by Roll Number</h3>
            <div className="flex gap-3">
              <div className="flex-1"><Label>Student / Faculty ID</Label><Input placeholder="Enter roll number or faculty ID" value={userNo} onChange={event => setUserNo(event.target.value)} onKeyDown={event => event.key === "Enter" && setLookupUserNo(userNo.trim())} /></div>
              <Button className="mt-6" onClick={() => setLookupUserNo(userNo.trim())} disabled={!userNo.trim() || loadingUserIssues}>Search</Button>
            </div>
            {userIssuesError && <p className="text-sm text-destructive">No active books found for this user.</p>}
            {lookupUserNo && !loadingUserIssues && !userIssuesError && <div className="flex items-center justify-between rounded-lg bg-muted p-3 text-sm"><span><strong>{lookupUserNo}</strong> currently has <strong>{userIssues.length}</strong> active book{userIssues.length === 1 ? "" : "s"}.</span><Button size="sm" onClick={() => returnAllMutation.mutate()} disabled={userIssues.length === 0 || returnAllMutation.isPending}>{returnAllMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Return All"}</Button></div>}
          </div>

          {lookupUserNo && !loadingUserIssues && !userIssuesError && userIssues.length > 0 && <div className="space-y-4">{userIssues.map((issue: any) => {
            const due = new Date(issue.due_date); const today = new Date(); due.setHours(0, 0, 0, 0); today.setHours(0, 0, 0, 0);
            const fine = Math.max(0, Math.ceil((today.getTime() - due.getTime()) / 86400000)) * finePerDay;
            return <div key={issue.id || issue.accession_number} className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-card-foreground"><CheckCircle className="w-4 h-4 text-green-500" />Issue Record Found</div>
              <div className="bg-muted rounded-lg p-3 text-sm space-y-2">
                <p><span className="font-medium">Title:</span> {issue.book_copies?.title || issue.book_title || issue.accession_number}</p>
                <p><span className="font-medium">Author:</span> {issue.book_copies?.author || "-"}</p>
                <p><span className="font-medium">Issued To:</span> {issue.users?.user_name || issue.user_id}</p>
                <p><span className="font-medium">Issue Date:</span> {issue.issue_date}</p><p><span className="font-medium">Due Date:</span> {issue.due_date}</p><p><span className="font-medium">Return Date:</span> {returnDate}</p>
                {fine > 0 ? <p className="text-red-500 font-semibold"><AlertTriangle className="w-4 h-4 inline mr-1" />Overdue Fine: Rs. {fine}</p> : <p className="text-green-600 font-medium">✓ Returned on time — No fine</p>}
              </div>
              <Button onClick={() => { setLookupUserNo(null); setAccessionNo(issue.accession_number); setLookupAccession(issue.accession_number); }} className="w-full">Process Return</Button>
            </div>;
          })}</div>}

          {issueRecord && (
            <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-card-foreground">
                <CheckCircle className="w-4 h-4 text-green-500" />
                Issue Record Found
              </div>
              <div className="bg-muted rounded-lg p-3 text-sm space-y-2">
                <p><span className="font-medium">Title:</span> {(issueRecord as any).book_copies?.title || issueRecord.accession_number}</p>
                <p><span className="font-medium">Author:</span> {(issueRecord as any).book_copies?.author || "—"}</p>
                <p><span className="font-medium">Issued To:</span> {(issueRecord as any).users?.user_name || issueRecord.user_id}</p>
                <p><span className="font-medium">Issue Date:</span> {issueRecord.issue_date}</p>
                <p><span className="font-medium">Due Date:</span> {issueRecord.due_date}</p>
                <p><span className="font-medium">Return Date:</span> {returnDate}</p>
                {calculatedFine > 0 ? (
                  <div className="pt-1 space-y-2">
                    <div className="flex items-center gap-2 text-red-500 font-semibold">
                      <AlertTriangle className="w-4 h-4" />
                      Overdue Fine: ₹{calculatedFine}
                      <span className="text-xs text-muted-foreground font-normal">(₹{finePerDay}/day)</span>
                    </div>
                    {/* Editable Fine */}
                    <div className="flex items-center gap-2">
                      {editingFine ? (
                        <div className="flex items-center gap-2">
                          <Label className="text-xs whitespace-nowrap">Fine Amount (₹):</Label>
                          <Input
                            type="number"
                            min="0"
                            value={customFine}
                            onChange={e => setCustomFine(e.target.value)}
                            className="w-28 h-8 text-sm"
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-xs h-8"
                            onClick={() => {
                              setEditingFine(false);
                              setCustomFine(String(calculatedFine));
                            }}
                          >
                            Reset
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs h-7 gap-1 text-muted-foreground"
                          onClick={() => {
                            setEditingFine(true);
                            setCustomFine(String(calculatedFine));
                          }}
                        >
                          <Pencil className="w-3 h-3" />
                          Edit Fine Amount
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-green-600 font-medium pt-1">✓ Returned on time — No fine</p>
                )}
              </div>
              <Button
                onClick={() => returnMutation.mutate()}
                className="w-full"
                disabled={returnMutation.isPending}
              >
                {returnMutation.isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin mr-2" />Processing...</>
                ) : `Process Return${displayFine > 0 ? ` (Fine: ₹${displayFine})` : ""}`}
              </Button>
            </div>
          )}
        </div>

        {/* Active Issued Books Table */}
        <div className="bg-card rounded-xl border border-border/50 card-shadow">
          <div className="flex items-center gap-2 p-5 border-b border-border/50">
            <BookOpen className="w-4 h-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold">
              Active Issues — Books Pending Return
              <span className="ml-2 text-muted-foreground font-normal">({activeIssues.length} total)</span>
            </h3>
          </div>
          {loadingActive ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : activeIssues.length === 0 ? (
            <div className="py-10 text-center text-muted-foreground text-sm">
              No books currently issued.
            </div>
          ) : (
            <div className="p-4">
              <DataTable columns={overdueColumns} data={activeIssues} />
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default ReturnBook;
