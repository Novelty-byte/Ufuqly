/** A word that breaks into slices for a moment under the mouse, then is itself again (globals.css, "Glitch"). */
export function Glitch({ children }: { children: string }) {
  return (
    <span className="glitch" data-text={children}>
      {children}
    </span>
  );
}
