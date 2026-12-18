"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Boxes, ClipboardList, PackageCheck, ShoppingCart, Tag, Truck } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

// Modules in glossary terms. Entries without an href aren't built yet.
const SECTIONS = [
  { label: "Catalogue", items: [{ label: "Products", href: "/products", icon: Tag }] },
  {
    label: "Inventory",
    items: [
      { label: "Inventory", href: "/inventory", icon: Boxes },
      { label: "Goods receipts", href: "/goods-receipts", icon: PackageCheck },
      { label: "Stock transfers", href: "/stock-transfers", icon: ArrowLeftRight },
    ],
  },
  {
    label: "Sales",
    items: [
      { label: "Orders", href: "/orders", icon: ShoppingCart },
      { label: "Fulfilments", icon: Truck },
    ],
  },
] as const;

export function AppSidebar() {
  const pathname = usePathname();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center border-b">
        <div className="flex items-center gap-2 px-1 font-semibold">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"><ClipboardList className="size-4" /></span>
          <span className="truncate group-data-[collapsible=icon]:hidden">ERP · OMS</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {SECTIONS.map((section) => (
          <SidebarGroup key={section.label}>
            <SidebarGroupLabel>{section.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map((item) => (
                  <SidebarMenuItem key={item.label}>
                    {"href" in item ? (
                      <SidebarMenuButton
                        isActive={pathname.startsWith(item.href)}
                        tooltip={item.label}
                        render={<Link href={item.href} />}
                      >
                        <item.icon />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    ) : (
                      <SidebarMenuButton disabled tooltip={`${item.label} (coming soon)`} aria-disabled="true">
                        <item.icon />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
