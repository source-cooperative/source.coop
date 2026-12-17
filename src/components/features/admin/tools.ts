import type { ComponentType, ComponentProps } from "react";
import {
  MagnifyingGlassIcon,
  Link1Icon,
  BarChartIcon,
  BookmarkIcon,
  StarIcon,
} from "@radix-ui/react-icons";
import {
  adminAnalyticsUrl,
  adminTagsUrl,
  adminUserLookupUrl,
  adminDataConnectionsUrl,
  adminFeaturedUrl,
} from "@/lib/urls";

type IconProps = ComponentProps<typeof MagnifyingGlassIcon>;

/**
 * A single admin tool. Add a new entry here (plus its route under
 * `src/app/(app)/admin/`) to surface it in both the admin home page and the
 * account dropdown's Admin submenu.
 */
export interface AdminTool {
  name: string;
  description: string;
  href: string;
  Icon: ComponentType<IconProps>;
}

export const ADMIN_TOOLS: AdminTool[] = [
  {
    name: "Analytics",
    description: "Explore which accounts and products serve the most traffic.",
    href: adminAnalyticsUrl(),
    Icon: BarChartIcon,
  },
  {
    name: "User Lookup",
    description: "Find a user by username, name, or email and open their profile.",
    href: adminUserLookupUrl(),
    Icon: MagnifyingGlassIcon,
  },
  {
    name: "Tags",
    description: "Review suggested tags, and see every tag and where it came from.",
    href: adminTagsUrl(),
    Icon: BookmarkIcon,
  },
  {
    name: "Featured Products",
    description: "Choose the products featured on the home page and their order.",
    href: adminFeaturedUrl(),
    Icon: StarIcon,
  },
  {
    name: "Data Connections",
    description: "Manage the storage backends products mirror their data to.",
    href: adminDataConnectionsUrl(),
    Icon: Link1Icon,
  },
];
