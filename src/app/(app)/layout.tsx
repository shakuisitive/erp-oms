import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../login/actions";
import { AppSidebar } from "./app-sidebar";
import { SidebarSkeleton } from "./sidebar-skeleton";
import { PageHeading, PageTitle } from "./page-title";

async function UserMenu() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return (
    <>
      <span className="text-sm text-muted-foreground">{user?.email}</span>
      <form action={logout}>
        <Button variant="outline" size="sm" type="submit">
          <LogOut /> Log out
        </Button>
      </form>
    </>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <Suspense fallback={<SidebarSkeleton />}><AppSidebar /></Suspense>
      <SidebarInset className="bg-muted/40">
        <header className="flex h-14 items-center gap-2 border-b bg-background px-4 shadow-xs">
          <SidebarTrigger />
          <Separator orientation="vertical" className="mx-1 h-4" />
          <Suspense fallback={null}><PageTitle /></Suspense>
          <div className="ml-auto flex items-center gap-3">
            <Suspense fallback={null}>
              <UserMenu />
            </Suspense>
          </div>
        </header>
        <main className="flex-1 p-6 lg:p-8"><Suspense fallback={null}><PageHeading /></Suspense>{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
