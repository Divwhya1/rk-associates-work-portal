import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RK Workspace | RK ASSOCIATES",
  icons: { icon: "/rk-logo.svg", apple: "/rk-logo.svg" },
  description: "Employee and task management portal for RK ASSOCIATES"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
