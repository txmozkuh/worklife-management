import { AppSidebar } from "@/components/app-sidebar"
import { TopBar } from "@/components/top-bar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <AppSidebar />
      {/* Content is a floating card like the sidebar: 12px from the screen edges, rounded, scrolls inside */}
      <SidebarInset className="m-3 h-[calc(100svh-1.5rem)] overflow-y-auto rounded-xl bg-sidebar shadow-panel ring-1 ring-sidebar-border md:ml-0">
        <TopBar sheetUrl="/sheet" />
        <div className="mx-auto w-full max-w-7xl flex-1 space-y-4 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}
