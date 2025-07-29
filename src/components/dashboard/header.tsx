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
import { ArtronyxVisionIcon } from '@/components/icons';
import { BrainCircuit } from 'lucide-react';
import type { Order } from '@/types';
import InsightsDrawer from './insights-drawer';
import { useState } from 'react';

export default function Header({ orders }: { orders: Order[] }) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  
  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" className="flex items-center gap-2 text-lg font-semibold md:text-base" prefetch={false}>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <ArtronyxVisionIcon className="h-5 w-5" />
            </div>
            <span className="sr-only">Artronyx Vision</span>
          </Link>
          <h1 className="text-xl font-semibold font-headline">Artronyx Vision</h1>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <Button onClick={() => setIsDrawerOpen(true)} className="hidden sm:flex bg-primary hover:bg-primary/90">
            <BrainCircuit className="mr-2 h-4 w-4" />
            Generate Smart Insights
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="overflow-hidden rounded-full border-2 border-primary">
                <Avatar>
                  <AvatarImage src="https://placehold.co/32x32" alt="Admin" data-ai-hint="avatar user" />
                  <AvatarFallback>AD</AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Admin Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem>Settings</DropdownMenuItem>
              <DropdownMenuItem>Support</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/">Logout</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <InsightsDrawer isOpen={isDrawerOpen} setIsOpen={setIsDrawerOpen} orders={orders} />
    </>
  );
}
