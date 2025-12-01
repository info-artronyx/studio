
'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { auth, db } from '@/lib/firebase';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    storeName: '',
    address: '',
    nidNumber: '',
    nidImageUrl: '',
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { name, email, password, phone, storeName, address, nidNumber } = formData;
    if (!name || !email || !password || !phone || !storeName || !address || !nidNumber) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill all required fields.' });
      return;
    }
    setIsLoading(true);

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      const userDocRef = doc(db, "users", user.uid);
      await setDoc(userDocRef, {
        name: name,
        email: email,
        phone: phone,
        role: "dropshipper",
        createdAt: serverTimestamp(),
      });

      const dropshipperDocRef = doc(db, "dropshippers", user.uid);
      await setDoc(dropshipperDocRef, {
        userId: user.uid,
        storeName: storeName,
        address: address,
        nidNumber: nidNumber,
        nidImageUrl: formData.nidImageUrl,
        joinedAt: serverTimestamp(),
      });
      
      toast({ title: 'Registration Successful', description: 'Your account has been created. Please log in.' });
      router.push('/');

    } catch (error: any) {
      console.error("Registration Error:", error);
      toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background p-4 sm:p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Create a Dropshipper Account</CardTitle>
          <CardDescription>Join our platform to start selling.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <Input id="name" name="name" required onChange={handleInputChange} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <Input id="email" name="email" type="email" required onChange={handleInputChange} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" name="password" type="password" required onChange={handleInputChange} />
              </div>
               <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input id="phone" name="phone" required onChange={handleInputChange} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="storeName">Store Name</Label>
                <Input id="storeName" name="storeName" required onChange={handleInputChange} />
              </div>
               <div className="space-y-2">
                <Label htmlFor="nidNumber">NID Number</Label>
                <Input id="nidNumber" name="nidNumber" required onChange={handleInputChange} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Full Address</Label>
              <Textarea id="address" name="address" required onChange={handleInputChange} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="nidImageUrl">NID Image URL (Optional)</Label>
                <Input id="nidImageUrl" name="nidImageUrl" placeholder="https://example.com/nid.jpg" onChange={handleInputChange} />
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Create Account'}
            </Button>
            <div className="mt-4 text-center text-sm">
                Already have an account?{" "}
                <Link href="/" className="underline text-primary">
                    Log in
                </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
