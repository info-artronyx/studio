'use client'
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Users, PlugZap, Bell, Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const navItems = [
    { href: '/dashboard/settings', label: 'User Management', icon: Users },
    { href: '/dashboard/settings/integrations', label: 'Integrations', icon: PlugZap },
    { href: '/dashboard/settings/notifications', label: 'Notifications', icon: Bell },
  ];

  return (
    <TooltipProvider>
      <div className="flex-1 space-y-6 pb-10">
          <div className="flex items-center gap-3 space-y-2">
              <div className="p-2 rounded-lg bg-primary/10 text-primary">
                <Settings2 className="h-6 w-6" />
              </div>
              <h2 className="text-3xl font-black uppercase tracking-tighter">Settings Hub</h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
              {/* Sidebar Navigation - Horizontal on Mobile, Vertical on Desktop */}
              <nav className="lg:col-span-1">
                  <Card className="border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                      <CardContent className="p-2">
                           <div className="hidden lg:flex flex-col space-y-1">
                              {navItems.map((item) => (
                                <Tooltip key={item.href}>
                                  <TooltipTrigger asChild>
                                    <Link href={item.href} className="w-full">
                                        <Button
                                            variant="ghost"
                                            className={cn(
                                                "w-full justify-start rounded-[3px] font-bold text-[10px] uppercase tracking-widest h-11 px-4 transition-all duration-300",
                                                pathname === item.href ? 'bg-primary/10 text-primary shadow-inner border-l-2 border-primary' : 'text-muted-foreground hover:bg-muted'
                                            )}
                                        >
                                            <item.icon className="mr-3 h-4 w-4 opacity-50" />
                                            {item.label}
                                        </Button>
                                    </Link>
                                  </TooltipTrigger>
                                  <TooltipContent side="right" className="bg-primary text-primary-foreground border-none font-bold text-[10px] uppercase">
                                    <p>{item.label}</p>
                                  </TooltipContent>
                                </Tooltip>
                              ))}
                          </div>

                          {/* Mobile Navigation */}
                          <div className="lg:hidden">
                            <ScrollArea className="w-full whitespace-nowrap">
                                <div className="flex w-max space-x-2 p-1">
                                    {navItems.map((item) => (
                                        <Link key={item.href} href={item.href}>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className={cn(
                                                    "rounded-[3px] font-bold text-[10px] uppercase tracking-widest h-10 px-4",
                                                    pathname === item.href ? 'bg-primary text-white shadow-lg' : 'bg-muted/50 text-muted-foreground'
                                                )}
                                            >
                                                <item.icon className="mr-2 h-3.5 w-3.5" />
                                                {item.label}
                                            </Button>
                                        </Link>
                                    ))}
                                </div>
                                <ScrollBar orientation="horizontal" />
                            </ScrollArea>
                          </div>
                      </CardContent>
                  </Card>
              </nav>

              <main className="lg:col-span-4">
                  <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                    {children}
                  </div>
              </main>
          </div>
      </div>
    </TooltipProvider>
    );
}
