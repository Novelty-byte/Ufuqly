// The preloader (docs/design-notes.md section 5): once per session, about 1.2 s, never under reduced motion.
// It is CSS only (landing.css). This script runs before the first paint, so nothing flashes, and the page is
// already there underneath. The logo that comes together in the middle is the header's own, on its way up.
const START = `(function(){try{
if(matchMedia("(prefers-reduced-motion: reduce)").matches||sessionStorage.getItem("ufuqly-intro"))return;
sessionStorage.setItem("ufuqly-intro","1");
var h=document.documentElement;h.dataset.intro="";
setTimeout(function(){delete h.dataset.intro},1500);
}catch(e){}})()`;

export function Intro() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: START }} />
      <div aria-hidden className="intro">
        <i />
        <i />
      </div>
    </>
  );
}
