
'use client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background p-4 sm:p-6" style={{ backgroundImage: "url('/grid-bg.svg')", backgroundRepeat: 'no-repeat', backgroundSize: 'cover' }}>
      <Card className="w-full max-w-md shadow-2xl bg-black/80 backdrop-blur-sm border border-neon-cyan/30">
        <CardHeader className="text-center p-6 sm:p-8">
           <div className="mx-auto mb-6 flex h-auto w-auto items-center justify-center rounded-lg px-4 py-2 font-gebola">
                <span className="text-5xl text-white" style={{ textShadow: '0 0 10px hsl(var(--neon-cyan)), 0 0 20px hsl(var(--neon-magenta))' }}>a.</span>
           </div>
        </CardHeader>
        <CardContent className="px-6 sm:px-8 pb-6 sm:pb-8">
          <form className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-white/80" style={{ textShadow: '0 0 5px hsl(var(--primary)/70%)' }}>Email</Label>
              <Input 
                id="email" 
                type="email" 
                placeholder="admin@example.com" 
                required 
                defaultValue="admin@example.com" 
                className="h-12 text-base bg-black/50 border-neon-cyan/50 focus:border-neon-magenta focus:ring-neon-magenta text-white shadow-inner shadow-cyber-purple/20" 
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center">
                <Label htmlFor="password" className="text-white/80" style={{ textShadow: '0 0 5px hsl(var(--primary)/70%)' }}>Password</Label>
                <Link href="#" className="ml-auto inline-block text-sm text-neon-cyan hover:underline hover:text-neon-magenta transition-colors" prefetch={false}>
                  Forgot your password?
                </Link>
              </div>
              <Input 
                id="password" 
                type="password" 
                required 
                defaultValue="password" 
                className="h-12 text-base bg-black/50 border-neon-cyan/50 focus:border-neon-magenta focus:ring-neon-magenta text-white shadow-inner shadow-cyber-purple/20" 
              />
            </div>
            <Button 
                className="w-full h-12 text-lg font-semibold text-black bg-gradient-to-r from-neon-cyan via-electric-yellow to-neon-magenta hover:shadow-lg hover:shadow-neon-magenta/50 transition-all duration-300 transform hover:scale-105" 
                asChild
            >
                <Link href="/dashboard">Login</Link>
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
