import { Brand } from "../ui";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="account">
      <div>
        <Brand />
        {children}
      </div>
    </main>
  );
}
