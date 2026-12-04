"use client"

import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { ExternalLinkIcon, LogOutIcon, MoonIcon, SunIcon } from "lucide-react"
import { logout } from "@/app/actions"
import { NAV } from "@/components/app-sidebar"
import { HideValuesToggle } from "@/components/hide-values-toggle"
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export function TopBar({ sheetUrl }: { sheetUrl: string }) {
  const pathname = usePathname()
  const { resolvedTheme, setTheme } = useTheme()

  const group = NAV.find((g) => pathname.startsWith(g.base))
  const page = group?.items.find((i) => i.href === pathname)

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-sidebar/80 px-4 backdrop-blur">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-1/2 my-auto" />
      <Breadcrumb>
        <BreadcrumbList>
          {group && <BreadcrumbItem className="hidden md:block">{group.title}</BreadcrumbItem>}
          {group && page && <BreadcrumbSeparator className="hidden md:block" />}
          {page && (
            <BreadcrumbItem>
              <BreadcrumbPage>{page.title}</BreadcrumbPage>
            </BreadcrumbItem>
          )}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="ml-auto flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" asChild>
              <a href={sheetUrl} target="_blank" rel="noreferrer" aria-label="Open Google Sheet">
                <ExternalLinkIcon />
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Open Google Sheet</TooltipContent>
        </Tooltip>
        <HideValuesToggle />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Toggle theme"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <SunIcon className="hidden dark:block" />
          <MoonIcon className="dark:hidden" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Log out" onClick={() => logout()}>
          <LogOutIcon />
        </Button>
      </div>
    </header>
  )
}
