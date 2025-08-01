
'use client';
import Link from 'next/link';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BrainCircuit, Menu, type LucideIcon } from 'lucide-react';
import type { Order } from '@/types';
import InsightsDrawer from './insights-drawer';
import { useState } from 'react';
import {
  Drawer,
  DrawerContent,
  DrawerTrigger,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer"
import { useIsMobile } from '@/hooks/use-mobile';
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '../ui/sheet';
import { cn } from '@/lib/utils';
import { usePathname } from 'next/navigation';
import Image from 'next/image';

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export default function Header({ orders, navItems, settingsNav }: { orders: Order[], navItems: NavItem[], settingsNav: NavItem }) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const isMobile = useIsMobile();
  const pathname = usePathname();

  const allNavItems = [...navItems, settingsNav];
  
  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
          <Sheet>
            <SheetTrigger asChild>
              <Button size="icon" variant="outline" className="sm:hidden">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle Menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="sm:max-w-xs">
              <SheetHeader className="sr-only">
                  <SheetTitle>Navigation Menu</SheetTitle>
                  <SheetDescription>Main navigation links for the dashboard.</SheetDescription>
              </SheetHeader>
              <nav className="grid gap-6 text-lg font-medium">
                <Link
                  href="/dashboard"
                  className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:text-base"
                >
                  <Image src="https://drive.google.com/uc?export=view&id=1mYLwYYUBRJSMEM9jm1TroxIiAKLWB-CE" alt="Artronyx Logo" width={28} height={28} className="transition-all group-hover:scale-110" data-ai-hint="logo" />
                  <span className="sr-only">Artronyx Vision</span>
                </Link>
                {allNavItems.map(item => (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={cn("flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground", {
                      "text-foreground": pathname === item.href
                    })}
                  >
                    <item.icon className="h-5 w-5" />
                    {item.label}
                  </Link>
                ))}
              </nav>
            </SheetContent>
          </Sheet>

        <div className="ml-auto flex items-center gap-2 sm:gap-4">
           {isMobile ? (
             <Drawer open={isDrawerOpen} onOpenChange={setIsDrawerOpen}>
              <DrawerTrigger asChild>
                <Button size="icon" variant="outline">
                    <BrainCircuit className="h-4 w-4" />
                    <span className="sr-only">Generate Insights</span>
                </Button>
              </DrawerTrigger>
              <DrawerContent>
                 <DrawerHeader>
                  <DrawerTitle>Smart Insights Generator</DrawerTitle>
                  <DrawerDescription>
                    Use AI to analyze your current business data and get actionable marketing suggestions.
                  </DrawerDescription>
                </DrawerHeader>
                 <div className="p-4">
                    <InsightsDrawer isOpen={isDrawerOpen} setIsOpen={setIsDrawerOpen} orders={orders} />
                 </div>
              </DrawerContent>
            </Drawer>
           ) : (
            <Button onClick={() => setIsDrawerOpen(true)} className="hidden sm:flex bg-primary hover:bg-primary/90">
              <BrainCircuit className="mr-2 h-4 w-4" />
              Generate Smart Insights
            </Button>
           )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="overflow-hidden rounded-full border-2 border-primary">
                <Avatar>
                  <AvatarImage src="https://placehold.co/32x32" alt="Admin" data-ai-hint="avatar user"/>
                  <AvatarFallback>AD</AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Admin Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link href="/dashboard/settings">Settings</Link></DropdownMenuItem>
              <DropdownMenuItem>Support</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/">Logout</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
       {!isMobile && <InsightsDrawer isOpen={isDrawerOpen} setIsOpen={setIsDrawerOpen} orders={orders} />}
    </>
  );
}
