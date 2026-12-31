"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

const pages = [
  ["/", "Overview"],
  ["/views", "Views"],
  ["/compare", "Compare"],
];

export function PaisaHeader({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <header className="topbar">
      <div className="wrap">
        <Link className="brand" href="/">
          <Image src="/icon.png" alt="" width={37} height={37} />
          Paisa
        </Link>
        <nav>
          {pages.map(([href, name]) => (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
            >
              {name}
            </Link>
          ))}
        </nav>
        <div className="tools">{children}</div>
      </div>
    </header>
  );
}
