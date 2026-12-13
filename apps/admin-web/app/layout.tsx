import type { Metadata } from "next";
import type { ReactNode, CSSProperties } from "react";
import { tokens } from "@vcc/design-tokens";
import { Frame } from "./shell";
import "./style.css";
export const metadata: Metadata = {
  title: "Vijayawada Civic Connect",
  description:
    "A corporator-assigned prototype for reporting and following up on municipal problems.",
};
export default function Layout({ children }: { children: ReactNode }) {
  const style = {
    "--paper": tokens.paper,
    "--ink": tokens.ink,
    "--muted": tokens.muted,
    "--accent": tokens.accent,
    "--rule": tokens.rule,
  } as CSSProperties;
  return (
    <html lang="en">
      <body style={style}>
        <Frame>{children}</Frame>
      </body>
    </html>
  );
}
