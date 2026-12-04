/**
 * Hide balances: the eye button sets `data-hide-values` on <html> (remembered in localStorage),
 * and CSS swaps every <Private> value for "******". No React state, so server components can use
 * <Private> too, and HIDE_VALUES_SCRIPT applies it before first paint — values never flash on reload.
 * It's a screen-privacy switch: the real values are still in the page.
 */
export const HIDE_KEY = "hide-values"
export const HIDE_ATTR = "data-hide-values"

/** Inline in <head>, runs before paint. */
export const HIDE_VALUES_SCRIPT = `try{if(localStorage.getItem("${HIDE_KEY}")==="1")document.documentElement.setAttribute("${HIDE_ATTR}","")}catch(e){}`

export function Private({ children, mask = "******" }: { children: React.ReactNode; mask?: string }) {
  return (
    <>
      <span className="private-value">{children}</span>
      <span className="private-mask" aria-label="Hidden">
        {mask}
      </span>
    </>
  )
}
