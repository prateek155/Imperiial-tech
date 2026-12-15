import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

type ActionLinkProps = {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "text";
  external?: boolean;
};

export function ActionLink({
  href,
  children,
  variant = "primary",
  external = false,
}: ActionLinkProps) {
  const className = `action-link action-link-${variant}`;
  const icon = external ? (
    <ArrowUpRight aria-hidden="true" size={17} />
  ) : (
    <ArrowRight aria-hidden="true" size={17} />
  );

  if (external) {
    return (
      <a className={className} href={href} rel="noreferrer" target="_blank">
        {children}{icon}
      </a>
    );
  }

  return (
    <Link className={className} href={href}>
      {children}{icon}
    </Link>
  );
}
