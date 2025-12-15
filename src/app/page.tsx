'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { auth, db } from '@/lib/firebase';
import { signInWithEmailAndPassword, setPersistence, browserLocalPersistence, browserSessionPersistence } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Loader2, Eye, EyeOff } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import type { User, Reseller } from '@/types';

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!email || !password) {
        toast({
            variant: "destructive",
            title: "Login Failed",
            description: "Please enter both email and password.",
        });
        return;
      }
      setIsLoading(true);
      try {
          const persistenceType = rememberMe ? browserLocalPersistence : browserSessionPersistence;
          await setPersistence(auth, persistenceType);
          const userCredential = await signInWithEmailAndPassword(auth, email, password);
          
          const user = userCredential.user;
          const userDocRef = doc(db, "users", user.uid);
          let userDocSnap = await getDoc(userDocRef);

          if (!userDocSnap.exists()) {
              // If user doc doesn't exist, create it. This is a fallback for existing auth users.
              const isDefaultAdmin = user.email === 'info.artronyx@gmail.com';
              const newUser: Partial<User> = {
                  email: user.email || '',
                  name: user.displayName || user.email?.split('@')[0] || 'New User',
                  role: isDefaultAdmin ? 'Admin' : 'dropshipper', // Default new sign-ups to dropshipper
              };
              await setDoc(userDocRef, newUser);
              userDocSnap = await getDoc(userDocRef); // Re-fetch the document
          }

          const userData = userDocSnap.data() as User;
          
          toast({
              title: "Login Successful",
              description: "Welcome back!",
          });

          if (userData.role === 'dropshipper') {
              const resellerDocRef = doc(db, "dropshippers", user.uid);
              const resellerDocSnap = await getDoc(resellerDocRef);
              if (resellerDocSnap.exists() && resellerDocSnap.data().status === 'approved') {
                  router.push('/d');
              } else {
                  await auth.signOut();
                  toast({
                      variant: "destructive",
                      title: "Login Failed",
                      description: "Your account is pending approval or has been suspended.",
                  });
              }
          } else if (userData.role === 'Admin') {
              router.push('/dashboard');
          } else {
              await auth.signOut();
              toast({
                  variant: "destructive",
                  title: "Access Denied",
                  description: "You do not have permission to access this dashboard.",
              });
          }

      } catch (error: any) {
          console.error("Login Error:", error);
          let description = "An unknown error occurred. Please try again.";
          if (error.code === 'auth/invalid-credential' || error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
            description = "The email or password you entered is incorrect. Please try again.";
          } else if (error.code === 'auth/too-many-requests') {
            description = "Too many login attempts. Please try again later.";
          } else if (error.message) {
            description = error.message;
          }
          
          toast({
              variant: "destructive",
              title: "Login Failed",
              description: description,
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
                placeholder="your-email@example.com" 
                required 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className="h-12 text-base bg-background/50 border-primary/50 focus:border-secondary focus:ring-secondary text-foreground shadow-inner shadow-primary/20" 
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center">
                <Label htmlFor="password" className="text-foreground/80">Password</Label>
              </div>
              <div className="relative">
                <Input 
                  id="password" 
                  type={showPassword ? 'text' : 'password'}
                  required 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="h-12 text-base bg-background/50 border-primary/50 focus:border-secondary focus:ring-secondary text-foreground shadow-inner shadow-primary/20 pr-10" 
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 text-muted-foreground hover:bg-transparent"
                  onClick={() => setShowPassword(prev => !prev)}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  <span className="sr-only">{showPassword ? 'Hide password' : 'Show password'}</span>
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                     <Checkbox id="remember-me" checked={rememberMe} onCheckedChange={(checked) => setRememberMe(Boolean(checked))} />
                    <Label htmlFor="remember-me" className="text-sm font-normal text-muted-foreground">Remember me</Label>
                </div>
                <Link href="#" className="ml-auto inline-block text-sm text-primary hover:underline hover:text-secondary transition-colors" prefetch={false}>
                  Forgot password?
                </Link>
            </div>
            <Button 
                type="submit"
                className="w-full h-12 text-lg font-semibold text-primary-foreground"
                disabled={isLoading}
            >
                {isLoading ? <Loader2 className="mr-2 h-6 w-6 animate-spin" /> : 'Login'}
            </Button>
             <div className="mt-4 text-center text-sm">
                Don't have an account?{" "}
                <Link href="/register" className="underline text-primary">
                    Sign up
                </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
