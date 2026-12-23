import { SiteHeader } from "@/components/site/site-header";

/** Every student page but the landing page. */
export default function StudentLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <>
      <SiteHeader />
      <div id="page" className="page">
        {children}
      </div>
    </>
  );
}
