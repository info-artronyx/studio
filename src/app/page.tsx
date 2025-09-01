
'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { auth } from '@/lib/firebase';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { Loader2 } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState('admin@example.com');
  const [password, setPassword] = useState('password');
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setIsLoading(true);
      try {
          await signInWithEmailAndPassword(auth, email, password);
          toast({
              title: "Login Successful",
              description: "Welcome back!",
          });
          router.push('/dashboard');
      } catch (error: any) {
          console.error("Login Error:", error);
          toast({
              variant: "destructive",
              title: "Login Failed",
              description: error.message || "Please check your credentials and try again.",
          });
      } finally {
          setIsLoading(false);
      }
  };

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background p-4 sm:p-6 transition-colors duration-500">
      <Card className="w-full max-w-md shadow-2xl bg-card border-primary/30 backdrop-blur-xl">
        <CardHeader className="text-center p-6 sm:p-8">
           <div className="mx-auto mb-6 flex h-auto w-auto items-center justify-center rounded-lg px-4 py-2 font-gebola">
                <span className="text-5xl text-primary">a.</span>
           </div>
        </CardHeader>
        <CardContent className="px-6 sm:px-8 pb-6 sm:pb-8">
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-foreground/80">Email</Label>
              <Input 
                id="email" 
                type="email" 
                placeholder="admin@example.com" 
                required 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 text-base bg-background/50 border-primary/50 focus:border-secondary focus:ring-secondary text-foreground shadow-inner shadow-primary/20" 
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center">
                <Label htmlFor="password" className="text-foreground/80">Password</Label>
                <Link href="#" className="ml-auto inline-block text-sm text-primary hover:underline hover:text-secondary transition-colors" prefetch={false}>
                  Forgot your password?
                </Link>
              </div>
              <Input 
                id="password" 
                type="password" 
                required 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12 text-base bg-background/50 border-primary/50 focus:border-secondary focus:ring-secondary text-foreground shadow-inner shadow-primary/20" 
              />
            </div>
            <Button 
                type="submit"
                className="w-full h-12 text-lg font-semibold text-primary-foreground"
                disabled={isLoading}
            >
                {isLoading ? <Loader2 className="mr-2 h-6 w-6 animate-spin" /> : 'Login'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
