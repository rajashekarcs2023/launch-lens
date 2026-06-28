import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "LaunchLens — QA for AI agent launches",
  description:
    "LaunchLens: a Gemini Computer Use QA agent that tests an AI agent launch against seeded Slack requirements and a shared-chat reference flow.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="app-header">
          <div className="container header-inner">
            <span className="logo-dot" aria-hidden />
            <div>
              <h1 className="app-title">
                LaunchLens{" "}
                <span className="app-title-sep">— QA for AI agent launches</span>
              </h1>
              <p className="app-subtitle">
                Gemini Computer Use launch-readiness for @ai-photo-hunt
              </p>
            </div>
          </div>
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
