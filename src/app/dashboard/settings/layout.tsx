
'use client'
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Users, PlugZap } from 'lucide-react';
import { cn } from '@/lib/utils';


export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const navItems = [
    { href: '/dashboard/settings', label: 'User Management', icon: Users },
    { href: '/dashboard/settings/integrations', label: 'Integrations', icon: PlugZap },
  ];

  return (
    <div className="flex-1 p-4 sm:p-8 pt-6 space-y-6">
        <div className="flex items-center justify-between space-y-2">
            <h2 className="text-2xl font-bold tracking-tight">Settings</h2>
        </div>
        <div className="grid lg:grid-cols-5 gap-6">
            <nav className="lg:col-span-1">
                <Card>
                    <CardContent className="p-2">
                         <div className="flex flex-col space-y-1">
                            {navItems.map((item) => (
                                <Link href={item.href} key={item.href}>
                                    <Button
                                        variant={pathname === item.href ? 'secondary' : 'ghost'}
                                        className="w-full justify-start"
                                    >
                                        <item.icon className="mr-2 h-4 w-4" />
                                        {item.label}
                                    </Button>
                                </Link>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </nav>
            <main className="lg:col-span-4">
                {children}
            </main>
        </div>
    </div>
    );
}
