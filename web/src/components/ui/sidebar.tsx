// A composable sidebar in the shape of shadcn/ui's Sidebar (SidebarProvider,
// Sidebar, SidebarContent, SidebarGroup, SidebarMenu, SidebarMenuButton, ...),
// written for Kinora: no Radix, colours from the --kn-sidebar-* theme tokens,
// and remote-friendly focus rings.
//
// Desktop and tablet (md and up): a column under the sticky header that
// collapses to icons (Ctrl/Cmd+B, or the trigger). The choice is remembered in
// this browser. Phones: a sheet that slides in from the left.
//
// Every part carries data-slot="sidebar-*" (and state attributes such as
// data-state and data-active), like shadcn, so parts are easy to find in tests
// and devtools.

import { useHotkey } from "@tanstack/react-hotkeys";
import { PanelLeft } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  createElement,
  type ReactNode,
  cloneElement,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "kinora.sidebar";
const MOBILE_QUERY = "(max-width: 767px)";

type SidebarState = "expanded" | "collapsed";

interface SidebarContextValue {
  state: SidebarState;
  open: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
}

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebar() {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error("useSidebar must be used inside SidebarProvider");
  return ctx;
}

const mobileQuery = () => (typeof matchMedia === "undefined" ? null : matchMedia(MOBILE_QUERY));

function useIsMobile() {
  const [mobile, setMobile] = useState(() => mobileQuery()?.matches ?? false);
  useEffect(() => {
    const q = mobileQuery();
    if (!q) return;
    const update = () => setMobile(q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  return mobile;
}

function readOpen(fallback: boolean) {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === null ? fallback : v !== "collapsed";
  } catch {
    return fallback;
  }
}

export function SidebarProvider({
  defaultOpen = true,
  className,
  style,
  children,
  ...props
}: ComponentProps<"div"> & { defaultOpen?: boolean }) {
  const isMobile = useIsMobile();
  const [open, setOpenState] = useState(() => readOpen(defaultOpen));
  const [openMobile, setOpenMobile] = useState(false);

  const setOpen = useCallback((value: boolean) => {
    setOpenState(value);
    try {
      localStorage.setItem(STORAGE_KEY, value ? "expanded" : "collapsed");
    } catch {
      // Private mode: the choice just isn't remembered.
    }
  }, []);

  const toggleSidebar = useCallback(
    () => (isMobile ? setOpenMobile((o) => !o) : setOpen(!open)),
    [isMobile, open, setOpen],
  );

  useHotkey("Mod+B", toggleSidebar);

  const value = useMemo<SidebarContextValue>(
    () => ({
      state: open ? "expanded" : "collapsed",
      open,
      setOpen,
      openMobile,
      setOpenMobile,
      isMobile,
      toggleSidebar,
    }),
    [open, setOpen, openMobile, isMobile, toggleSidebar],
  );

  return (
    <SidebarContext.Provider value={value}>
      <div
        data-slot="sidebar-wrapper"
        className={cn("group/sidebar-wrapper flex min-h-svh w-full flex-col", className)}
        style={style}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

/**
 * The sidebar itself. Under md it is a sheet (closed until the trigger opens
 * it); from md up it is a sticky column below the header that can collapse to
 * icons.
 */
export function Sidebar({ className, children, ...props }: ComponentProps<"aside">) {
  const { t } = useTranslation();
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar();
  const panel = useRef<HTMLDivElement>(null);

  useHotkey("Escape", () => setOpenMobile(false), { enabled: isMobile && openMobile });

  // Opening the sheet moves focus into it; closing hands it back to whatever opened it.
  useEffect(() => {
    if (!isMobile || !openMobile) return;
    const before = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("a, button")?.focus();
    return () => before?.focus?.();
  }, [isMobile, openMobile]);

  if (isMobile) {
    return (
      <div data-slot="sidebar" data-mobile="true" data-state={openMobile ? "open" : "closed"}>
        <div
          data-slot="sidebar-overlay"
          aria-hidden="true"
          onClick={() => setOpenMobile(false)}
          className={cn(
            "fixed inset-0 z-50 bg-black/60 transition-opacity duration-200",
            openMobile ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        />
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-label={t("nav.sidebar")}
          inert={!openMobile}
          className={cn(
            "group/sidebar fixed inset-y-0 left-0 z-50 flex w-(--kn-sidebar-width-mobile) max-w-[85vw] flex-col",
            "border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-2xl",
            "transition-[translate,visibility] duration-200 ease-out",
            openMobile ? "visible translate-x-0" : "invisible -translate-x-full",
            className,
          )}
          {...(props as ComponentProps<"div">)}
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <aside
      data-slot="sidebar"
      data-state={state}
      data-collapsible={state === "collapsed" ? "icon" : ""}
      className={cn(
        "group/sidebar sticky top-(--kn-header-height) flex h-[calc(100svh-var(--kn-header-height))] shrink-0 flex-col",
        "w-(--kn-sidebar-width) border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
        "transition-[width] duration-200 ease-out data-[state=collapsed]:w-(--kn-sidebar-width-icon)",
        "motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      {children}
    </aside>
  );
}

/** Opens the sheet on phones, collapses or expands the column elsewhere. */
export function SidebarTrigger({ className, onClick, ...props }: ComponentProps<"button">) {
  const { t } = useTranslation();
  const { toggleSidebar, isMobile, open, openMobile } = useSidebar();
  return (
    <button
      type="button"
      data-slot="sidebar-trigger"
      aria-label={t("nav.toggle_sidebar")}
      aria-expanded={isMobile ? openMobile : open}
      onClick={(e) => {
        onClick?.(e);
        toggleSidebar();
      }}
      className={cn(
        "inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition",
        "hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
      {...props}
    >
      <PanelLeft className="h-5 w-5" />
    </button>
  );
}

/** The page next to the sidebar. */
export function SidebarInset({ className, ...props }: ComponentProps<"main">) {
  return <main data-slot="sidebar-inset" className={cn("min-w-0 flex-1", className)} {...props} />;
}

export function SidebarHeader({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="sidebar-header" className={cn("flex flex-col gap-2 p-2", className)} {...props} />;
}

export function SidebarSeparator({ className, ...props }: ComponentProps<"hr">) {
  return (
    <hr data-slot="sidebar-separator" className={cn("mx-3 border-t border-sidebar-border", className)} {...props} />
  );
}

/** The scrolling part: holds as many libraries as a server has. */
export function SidebarContent({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-1 overflow-x-hidden overflow-y-auto overscroll-contain py-2",
        "[scrollbar-color:var(--kn-sidebar-border)_transparent] [scrollbar-width:thin]",
        className,
      )}
      {...props}
    />
  );
}

export function SidebarGroup({ className, ...props }: ComponentProps<"div">) {
  return (
    <div data-slot="sidebar-group" className={cn("relative flex w-full min-w-0 flex-col px-2", className)} {...props} />
  );
}

export function SidebarGroupLabel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group-label"
      className={cn(
        "flex h-8 shrink-0 items-center px-3 text-xs font-semibold tracking-wider text-sidebar-muted-foreground uppercase",
        "transition-[margin,opacity] duration-200 ease-out",
        "group-data-[collapsible=icon]/sidebar:-mt-8 group-data-[collapsible=icon]/sidebar:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

/** A small icon button at the right of a group label (e.g. "Manage libraries"). */
export function SidebarGroupAction({ className, asChild, ...props }: ComponentProps<"button"> & { asChild?: boolean }) {
  const classes = cn(
    "absolute top-1.5 right-3 flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-sidebar-muted-foreground transition",
    "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
    "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
    "group-data-[collapsible=icon]/sidebar:hidden [&>svg]:h-4 [&>svg]:w-4",
    className,
  );
  return <Slot asChild={asChild} tag="button" slot="sidebar-group-action" className={classes} {...props} />;
}

export function SidebarMenu({ className, ...props }: ComponentProps<"ul">) {
  return <ul data-slot="sidebar-menu" className={cn("flex w-full min-w-0 flex-col gap-0.5", className)} {...props} />;
}

export function SidebarMenuItem({ className, ...props }: ComponentProps<"li">) {
  return <li data-slot="sidebar-menu-item" className={cn("group/menu-item relative", className)} {...props} />;
}

/**
 * One row. With `asChild` the child (a NavLink, say) becomes the row, keeping
 * its own behaviour. A link to the current page (aria-current="page", which
 * NavLink sets) or `isActive` lights the row up. `tooltip` is the hover text
 * when the sidebar is collapsed to icons.
 */
export function SidebarMenuButton({
  className,
  asChild,
  isActive,
  tooltip,
  ...props
}: ComponentProps<"button"> & { asChild?: boolean; isActive?: boolean; tooltip?: string }) {
  const { state, isMobile } = useSidebar();
  const classes = cn(
    "peer/menu-button flex h-10 w-full min-w-0 cursor-pointer items-center gap-3 overflow-hidden rounded-md px-3 text-left text-sm font-medium",
    "text-sidebar-foreground/80 transition-[background-color,color,width,padding] duration-200 ease-out",
    "hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
    "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none focus-visible:ring-inset",
    "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
    "aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground",
    "[&>svg]:h-[1.125rem] [&>svg]:w-[1.125rem] [&>svg]:shrink-0 [&>svg]:transition-colors",
    "data-[active=true]:[&>svg]:text-primary aria-[current=page]:[&>svg]:text-primary",
    "[&>span]:truncate group-has-[[data-slot=sidebar-menu-badge]]/menu-item:pr-12",
    "group-data-[collapsible=icon]/sidebar:w-10 group-data-[collapsible=icon]/sidebar:gap-0 group-data-[collapsible=icon]/sidebar:px-[0.6875rem]",
    className,
  );
  return (
    <Slot
      asChild={asChild}
      tag="button"
      slot="sidebar-menu-button"
      data-active={isActive || undefined}
      title={tooltip && state === "collapsed" && !isMobile ? tooltip : undefined}
      className={classes}
      {...props}
    />
  );
}

/** A number at the end of a row (item count). Hidden when collapsed. */
export function SidebarMenuBadge({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="sidebar-menu-badge"
      className={cn(
        "pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-sidebar-muted-foreground tabular-nums select-none",
        "group-data-[collapsible=icon]/sidebar:hidden",
        className,
      )}
      {...props}
    />
  );
}

/** A placeholder row while the list loads. */
export function SidebarMenuSkeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-menu-skeleton"
      aria-hidden="true"
      className={cn("flex h-10 items-center gap-3 px-3", className)}
      {...props}
    >
      <div className="h-[1.125rem] w-[1.125rem] shrink-0 animate-pulse rounded-md bg-sidebar-accent" />
      <div className="h-3.5 flex-1 animate-pulse rounded-md bg-sidebar-accent group-data-[collapsible=icon]/sidebar:hidden" />
    </div>
  );
}

/**
 * A tiny stand-in for Radix's Slot: with `asChild`, the single child element
 * gets our props and classes merged in (its own className comes last);
 * otherwise a plain `tag` is rendered.
 */
function Slot({
  asChild,
  tag,
  slot,
  className,
  children,
  ...props
}: {
  asChild?: boolean;
  tag: "button";
  slot: string;
  className?: string;
  children?: ReactNode;
  [key: string]: unknown;
}) {
  const own = { "data-slot": slot, ...props };
  if (asChild && isValidElement<{ className?: unknown }>(children)) {
    const childClass = children.props.className;
    return cloneElement(children, {
      ...own,
      ...(children.props as object),
      // NavLink takes a function; anything else is a string.
      className:
        typeof childClass === "function"
          ? (state: unknown) => cn(className, (childClass as (s: unknown) => string)(state))
          : cn(className, childClass as string | undefined),
    } as Record<string, unknown>);
  }
  return createElement(tag, { type: "button", ...own, className }, children);
}
