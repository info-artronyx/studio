
'use client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background p-4 sm:p-6">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center p-6 sm:p-8">
           <div className="mx-auto mb-6 flex h-auto w-auto items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-white shadow-lg font-gebola">
            <span className="text-5xl text-white">artronyx</span><span className="text-5xl text-white">.</span>
          </div>
        </CardHeader>
        <CardContent className="px-6 sm:px-8 pb-6 sm:pb-8">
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
            <Link href="/dashboard" className="block w-full pt-2">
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
