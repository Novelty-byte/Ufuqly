import { SiteHeader } from "@/components/site/site-header";

/** Every student page but the landing page, which has the header in its dark version. */
export default function StudentLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <div id="page" className="pt-(--site-header)">
        {children}
      </div>
    </>
  );
}
