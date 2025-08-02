
'use client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import Image from 'next/image';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-gray-100 dark:bg-gray-950 p-4">
      <Card className="w-full max-w-md shadow-2xl border-t-4 border-primary">
        <CardHeader className="text-center p-8">
          <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-[5%] bg-red-600 text-white shadow-lg font-gebola">
            <span className="text-8xl">a.</span>
          </div>
          <CardTitle className="font-headline text-3xl font-light tracking-tight">ARTRONYX |  CRM+POS</CardTitle>
          <CardDescription className="text-base pt-1">Admin login to access your dashboard</CardDescription>
        </CardHeader>
        <CardContent className="px-8 pb-8">
          <form className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" placeholder="admin@example.com" required defaultValue="admin@example.com" className="h-12 text-base" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center">
                <Label htmlFor="password">Password</Label>
                <Link href="#" className="ml-auto inline-block text-sm text-primary hover:underline" prefetch={false}>
                  Forgot your password?
                </Link>
              </div>
              <Input id="password" type="password" required defaultValue="password" className="h-12 text-base" />
            </div>
            <Link href="/dashboard" className="w-full">
              <Button className="w-full h-12 text-lg font-semibold" type="button">
                Login
              </Button>
            </Link>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
