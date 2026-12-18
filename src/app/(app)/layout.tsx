import Link from "next/link";
import { logout } from "../login/actions";

// Sections not built yet are shown disabled.
const NAV = [
  { label: "Inventory" },
  { label: "Goods receipts" },
  { label: "Stock transfers" },
  { label: "Orders" },
  { label: "Fulfilments" },
  { label: "Products", href: "/products" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center gap-6 border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
        <nav className="flex flex-1 flex-wrap gap-4 text-sm">
          {NAV.map((item) =>
            item.href ? (
              <Link key={item.label} href={item.href} className="font-medium hover:underline">
                {item.label}
              </Link>
            ) : (
              <span key={item.label} aria-disabled="true" title="Coming soon" className="cursor-not-allowed text-zinc-400">
                {item.label}
              </span>
            ),
          )}
        </nav>
        <form action={logout}>
          <button className="text-sm hover:underline">Log out</button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 p-6">{children}</main>
    </div>
  );
}
