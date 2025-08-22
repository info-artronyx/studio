
'use client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background p-4 sm:p-6">
      <Card className="w-full max-w-md shadow-2xl bg-black/50 backdrop-blur-sm border border-cyber-purple/20">
        <CardHeader className="text-center p-6 sm:p-8">
           <div className="mx-auto mb-6 flex h-auto w-auto items-center justify-center rounded-lg px-4 py-2 font-gebola">
                <span className="text-5xl text-white" style={{ textShadow: '0 0 10px hsl(var(--neon-red)), 0 0 20px hsl(var(--neon-red))' }}>a.</span>
           </div>
        </CardHeader>
        <CardContent className="px-6 sm:px-8 pb-6 sm:pb-8">
          <form className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-white/80" style={{ textShadow: '0 0 5px hsl(var(--cyber-purple)/50%)' }}>Email</Label>
              <Input 
                id="email" 
                type="email" 
                placeholder="admin@example.com" 
                required 
                defaultValue="admin@example.com" 
                className="h-12 text-base bg-transparent border-cyber-purple/50 focus:border-electric-cyan focus:ring-electric-cyan text-white shadow-inner shadow-cyber-purple/10" 
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center">
                <Label htmlFor="password" className="text-white/80" style={{ textShadow: '0 0 5px hsl(var(--cyber-purple)/50%)' }}>Password</Label>
                <Link href="#" className="ml-auto inline-block text-sm text-electric-cyan hover:underline hover:text-neon-blue transition-colors" prefetch={false}>
                  Forgot your password?
                </Link>
              </div>
              <Input 
                id="password" 
                type="password" 
                required 
                defaultValue="password" 
                className="h-12 text-base bg-transparent border-cyber-purple/50 focus:border-electric-cyan focus:ring-electric-cyan text-white shadow-inner shadow-cyber-purple/10" 
              />
            </div>
            <Button 
                className="w-full h-12 text-lg font-semibold text-white bg-gradient-to-r from-neon-blue via-cyber-purple to-electric-cyan hover:shadow-lg hover:shadow-cyber-purple/50 transition-all duration-300 transform hover:scale-105" 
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
