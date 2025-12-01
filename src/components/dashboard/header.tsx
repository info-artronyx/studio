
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
import { Menu, type LucideIcon } from 'lucide-react';
import type { Order, User } from '@/types';
import { useState } from 'react';
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { usePathname, useRouter } from 'next/navigation';
import Image from 'next/image';
import { ThemeToggle } from './theme-toggle';
import { auth } from '@/lib/firebase';
import { signOut } from 'firebase/auth';
import { useToast } from '@/hooks/use-toast';

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

type HeaderProps = {
  orders: Order[];
  navItems: NavItem[];
  settingsNav: NavItem | null;
  user: User | null;
};

export default function Header({ orders, navItems, settingsNav, user }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    try {
        await signOut(auth);
        toast({ title: "Logged Out", description: "You have been successfully logged out." });
        router.push('/');
    } catch (error) {
        console.error("Logout Error:", error);
        toast({ variant: 'destructive', title: "Logout Failed", description: "An error occurred while logging out." });
    }
  };

  const allNavItems = settingsNav ? [...navItems, settingsNav] : navItems;
  
  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background/80 backdrop-blur-lg px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
        {user?.role !== 'dropshipper' && (
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button size="icon" variant="outline" className="sm:hidden bg-transparent">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle Menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="sm:max-w-xs bg-background/80 backdrop-blur-lg">
              <SheetHeader className="sr-only">
                  <SheetTitle>Navigation Menu</SheetTitle>
                  <SheetDescription>Main navigation links for the dashboard.</SheetDescription>
              </SheetHeader>
              <nav className="grid gap-6 text-lg font-medium">
                <Link
                  href="/dashboard"
                  className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full text-lg font-gebola text-primary-foreground md:text-base bg-primary"
                   onClick={() => setIsMobileMenuOpen(false)}
                >
                  <span className="text-xl transition-all group-hover:scale-110">a.</span>
                  <span className="sr-only">Artronyx Vision</span>
                </Link>
                {allNavItems.map(item => (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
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
        )}

        <div className="ml-auto flex items-center gap-2 sm:gap-4">
           <ThemeToggle />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="overflow-hidden rounded-full border-2 border-primary hover:shadow-[0_0_15px_hsl(var(--primary)/0.8)] transition-shadow">
                <Avatar>
                  <AvatarImage src={user?.avatarUrl} alt={user?.name} />
                  <AvatarFallback>{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-background/80 backdrop-blur-lg">
              <DropdownMenuLabel>{user?.name || 'My Account'}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {settingsNav && <DropdownMenuItem asChild><Link href="/dashboard/settings">Settings</Link></DropdownMenuItem>}
              <DropdownMenuItem asChild>
                <a href="https://wa.me/8801615923340" target="_blank" rel="noopener noreferrer">Support</a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout}>
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </>
  );
}
