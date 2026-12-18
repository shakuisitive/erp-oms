"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Boxes, ClipboardList, PackageCheck, ShoppingCart, Tag, Truck } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

// Modules in glossary terms. Entries without an href aren't built yet.
const MODULES = [
  { label: "Products", href: "/products", icon: Tag },
  { label: "Inventory", icon: Boxes },
  { label: "Goods receipts", icon: PackageCheck },
  { label: "Stock transfers", icon: ArrowLeftRight },
  { label: "Orders", icon: ShoppingCart },
  { label: "Fulfilments", icon: Truck },
];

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
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {MODULES.map(({ label, href, icon: Icon }) => (
                <SidebarMenuItem key={label}>
                  {href ? (
                    <SidebarMenuButton
                      isActive={pathname.startsWith(href)}
                      tooltip={label}
                      render={<Link href={href} />}
                    >
                      <Icon />
                      <span>{label}</span>
                    </SidebarMenuButton>
                  ) : (
                    <SidebarMenuButton disabled tooltip={`${label} (coming soon)`} aria-disabled="true">
                      <Icon />
                      <span>{label}</span>
                    </SidebarMenuButton>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
