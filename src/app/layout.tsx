import type { Metadata } from "next";
import "./globals.css";
import "./styles/public.css";
import "./styles/workspace.css";
import "./styles/board.css";
import "./styles/dialogs.css";
import "./styles/responsive.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  icons: { icon: "/icon.svg" },
  title: "DevScale — Collaborative Project Management",
  description:
    "Plan team projects with shared boards, tasks, comments and workspaces.",
  keywords: [
    "project management",
    "kanban",
    "collaboration",
    "devscale",
    "team workspace",
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
