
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
import { useState } from 'react';
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '../ui/sheet';
import { cn } from '@/lib/utils';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { ThemeToggle } from './theme-toggle';

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export default function Header({ orders, navItems, settingsNav }: { orders: Order[], navItems: NavItem[], settingsNav: NavItem }) {
  const isMobile = useIsMobile();
  const pathname = usePathname();

  const allNavItems = [...navItems, settingsNav];
  
  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b border-border/50 bg-background/80 backdrop-blur-lg px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
          <Sheet>
            <SheetTrigger asChild>
              <Button size="icon" variant="outline" className="sm:hidden bg-transparent border-neon-cyan/50">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle Menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="sm:max-w-xs bg-background/80 backdrop-blur-lg border-r-neon-cyan/50">
              <SheetHeader className="sr-only">
                  <SheetTitle>Navigation Menu</SheetTitle>
                  <SheetDescription>Main navigation links for the dashboard.</SheetDescription>
              </SheetHeader>
              <nav className="grid gap-6 text-lg font-medium">
                <Link
                  href="/dashboard"
                  className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full text-lg font-gebola text-black md:text-base"
                   style={{ 
                    background: 'radial-gradient(circle, hsl(var(--neon-cyan)/0.8) 0%, hsl(var(--neon-magenta)/0.5) 100%)',
                    boxShadow: '0 0 15px hsl(var(--neon-cyan)/0.5)'
                  }}
                >
                  <span className="text-2xl transition-all group-hover:scale-110">a.</span>
                  <span className="sr-only">Artronyx Vision</span>
                </Link>
                {allNavItems.map(item => (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={cn("flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground", {
                      "text-primary font-semibold": pathname === item.href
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
           <ThemeToggle />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="overflow-hidden rounded-full border-2 border-neon-cyan hover:shadow-[0_0_15px_hsl(var(--neon-cyan)/0.8)] transition-shadow">
                <Avatar>
                  <AvatarImage src="https://placehold.co/32x32" alt="Admin" data-ai-hint="avatar user"/>
                  <AvatarFallback>AD</AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-background/80 backdrop-blur-lg border-neon-cyan/50">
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
    </>
  );
}

// Dummy useIsMobile hook for type-checking, since it exists in the project
const useIsMobile = () => {
    const [isMobile, setIsMobile] = useState(false);
    // In a real scenario, this would have a useEffect to check window size
    return isMobile;
};
