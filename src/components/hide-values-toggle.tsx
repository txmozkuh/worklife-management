"use client"

import { EyeIcon, EyeOffIcon } from "lucide-react"
import { HIDE_ATTR, HIDE_KEY } from "@/components/private-value"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** Eye button in the top bar: hides every <Private> value as ****** (see private-value.tsx). */
export function HideValuesToggle() {
  const toggle = () => {
    const html = document.documentElement
    const hide = !html.hasAttribute(HIDE_ATTR)
    html.toggleAttribute(HIDE_ATTR, hide)
    try {
      localStorage.setItem(HIDE_KEY, hide ? "1" : "0")
    } catch {}
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Hide or show balances" onClick={toggle}>
          {/* icon follows the <html> attribute, so it's right from the first paint */}
          <EyeIcon className="in-data-hide-values:hidden" />
          <EyeOffIcon className="hidden in-data-hide-values:block" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Hide or show balances</TooltipContent>
    </Tooltip>
  )
}
