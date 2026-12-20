import { Building2, ChartNoAxesCombined, House, Layers, LifeBuoy, Settings, Users } from "lucide-react";

export interface NavItem {
  id: string;
  title: string;
  /** Label for the phone tab bar when the title is too long for its share of the screen. */
  shortTitle?: string;
  href: string;
  icon: React.ReactNode;
  badge?: number;
}

export const navigationConfig: NavItem[] = [
  {
    id: "dashboard",
    title: "Dashboard",
    href: "/dashboard",
    icon: <House size={22} />,
  },
  {
    id: "organizations",
    title: "Organizations",
    shortTitle: "Orgs",
    href: "/organizations",
    icon: <Building2 size={22} />,
  },

  {
    id: "plans",
    title: "Plans",
    href: "/plans",
    icon: <Layers size={22} />,
  },

  {
    id: "billing",
    title: "Billing",
    href: "/billing",
    icon: <ChartNoAxesCombined size={22} />,
  },

  {
    id: "users",
    title: "Users",
    href: "/users",
    icon: <Users size={22} />,
  },

  {
    id: "support",
    title: "Support",
    href: "/support",
    icon: <LifeBuoy size={22} />,
  },

  {
    id: "settings",
    title: "Settings",
    href: "/settings",
    icon: <Settings size={22} />,
  },
];
