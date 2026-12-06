import { Avatar } from "@/components/Avatar";
import { Logo } from "@/components/Logo";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/shadcn/sidebar";
import { TooltipProvider } from "@/components/shadcn/tooltip";
import { Bug, Clapperboard, Home, LogOut, Plus, Search, Settings, Settings2, Tv, UserCog, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { GITHUB_ISSUES_URL } from "@/lib/links";
import { useApi, useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import type { Library, User } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Kinora's standard frame: a sticky header and, by default, a library sidebar
 * (a sheet on phones). A theme can pick the older top bar with `"nav": "top"`
 * (docs/themes.md); an app skin's shell.html replaces all of this.
 */
export function AppLayout() {
  const { themes, current } = useTheme();
  const nav = themes.find((t) => t.id === current)?.nav ?? "sidebar";
  return nav === "top" ? <TopNavLayout /> : <SidebarLayout />;
}

/** Was the sidebar collapsed last time? The shadcn sidebar remembers it in a cookie. */
const sidebarWasOpen = () => !/(?:^|;\s*)sidebar_state=false/.test(document.cookie);

function SidebarLayout() {
  const { data: libraries } = useApi<Library[]>("api/libraries");
  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={sidebarWasOpen()} className="flex-col">
        <AppHeader withTrigger />
        <div className="flex flex-1">
          <LibrarySidebar libraries={libraries} />
          <SidebarInset className="min-w-0 px-4 py-6 sm:px-8">
            <div className="mx-auto w-full max-w-[1800px]">
              <Outlet />
            </div>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </TooltipProvider>
  );
}

/** The header shared by both layouts. `children` is the top bar's library nav. */
function AppHeader({ withTrigger, children }: { withTrigger?: boolean; children?: ReactNode }) {
  const { t } = useTranslation();
  const { user, isAdmin, logout, info } = useSession();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  return (
    <header
      data-sticky-header
      className="sticky top-0 z-40 h-(--kn-header-height) shrink-0 border-b bg-background/85 backdrop-blur"
    >
      <div
        className={cn(
          "flex h-full items-center gap-3 px-4",
          withTrigger ? "sm:pr-8 sm:pl-3" : "mx-auto max-w-[1800px] sm:px-8",
        )}
      >
        {withTrigger && (
          <SidebarTrigger className="size-9 text-muted-foreground hover:text-foreground [&_svg]:size-5" />
        )}
        <Link
          to="/"
          className="mr-2 flex cursor-pointer items-center gap-2 rounded-md font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Logo className="h-9 w-9" />
          <span className="hidden sm:inline">{info?.server_name ?? "Kinora"}</span>
        </Link>
        {children ?? <div className="flex-1" />}
        <form
          role="search"
          className="relative hidden md:block"
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`);
          }}
        >
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("nav.search")}
            aria-label={t("nav.search")}
            className="h-9 w-56 rounded-md border bg-card pr-3 pl-9 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          />
        </form>
        <NavLink
          to="/search"
          className={cn(topNavClass({ isActive: false }), "md:hidden")}
          aria-label={t("nav.search")}
        >
          <Search className="h-4 w-4" />
        </NavLink>
        {user && <UserMenu user={user} isAdmin={isAdmin} onLogout={logout} />}
      </div>
    </header>
  );
}

const LibraryIcon = ({ kind }: { kind: Library["kind"] }) => (kind === "tv" ? <Tv /> : <Clapperboard />);

/** Kinora's look on top of shadcn's SidebarMenuButton: taller rows, a primary icon on the current page. */
const rowClass = cn(
  "h-10 gap-3 px-3 font-medium text-sidebar-foreground/80 [&_svg]:size-[1.125rem]",
  "hover:bg-sidebar-accent/60 focus-visible:ring-inset",
  "aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground aria-[current=page]:[&_svg]:text-primary",
  "group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:p-[0.6875rem]!",
);

/**
 * Home and every library, Plex-style, built from shadcn's Sidebar. The list
 * scrolls on its own, so a server with dozens of libraries still fits. Admins
 * get a shortcut to manage them.
 */
function LibrarySidebar({ libraries }: { libraries: Library[] | null | undefined }) {
  const { t, i18n } = useTranslation();
  const { isAdmin } = useSession();
  const { isMobile, setOpenMobile } = useSidebar();
  // On phones the sheet closes once you've picked somewhere to go.
  const close = () => setOpenMobile(false);

  const count = new Intl.NumberFormat(i18n.language);

  return (
    <Sidebar
      collapsible="icon"
      aria-label={t("nav.sidebar")}
      className="top-(--kn-header-height) h-[calc(100svh-var(--kn-header-height))]! border-sidebar-border"
    >
      {isMobile && <SidebarSheetHeader />}
      <SidebarContent className="gap-0 [scrollbar-color:var(--kn-sidebar-border)_transparent] [scrollbar-width:thin]">
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                className={rowClass}
                tooltip={t("nav.home")}
                render={<NavLink to="/" end onClick={close} />}
              >
                <Home />
                <span>{t("nav.home")}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarSeparator className="mx-4 h-px" />
        <SidebarGroup>
          <SidebarGroupLabel
            id="kn-sidebar-libraries"
            className="px-3 font-semibold tracking-wider text-sidebar-muted-foreground uppercase"
          >
            {t("nav.libraries")}
          </SidebarGroupLabel>
          {isAdmin && (
            <SidebarGroupAction
              className="cursor-pointer text-sidebar-muted-foreground"
              title={t("nav.manage_libraries")}
              render={<Link to="/admin/libraries" onClick={close} aria-label={t("nav.manage_libraries")} />}
            >
              <Settings2 />
            </SidebarGroupAction>
          )}
          <SidebarMenu aria-labelledby="kn-sidebar-libraries">
            {!libraries &&
              [0, 1, 2].map((i) => (
                <SidebarMenuItem key={i}>
                  <SidebarMenuSkeleton showIcon className="h-10" />
                </SidebarMenuItem>
              ))}
            {libraries?.map((lib) => (
              <SidebarMenuItem key={lib.id}>
                <SidebarMenuButton
                  className={cn(rowClass, "pr-14")}
                  tooltip={lib.name}
                  render={<NavLink to={`/library/${lib.id}`} onClick={close} />}
                >
                  <LibraryIcon kind={lib.kind} />
                  <span>{lib.name}</span>
                </SidebarMenuButton>
                <SidebarMenuBadge className="top-1/2! right-2 -translate-y-1/2 font-normal text-sidebar-muted-foreground">
                  {count.format(lib.item_count)}
                </SidebarMenuBadge>
              </SidebarMenuItem>
            ))}
            {libraries?.length === 0 &&
              (isAdmin ? (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    className={rowClass}
                    tooltip={t("admin.libraries.add")}
                    render={<Link to="/admin/libraries" onClick={close} />}
                  >
                    <Plus />
                    <span>{t("admin.libraries.add")}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : (
                <li className="px-3 py-2 text-sm text-sidebar-muted-foreground group-data-[collapsible=icon]:hidden">
                  {t("admin.libraries.empty")}
                </li>
              ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

/** Logo and a close button at the top of the phone sheet. */
function SidebarSheetHeader() {
  const { t } = useTranslation();
  const { info } = useSession();
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarHeader className="h-(--kn-header-height) flex-row items-center justify-between border-b border-sidebar-border px-4">
      <span className="flex items-center gap-2 font-semibold">
        <Logo className="h-8 w-8" />
        {info?.server_name ?? "Kinora"}
      </span>
      <button
        type="button"
        onClick={() => setOpenMobile(false)}
        aria-label={t("common.close")}
        className="cursor-pointer rounded-md p-2 text-sidebar-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
      >
        <X className="h-5 w-5" />
      </button>
    </SidebarHeader>
  );
}

const topNavClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
  );

/** The older layout: libraries as tabs in the header. Chosen by a theme with `"nav": "top"`. */
function TopNavLayout() {
  const { t } = useTranslation();
  const { data: libraries } = useApi<Library[]>("api/libraries");
  return (
    <div className="min-h-screen">
      <AppHeader>
        <nav className="scrollbar-none flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          <NavLink to="/" end className={topNavClass}>
            <Home className="h-4 w-4" /> {t("nav.home")}
          </NavLink>
          {libraries?.map((lib) => (
            <NavLink key={lib.id} to={`/library/${lib.id}`} className={topNavClass}>
              {lib.kind === "tv" ? <Tv className="h-4 w-4" /> : <Clapperboard className="h-4 w-4" />}
              {lib.name}
            </NavLink>
          ))}
        </nav>
      </AppHeader>
      <main className="mx-auto max-w-[1800px] px-4 py-6 sm:px-8">
        <Outlet />
      </main>
    </div>
  );
}

export function UserMenu({ user, isAdmin, onLogout }: { user: User; isAdmin: boolean; onLogout: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  const item = "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent";

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="cursor-pointer rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        aria-label={t("nav.account_menu")}
        aria-expanded={open}
      >
        <Avatar user={user} />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-lg border bg-card p-2 shadow-xl">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <Avatar user={user} className="h-7 w-7 text-xs" />
            <p className="min-w-0 truncate text-sm font-medium">{user.username}</p>
          </div>
          <div className="my-1 border-t" />
          <Link to="/settings" className={item} onClick={() => setOpen(false)}>
            <UserCog className="h-4 w-4" /> {t("nav.user_settings")}
          </Link>
          {isAdmin && (
            <Link to="/admin" className={item} onClick={() => setOpen(false)}>
              <Settings className="h-4 w-4" /> {t("nav.admin_settings")}
            </Link>
          )}
          <div className="my-1 border-t" />
          <a href={GITHUB_ISSUES_URL} target="_blank" rel="noreferrer" className={item}>
            <Bug className="h-4 w-4" /> {t("common.report_issue")}
          </a>
          <button onClick={onLogout} className={item}>
            <LogOut className="h-4 w-4" /> {t("nav.sign_out")}
          </button>
        </div>
      )}
    </div>
  );
}
