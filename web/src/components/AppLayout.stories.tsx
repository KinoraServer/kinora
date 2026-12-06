import type { Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { SessionProvider } from "@/lib/session";
import type { Library } from "@/lib/types";
import { builtinThemes, demoEpisodes, demoLibraries, demoMovies, demoUser } from "@/stories/fixtures";
import { AppLayout } from "./AppLayout";
import { MediaRow } from "./ItemTile";

function Page() {
  return (
    <div className="space-y-8">
      <MediaRow title="Continue watching" items={demoEpisodes} wide />
      <MediaRow title="Recently added movies" items={demoMovies} />
    </div>
  );
}

function App({ path = "/" }: { path?: string }) {
  const router = createMemoryRouter(
    [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <Page /> },
          { path: "library/:id", element: <Page /> },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  return (
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>
  );
}

/** Is the story running at a phone width (where the sidebar is a sheet)? */
const isPhone = () => matchMedia("(max-width: 767px)").matches;

/** Lots of libraries, to show the sidebar scrolling (even on a 4K TV). */
const manyLibraries: Library[] = Array.from({ length: 80 }, (_, i) => ({
  ...demoLibraries[i % demoLibraries.length],
  id: `lib-${i}`,
  name: [`Movies`, `Shows`, `Anime`, `Documentaries`, `Kids`][i % 5] + ` ${Math.floor(i / 5) + 1}`,
  item_count: (i * 137) % 2400,
}));

/** The header, library sidebar and page frame, signed in as an owner, with three mocked libraries. */
const meta = {
  title: "App/AppLayout",
  component: App,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof App>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Home: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    if (isPhone()) {
      // Phones: the libraries wait in a closed sheet behind the menu button.
      await expect(await c.findByRole("button", { name: "Show or hide the sidebar" })).toBeVisible();
      await expect(c.queryByText("412")).not.toBeInTheDocument();
    } else {
      await c.findByText("412");
      await expect(c.getByRole("link", { name: /TV Shows/ })).toBeVisible();
      await expect(await c.findByRole("link", { name: "Manage libraries" })).toBeVisible();
    }
  },
};

/** A library page is lit up in the sidebar; picking another one moves the highlight (and closes the sheet on phones). */
export const LibraryPicked: Story = {
  args: { path: "/library/lib-tv" },
  play: async ({ canvasElement }) => {
    // The phone sheet is a portal, so look in the whole page.
    const c = within(canvasElement.ownerDocument.body);
    if (isPhone()) {
      await userEvent.click(c.getByRole("button", { name: "Show or hide the sidebar" }));
      await expect(await c.findByRole("dialog", { name: "Navigation" })).toBeVisible();
    }
    await expect(await c.findByRole("link", { name: /TV Shows/ })).toHaveAttribute("aria-current", "page");
    await userEvent.click(c.getByRole("link", { name: /Anime/ }));
    if (isPhone()) {
      await waitFor(() => expect(c.queryByRole("dialog")).not.toBeInTheDocument());
    } else {
      await expect(c.getByRole("link", { name: /Anime/ })).toHaveAttribute("aria-current", "page");
    }
  },
};

/** Eighty libraries: the list scrolls inside the sidebar, the page doesn't grow. */
export const ManyLibraries: Story = {
  tags: ["visual"],
  args: { path: "/library/lib-3" },
  parameters: { api: { "api/libraries": manyLibraries } },
  play: async ({ canvasElement }) => {
    const c = within(canvasElement.ownerDocument.body);
    if (isPhone()) await userEvent.click(await c.findByRole("button", { name: "Show or hide the sidebar" }));
    await c.findAllByText("Documentaries 8");
    const list = canvasElement.ownerDocument.querySelector<HTMLElement>(
      isPhone()
        ? "[role=dialog] [data-slot=sidebar-content]"
        : "[data-slot=sidebar-container] [data-slot=sidebar-content]",
    );
    await expect(list).not.toBeNull();
    await expect(list!.scrollHeight).toBeGreaterThan(list!.clientHeight);
  },
};

/** Desktop and tablet: the trigger folds the sidebar down to icons, and the choice is remembered. */
export const Collapsed: Story = {
  play: async ({ canvasElement }) => {
    if (isPhone()) return;
    const c = within(canvasElement);
    await c.findByText("412");
    await userEvent.click(c.getByRole("button", { name: "Show or hide the sidebar" }));
    const aside = canvasElement.ownerDocument.querySelector("[data-slot=sidebar]:not([data-mobile])");
    await expect(aside).toHaveAttribute("data-state", "collapsed");
    await expect(document.cookie).toContain("sidebar_state=false");
    // Icons keep their names for screen readers, and show a tooltip on hover.
    const tv = c.getByRole("link", { name: /TV Shows/ });
    await userEvent.hover(tv);
    await waitFor(() => expect(document.querySelector("[data-slot=tooltip-content]")).toHaveTextContent("TV Shows"));
    await userEvent.click(c.getByRole("button", { name: "Show or hide the sidebar" }));
    await expect(aside).toHaveAttribute("data-state", "expanded");
  },
};

/** Viewers get the libraries without the "Manage libraries" shortcut. */
export const ViewerSidebar: Story = {
  parameters: { api: { "api/auth/me": { ...demoUser, role: "viewer" } } },
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await c.findByText("412");
    await c.findByRole("button", { name: "Account menu" });
    await expect(c.queryByRole("link", { name: "Manage libraries" })).not.toBeInTheDocument();
  },
};

/** A theme with `"nav": "top"` brings back libraries as tabs in the header, with no sidebar. */
export const TopBarTheme: Story = {
  tags: ["visual"],
  parameters: {
    api: { "api/themes": { default_theme: "kinora", themes: builtinThemes.map((t) => ({ ...t, nav: "top" })) } },
  },
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(await c.findByRole("link", { name: /TV Shows/ })).toBeVisible();
    await expect(c.queryByRole("button", { name: "Show or hide the sidebar" })).not.toBeInTheDocument();
  },
};

export const AccountMenu: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("button", { name: "Account menu" }));
    await expect(c.getByRole("link", { name: /User Settings/ })).toBeVisible();
    await expect(c.getByRole("link", { name: /Admin Settings/ })).toBeVisible();
    await expect(c.getByRole("link", { name: /Report an issue/ })).toBeVisible();
    await expect(c.getByRole("button", { name: /Sign out/ })).toBeVisible();
    await expect(c.queryByText("Theme")).not.toBeInTheDocument();
  },
};

/** Viewers don't get the Admin Settings link. */
export const AccountMenuViewer: Story = {
  parameters: { api: { "api/auth/me": { ...demoUser, role: "viewer" } } },
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("button", { name: "Account menu" }));
    await expect(c.getByRole("link", { name: /User Settings/ })).toBeVisible();
    await expect(c.queryByRole("link", { name: /Admin Settings/ })).not.toBeInTheDocument();
  },
};
