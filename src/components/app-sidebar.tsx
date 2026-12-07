"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { BitcoinIcon, ChevronRightIcon, WalletIcon } from "lucide-react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"

export const NAV = [
  {
    title: "Cryptocurrency",
    icon: BitcoinIcon,
    base: "/crypto",
    items: [
      { title: "Overview", href: "/crypto/overview" },
      { title: "Dashboard", href: "/crypto/dashboard" },
      { title: "Tracking", href: "/crypto/tracking" },
    ],
  },
]

export function AppSidebar() {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()
  // on mobile the sidebar is an overlay — close it once a page is picked
  const close = () => setOpenMobile(false)
  return (
    <Sidebar collapsible="icon" variant="floating" className="**:data-[slot=sidebar-inner]:rounded-xl **:data-[slot=sidebar-inner]:shadow-panel">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/" onClick={close}>
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <WalletIcon className="size-4" />
                </div>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate font-semibold">Portfolio</span>
                  <span className="truncate text-xs text-muted-foreground">Synced with Google Sheets</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Assets</SidebarGroupLabel>
          <SidebarMenu>
            {NAV.map((group) => (
              <Collapsible key={group.title} defaultOpen className="group/collapsible" asChild>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton tooltip={group.title} isActive={pathname.startsWith(group.base)}>
                      <group.icon />
                      <span>{group.title}</span>
                      <ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-2">
                    <SidebarMenuSub>
                      {group.items.map((item) => (
                        <SidebarMenuSubItem key={item.href}>
                          <SidebarMenuSubButton isActive={pathname === item.href} asChild>
                            <Link href={item.href} onClick={close}>
                              <span>{item.title}</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  )
}
