import React, { useState, useRef, useEffect } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Menu, Bell, Search, X, Loader2, LogOut, ArrowLeft } from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import { useAuth } from "@/contexts/AuthContext";
import { adminNav, studentNav } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { getAnnouncements } from "@/lib/services/announcements";
import { useIsMobile } from "@/hooks/use-mobile";
import { InstallAppButton } from "@/components/InstallAppButton";

export const DashboardLayout = () => {
  const isMobile = useIsMobile();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showResults, setShowResults] = useState(false);
  const { role, isSuperAdmin, signOut } = useAuth();
  const isAdmin = role === "admin";
  const navigate = useNavigate();
  const location = useLocation();
  // Branch admins cannot see or access Branch Control — filter it out
  const rawNav = isAdmin ? adminNav : studentNav;
  const filterNav = (items: typeof rawNav): typeof rawNav => items
    .filter(item => isSuperAdmin || !isAdmin || item.title !== "Branch Control")
    .map(item => item.children ? { ...item, children: filterNav(item.children) } : item);
  const navItems = filterNav(rawNav);
  const currentPath = location.pathname;
  const findAdminTrail = (items: typeof adminNav, trail: typeof adminNav = []): typeof adminNav | null => {
    for (const item of items) {
      const nextTrail = [...trail, item];
      if (item.url === currentPath) return nextTrail;
      if (item.children) {
        const found = findAdminTrail(item.children, nextTrail);
        if (found) return found;
      }
    }
    return null;
  };
  const adminTrail = isAdmin ? findAdminTrail(navItems) : null;
  const adminParent = adminTrail?.length && !adminTrail[adminTrail.length - 1].children?.length
    ? adminTrail[adminTrail.length - 2]
    : null;
  const adminParentPath = adminTrail?.slice(0, -1).filter(item => !item.url).map(item => item.title.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")) || [];
  const adminBackUrl = adminParentPath.length ? `/admin/section/${adminParentPath.join("/")}` : "/admin";
  const searchRef = useRef<HTMLDivElement>(null);

  // Load real announcements from Supabase (active only)
  const { data: announcements = [] } = useQuery({
    queryKey: ["announcements-ticker"],
    queryFn: () => getAnnouncements(true),
    staleTime: 1000 * 60 * 5, // 5 min
  });

  // Simple nav-based search (no mock data)
  function getNavResults(query: string) {
    if (!query || query.length < 2) return [];
    const q = query.toLowerCase();
    const results: { type: string; title: string; subtitle: string; url: string }[] = [];
    function flattenNav(items: typeof navItems) {
      items.forEach((item: any) => {
        if (item.url && item.title.toLowerCase().includes(q)) {
          results.push({ type: "page", title: item.title, subtitle: "Page", url: item.url });
        }
        if (item.children) flattenNav(item.children);
      });
    }
    flattenNav(navItems);
    return results.slice(0, 8);
  }

  const results = getNavResults(searchQuery);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setShowResults(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Close mobile sidebar on navigation
  useEffect(() => {
    if (isMobile) setMobileOpen(false);
  }, [navigate, isMobile]);

  // Toggle handler — on mobile, toggle overlay; on desktop, toggle collapsed
  const handleMenuToggle = () => {
    if (isMobile) {
      setMobileOpen(!mobileOpen);
    } else {
      setCollapsed(!collapsed);
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden">
      {/* Mobile backdrop overlay */}
      {!isAdmin && isMobile && mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 transition-opacity"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar — hidden on mobile unless mobileOpen */}
      {!isAdmin && <div
        className={
          isMobile
            ? `fixed inset-y-0 left-0 z-50 transition-transform duration-300 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`
            : "relative"
        }
      >
        <AppSidebar items={navItems} collapsed={isMobile ? false : collapsed} />
      </div>}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="min-h-16 md:min-h-24 bg-card border-b border-border flex items-center justify-between gap-2 sm:gap-4 px-2 sm:px-4 shrink-0">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {!isAdmin && <Button
              variant="ghost"
              size="icon"
              onClick={handleMenuToggle}
              className="h-8 w-8"
            >
              <Menu className="h-4 w-4" />
            </Button>}
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <img
                src="/gvplogo.png"
                alt="Gayatri Vidya Parishad Institute of Higher Learning and Research logo"
                className="h-[60px] w-[60px] sm:h-[87px] sm:w-[87px] md:h-[110px] md:w-[110px] shrink-0 object-contain"
              />
              <div className="min-w-0">
                <h1
                  className="text-[21px] sm:text-[27px] font-bold leading-tight text-foreground md:text-[32px]"
                  title="Gayatri Vidya Parishad Institute of Higher Learning and Research"
                >
                  Gayatri Vidya Parishad Institute of Higher Learning and Research
                </h1>
                <p className="text-[14px] sm:text-[15px] font-light leading-tight text-muted-foreground md:text-[18px] hidden sm:block">
                  (Deemed to be University under Distinct Category under Section 3 of the UGC Act, 1956)
                </p>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* Nav Search */}
            <div ref={searchRef} className="relative hidden xl:block">
              <div className="flex items-center gap-2 bg-muted rounded-lg px-3 py-1.5">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                <input
                  placeholder="Search pages..."
                  className="bg-transparent border-none outline-none text-sm w-48 placeholder:text-muted-foreground"
                  value={searchQuery}
                  onChange={e => { setSearchQuery(e.target.value); setShowResults(true); }}
                  onFocus={() => setShowResults(true)}
                />
                {searchQuery && (
                  <button onClick={() => { setSearchQuery(""); setShowResults(false); }}>
                    <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                  </button>
                )}
              </div>
              {showResults && searchQuery.length >= 2 && (
                <div className="absolute top-full left-0 mt-1 w-72 bg-card border border-border rounded-lg shadow-lg z-50 max-h-72 overflow-y-auto">
                  {results.length === 0 ? (
                    <div className="p-4 text-sm text-muted-foreground text-center">No pages found</div>
                  ) : (
                    results.map((r, i) => (
                      <button
                        key={i}
                        className="w-full text-left px-4 py-2.5 hover:bg-muted transition-colors flex items-center gap-3 border-b border-border/50 last:border-0"
                        onClick={() => { navigate(r.url); setSearchQuery(""); setShowResults(false); }}
                      >
                        <span className="text-[10px] uppercase font-semibold text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                          {r.type}
                        </span>
                        <p className="text-sm font-medium text-card-foreground truncate">{r.title}</p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <InstallAppButton compact />
            {isAdmin && <Button variant="outline" size="sm" className="gap-2" onClick={async () => { await signOut(); navigate("/login", { replace: true }); }}><LogOut className="h-4 w-4"/><span>Logout</span></Button>}
            {!isAdmin && <Button variant="ghost" size="icon" className="h-8 w-8 relative" aria-label="Notifications"><Bell className="h-4 w-4"/>{announcements.length > 0 && <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-destructive"/>}</Button>}
          </div>
        </header>

        {/* Announcement Ticker */}
        {announcements.length > 0 && (
          <div className="bg-primary/5 border-b border-border overflow-hidden shrink-0">
            <div className="py-1.5 whitespace-nowrap animate-marquee">
              {announcements.map((ann: any) => (
                <span key={ann.id} className="inline-block mr-16 text-xs text-foreground font-medium">
                  {ann.text}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Content */}
        <main id="main-scroll-container" className="flex-1 overflow-y-auto p-3 sm:p-6 bg-background">
          {isAdmin && location.pathname !== "/admin" && !location.pathname.startsWith("/admin/section/") && <div className="mb-4"><Link to={adminBackUrl} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><ArrowLeft className="h-4 w-4"/>Back to {adminParent?.title || "Admin Dashboard"}</Link></div>}
          <Outlet />
        </main>
      </div>
    </div>
  );
};
