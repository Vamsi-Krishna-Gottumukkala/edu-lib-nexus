import React from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Clock, AlertTriangle, XCircle, FileText, Users, BookCopy } from "lucide-react";
import { StatsCard } from "@/components/StatsCard";
import { PageHeader } from "@/components/PageHeader";
import { useAuth } from "@/contexts/AuthContext";
import { getInventoryStats } from "@/lib/services/books";
import { getTodayCount, getAttendanceLogs, getAttendanceStats } from "@/lib/services/attendance";
import { getIssuedBooks, getReturnedBooks } from "@/lib/services/issues";
import { getPapers } from "@/lib/services/papers";
import { fmtDate } from "@/lib/utils";
import { AdminSectionCards } from "@/components/AdminSectionCards";
import {
  Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell,
} from "recharts";

const COLORS = [
  "hsl(217, 91%, 50%)", "hsl(142, 71%, 45%)", "hsl(38, 92%, 50%)",
  "hsl(0, 72%, 51%)", "hsl(199, 89%, 48%)",
];

const AdminDashboard = () => {
  const { adminBranch, isSuperAdmin } = useAuth();
  const branchId = isSuperAdmin ? null : (adminBranch?.branch_id ?? null);

  const { data: stats } = useQuery({
    queryKey: ["inventory-stats", branchId],
    queryFn:  () => getInventoryStats(branchId),
  });
  const { data: todayCount = 0 } = useQuery({
    queryKey: ["today-count", branchId],
    queryFn:  () => getTodayCount(branchId),
  });
  const { data: issuedBooks = [] } = useQuery({
    queryKey: ["issued-books", branchId],
    queryFn:  () => getIssuedBooks(undefined, branchId),
  });
  const { data: returnedBooks = [] } = useQuery({
    queryKey: ["returned-books", branchId],
    queryFn:  () => getReturnedBooks(10, branchId),
  });
  const { data: papers = [] } = useQuery({
    queryKey: ["papers", branchId],
    queryFn:  () => getPapers(branchId != null ? { branch_id: branchId } : undefined),
  });
  const { data: attendanceStats = [] } = useQuery({
    queryKey: ["attendance-stats", branchId],
    queryFn:  () => getAttendanceStats(branchId),
  });
  const { data: recentLogs = [] } = useQuery({
    queryKey: ["recent-logs", branchId],
    queryFn:  () => getAttendanceLogs(undefined, branchId),
  });

  // Build recent activity feed
  const recentActivity = [
    ...issuedBooks.slice(0, 3).map((issue: any) => ({
      action: "Book Issued",
      detail: `${issue.book_copies?.title || issue.accession_number} → ${issue.users?.user_name || issue.user_id}`,
      time: fmtDate(issue.issue_date || issue.created_at),
      type: "issue",
    })),
    ...returnedBooks.slice(0, 2).map((r: any) => ({
      action: "Book Returned",
      detail: `${r.book_copies?.title || r.accession_number} → ${r.users?.user_name || r.user_id}`,
      time: fmtDate(r.return_date),
      type: "return",
    })),
    ...recentLogs.slice(0, 3).map((log: any) => {
      const timeStr = log.login_time ? log.login_time.slice(0, 5).replace(':', '-') : "";
      return {
        action: log.logout_time ? "Student Exit" : "Student Entry",
        detail: `${log.users?.user_name || log.user_id}`,
        time: `${timeStr} ${fmtDate(log.log_date)}`,
        type: "entry",
      };
    }),
  ].slice(0, 8);

  // Group attendance for chart (last 7 entries)
  const chartData = attendanceStats.slice(-7);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Admin Dashboard" description="Library management overview and analytics" />

      <section className="mb-10 rounded-3xl border border-primary/10 bg-gradient-to-br from-primary/[0.06] via-card to-accent/20 p-4 sm:p-6 lg:p-7 shadow-sm">
        <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Workspace</p><h2 className="mt-1 text-lg font-semibold">Library sections</h2></div>
          <p className="text-sm text-muted-foreground">Choose a section to manage</p>
        </div>
        <AdminSectionCards />
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4 mb-8">
        <StatsCard title="Total Books" value={stats?.total ?? 0} icon={BookOpen} color="primary" />
        <StatsCard title="Available" value={stats?.available ?? 0} icon={BookCopy} color="success" />
        <StatsCard title="Active Issues" value={stats?.issued ?? 0} icon={Clock} color="info" />
        <StatsCard title="Lost" value={stats?.lost ?? 0} icon={AlertTriangle} color="destructive" />
        <StatsCard title="Withdrawn" value={stats?.withdrawn ?? 0} icon={XCircle} color="warning" />
        <StatsCard title="Transferred" value={stats?.transferred ?? 0} icon={BookCopy} color="info" />
        <StatsCard title="Question Papers" value={papers.length} icon={FileText} color="primary" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow min-w-0">
          <h3 className="text-sm font-semibold text-card-foreground mb-4">Daily Attendance (Last 7 Days)</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(214, 20%, 90%)" />
              <XAxis dataKey="date" fontSize={11} tickFormatter={d => d.slice(5)} />
              <YAxis fontSize={12} />
              <Tooltip />
              <Bar dataKey="count" fill="hsl(217, 91%, 50%)" radius={[4, 4, 0, 0]} name="Visitors" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow min-w-0">
          <h3 className="text-sm font-semibold text-card-foreground mb-4">Book Inventory Status</h3>
          <div className="flex items-center justify-center gap-6">
            <ResponsiveContainer width="55%" height={250}>
              <PieChart>
              <Pie
                data={[
                  { name: "Available", value: stats?.available ?? 0 },
                  { name: "Issued", value: stats?.issued ?? 0 },
                  { name: "Lost", value: stats?.lost ?? 0 },
                  { name: "Withdrawn", value: stats?.withdrawn ?? 0 },
                  { name: "Transferred", value: stats?.transferred ?? 0 },
                ].filter(d => d.value > 0)}
                cx="50%"
                cy="50%"
                outerRadius={75}
                dataKey="value"
              >
                {COLORS.map((color, i) => <Cell key={i} fill={color} />)}
              </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-2 text-sm">
              {[
                ["Available", stats?.available ?? 0], ["Issued", stats?.issued ?? 0], ["Lost", stats?.lost ?? 0], ["Withdrawn", stats?.withdrawn ?? 0], ["Transferred", stats?.transferred ?? 0],
              ].map(([name, value], index) => <div key={String(name)} className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ backgroundColor: COLORS[index] }} /><span>{name}</span><span className="font-semibold">{value}</span></div>)}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-card rounded-xl p-5 border border-border/50 card-shadow">
        <h3 className="text-sm font-semibold text-card-foreground mb-4">Recent Activity</h3>
        {recentActivity.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No recent activity</p>
        ) : (
          <div className="space-y-3">
            {recentActivity.map((activity, i) => (
              <div key={i} className="flex items-center gap-3 py-2 border-b border-border/30 last:border-0">
                <div className={`w-2 h-2 rounded-full shrink-0 ${
                  activity.type === "issue" ? "bg-blue-500" :
                  activity.type === "return" ? "bg-green-500" :
                  "bg-indigo-500"
                }`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-card-foreground">{activity.action}</p>
                  <p className="text-xs text-muted-foreground truncate">{activity.detail}</p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">{activity.time}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
