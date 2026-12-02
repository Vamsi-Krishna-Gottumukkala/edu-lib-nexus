import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowLeft, ChevronRight, LayoutDashboard } from "lucide-react";
import { adminNav, type NavItem } from "@/lib/navigation";
import { useAuth } from "@/contexts/AuthContext";

export const adminSlug = (title: string) => title.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function visibleItems(items: NavItem[], isSuperAdmin: boolean) {
  return isSuperAdmin ? items : items.filter(item => item.title !== "Branch Control");
}

export const AdminSectionCards = ({ items = adminNav, path = "" }: { items?: NavItem[]; path?: string }) => {
  const { isSuperAdmin } = useAuth();
  const shown = visibleItems(items, isSuperAdmin);
  const accents = [
    "border-t-blue-500 bg-gradient-to-br from-blue-50/80 to-card dark:from-blue-950/30",
    "border-t-violet-500 bg-gradient-to-br from-violet-50/80 to-card dark:from-violet-950/30",
    "border-t-emerald-500 bg-gradient-to-br from-emerald-50/80 to-card dark:from-emerald-950/30",
    "border-t-amber-500 bg-gradient-to-br from-amber-50/80 to-card dark:from-amber-950/30",
    "border-t-fuchsia-500 bg-gradient-to-br from-fuchsia-50/80 to-card dark:from-fuchsia-950/30",
    "border-t-cyan-500 bg-gradient-to-br from-cyan-50/80 to-card dark:from-cyan-950/30",
    "border-t-orange-500 bg-gradient-to-br from-orange-50/80 to-card dark:from-orange-950/30",
    "border-t-rose-500 bg-gradient-to-br from-rose-50/80 to-card dark:from-rose-950/30",
  ];
  const iconAccents = ["bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300", "bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300", "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300", "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300", "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/60 dark:text-fuchsia-300", "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/60 dark:text-cyan-300", "bg-orange-100 text-orange-700 dark:bg-orange-900/60 dark:text-orange-300", "bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300"];
  return <div className="flex flex-wrap justify-center gap-5">
    {shown.map(item => {
      const index = shown.indexOf(item);
      const destination = item.children?.length
        ? `/admin/section/${[path, adminSlug(item.title)].filter(Boolean).join("/")}`
        : item.url || "/admin";
      const Icon = item.icon || LayoutDashboard;
      return <Link key={item.title} to={destination} className={`group w-full max-w-[420px] sm:w-[calc(50%-0.625rem)] xl:w-[calc(25%-0.95rem)] rounded-2xl border border-t-4 border-border/60 p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${accents[index % accents.length]}`}>
        <div className="flex items-start justify-between gap-3">
          <span className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ${iconAccents[index % iconAccents.length]}`}><Icon className="h-5 w-5" /></span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-background/80 text-muted-foreground transition-all group-hover:bg-primary group-hover:text-primary-foreground"><ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></span>
        </div>
        <h2 className="mt-4 text-base font-semibold text-card-foreground">{item.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{item.children?.length ? `${item.children.length} sections` : "Open section"}</p>
      </Link>;
    })}
  </div>;
};

export const AdminSectionPage = () => {
  const location = useLocation();
  const { isSuperAdmin } = useAuth();
  const path = decodeURIComponent(location.pathname.replace(/^\/admin\/section\/?/, "")).split("/").filter(Boolean);
  let node: NavItem | undefined;
  let siblings = adminNav;
  for (const part of path) {
    node = visibleItems(siblings, isSuperAdmin).find(item => adminSlug(item.title) === part);
    if (!node) return <Navigate to="/admin" replace />;
    siblings = node.children || [];
  }
  if (!node?.children?.length) return <Navigate to={node?.url || "/admin"} replace />;
  const parentPath = path.slice(0, -1).join("/");
  const Parent = path.length === 1
    ? { title: "Admin Dashboard", url: "/admin", icon: LayoutDashboard }
    : null;
  return <div className="animate-fade-in space-y-7">
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Link to={Parent?.url || `/admin/section/${parentPath}`} className="inline-flex items-center gap-1 hover:text-primary"><ArrowLeft className="h-4 w-4" />{Parent?.title || "Back"}</Link>
      <span>/</span><span className="font-medium text-foreground">{node.title}</span>
    </div>
    <div className="rounded-2xl border border-primary/10 bg-gradient-to-r from-primary/10 via-card to-accent/30 p-5 sm:p-6"><h1 className="text-2xl font-bold">{node.title}</h1><p className="mt-1 text-muted-foreground">Choose a section to continue.</p></div>
    <AdminSectionCards items={node.children} path={path.join("/")} />
  </div>;
};
