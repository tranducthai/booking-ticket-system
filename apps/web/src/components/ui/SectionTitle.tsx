import type { ElementType, ReactNode } from "react";

/** The buyer site's section title: a short dark bar over the name in capitals (home category rows, artists). */
export function SectionTitle({ children, as: Tag = "h2" }: { children: ReactNode; as?: ElementType }) {
  return (
    <div>
      <span aria-hidden className="block h-1 w-8 rounded-full bg-ink-900" />
      <Tag className="mt-2.5 text-xl font-extrabold uppercase tracking-wide text-ink-900">{children}</Tag>
    </div>
  );
}
