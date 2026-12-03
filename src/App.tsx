import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { RFIDProvider } from "@/contexts/RFIDContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { DashboardLayout } from "@/components/DashboardLayout";
import { AdminSectionPage } from "@/components/AdminSectionCards";
import Login from "@/pages/Login";
import NotFound from "./pages/NotFound.tsx";

// Admin pages
import AdminDashboard from "@/pages/admin/AdminDashboard";
import RFIDLogs from "@/pages/admin/RFIDLogs";
import RegisteredUsers from "@/pages/admin/RegisteredUsers";
import DailyAttendance from "@/pages/admin/DailyAttendance";
import QPDashboard from "@/pages/admin/QPDashboard";
import UploadPaper from "@/pages/admin/UploadPaper";
import InventoryOverview from "@/pages/admin/InventoryOverview";
import AvailableBooks from "@/pages/admin/AvailableBooks";
import AddBook from "@/pages/admin/AddBook";
import DeleteBooks from "@/pages/admin/DeleteBooks";
import ManageEbooks from "@/pages/admin/ManageEbooks";
import EbookReports from "@/pages/admin/EbookReports";
import IssueBook from "@/pages/admin/IssueBook";
import ReturnBook from "@/pages/admin/ReturnBook";
import TransferBook from "@/pages/admin/TransferBook";
import BookLookup from "@/pages/admin/BookLookup";
import LostBooks from "@/pages/admin/LostBooks";
import WithdrawBooks from "@/pages/admin/WithdrawBooks";
import BranchOverview from "@/pages/admin/BranchOverview";
import ReportIssued from "@/pages/admin/ReportIssued";
import ReportReturned from "@/pages/admin/ReportReturned";
import Guide from "@/pages/admin/Guide";
import Announcements from "@/pages/admin/Announcements";
import AttendanceReport from "@/pages/admin/AttendanceReport";
import ManageStudents from "@/pages/admin/ManageStudents";
import ManageFaculty from "@/pages/admin/ManageFaculty";
import ManageRFID from "@/pages/admin/ManageRFID";
import ManagePrograms from "@/pages/admin/ManagePrograms";
import ManageDepartments from "@/pages/admin/ManageDepartments";

// Student pages
import StudentDashboard from "@/pages/student/StudentDashboard";
import ProjectThesis from "@/pages/ProjectThesis";

// Generic pages
import {
  VisitHistory, ManagePapers, DownloadAnalytics, SubjectPopularity,
  ManageEJournals, ManageJournals, EJournalReports, JournalInventoryReport,
  AddBranch, ManageBranches, ReportLost, ReportWithdrawn, ReportTransferred, ReportGate,
  ReportVisits, UserManagement, SystemSettings,
  StudentIssuedBooks, StudentDueBooks, BrowseBooks, BrowseEbooks, BranchAvailability,
  BrowsePapers, DownloadPapers, MyVisits, AttendanceHistory, StudentProfile,
  BrowseJournals,
} from "@/pages/GenericPages";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2, // 2 min cache
      retry: 1,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <RFIDProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              {/* Public */}
              <Route path="/login" element={<Login />} />
              <Route path="/adminlogin" element={<Login />} />
              <Route path="/" element={<Navigate to="/login" replace />} />

              {/* Protected — Admin */}
              <Route
                element={
                  <ProtectedRoute requiredRole="admin">
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/section/*" element={<AdminSectionPage />} />
                <Route path="/admin/rfid-logs" element={<RFIDLogs />} />
                <Route path="/admin/registered-users" element={<RegisteredUsers />} />
                <Route path="/admin/daily-attendance" element={<DailyAttendance />} />
                <Route path="/admin/visit-history" element={<VisitHistory />} />
                <Route path="/admin/qp-dashboard" element={<QPDashboard />} />
                <Route path="/admin/upload-paper" element={<UploadPaper />} />
                <Route path="/admin/manage-papers" element={<ManagePapers />} />
                <Route path="/admin/download-analytics" element={<DownloadAnalytics />} />
                <Route path="/admin/subject-popularity" element={<SubjectPopularity />} />
                <Route path="/admin/e-journals" element={<ManageEJournals />} />
                <Route path="/admin/journals" element={<ManageJournals />} />
                <Route path="/admin/inventory" element={<InventoryOverview />} />
                <Route path="/admin/available-books" element={<AvailableBooks />} />
                <Route path="/admin/add-book" element={<AddBook />} />
                <Route path="/admin/delete-books" element={<DeleteBooks />} />
                <Route path="/admin/ebooks" element={<ManageEbooks />} />
                <Route path="/admin/report-ebooks" element={<EbookReports />} />
                <Route path="/admin/issue-book" element={<IssueBook />} />
                <Route path="/admin/return-book" element={<ReturnBook />} />
                <Route path="/admin/transfer-book" element={<TransferBook />} />
                <Route path="/admin/book-status" element={<BookLookup />} />
                <Route path="/admin/lost-books" element={<LostBooks />} />
                <Route path="/admin/withdraw-books" element={<WithdrawBooks />} />
                <Route path="/admin/report-returned" element={<ReportReturned />} />
                <Route path="/admin/guide" element={<Guide />} />
                <Route path="/admin/announcements" element={<Announcements />} />
                <Route path="/admin/branches" element={<BranchOverview />} />
                <Route path="/admin/add-branch" element={<AddBranch />} />
                <Route path="/admin/manage-branches" element={<ManageBranches />} />
                <Route path="/admin/report-issued" element={<ReportIssued />} />
                <Route path="/admin/report-lost" element={<ReportLost />} />
                <Route path="/admin/report-withdrawn" element={<ReportWithdrawn />} />
                <Route path="/admin/report-transferred" element={<ReportTransferred />} />
                <Route path="/admin/report-gate" element={<ReportGate />} />
                <Route path="/admin/report-visits" element={<ReportVisits />} />
                <Route path="/admin/report-e-journals" element={<EJournalReports />} />
                <Route path="/admin/report-journal-inventory" element={<JournalInventoryReport />} />
                <Route path="/admin/users" element={<UserManagement />} />
                <Route path="/admin/settings" element={<SystemSettings />} />
                <Route path="/admin/attendance-report" element={<AttendanceReport />} />
                <Route path="/admin/manage-students" element={<ManageStudents />} />
                <Route path="/admin/manage-faculty" element={<ManageFaculty />} />
                <Route path="/admin/manage-rfid" element={<ManageRFID />} />
                <Route path="/admin/manage-programs" element={<ManagePrograms />} />
                <Route path="/admin/manage-departments" element={<ManageDepartments />} />
                <Route path="/admin/projects-thesis" element={<ProjectThesis />} />
              </Route>

              {/* Protected — Student */}
              <Route
                element={
                  <ProtectedRoute requiredRole="student">
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/student" element={<StudentDashboard />} />
                <Route path="/student/issued-books" element={<StudentIssuedBooks />} />
                <Route path="/student/due-books" element={<StudentDueBooks />} />
                <Route path="/student/browse-books" element={<BrowseBooks />} />
                <Route path="/student/ebooks" element={<BrowseEbooks />} />
                <Route path="/student/branch-availability" element={<BranchAvailability />} />
                <Route path="/student/browse-papers" element={<BrowsePapers />} />
                <Route path="/student/download-papers" element={<DownloadPapers />} />
                <Route path="/student/journals" element={<BrowseJournals />} />
                <Route path="/student/my-visits" element={<MyVisits />} />
                <Route path="/student/attendance-history" element={<AttendanceHistory />} />
                <Route path="/student/profile" element={<StudentProfile />} />
                <Route path="/student/projects-thesis" element={<ProjectThesis />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </TooltipProvider>
      </RFIDProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
