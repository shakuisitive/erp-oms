import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-lg border border-zinc-200 p-6 dark:border-zinc-800">
        <h1 className="mb-4 text-xl font-semibold">Order Management</h1>
        <LoginForm />
      </div>
    </main>
  );
}
