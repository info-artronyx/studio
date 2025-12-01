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
import { doc, setDoc, serverTimestamp, collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { Loader2, Copy } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [dashboardLink, setDashboardLink] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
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
  
  const handleCopyLink = () => {
    navigator.clipboard.writeText(dashboardLink);
    toast({ title: "Copied!", description: "Dashboard link copied to clipboard." });
  };


  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { name, email, password, confirmPassword, phone, storeName, address, nidNumber } = formData;

    if (!name || !email || !password || !phone || !storeName || !address || !nidNumber) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill all required fields.' });
      return;
    }
    if (password !== confirmPassword) {
      toast({ variant: 'destructive', title: 'Error', description: 'Passwords do not match.' });
      return;
    }
     if (password.length < 6) {
      toast({ variant: 'destructive', title: 'Error', description: 'Password must be at least 6 characters long.' });
      return;
    }
    setIsLoading(true);

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      const dropshippersRef = collection(db, "dropshippers");
      const q = query(dropshippersRef, orderBy("dropshipperId", "desc"), limit(1));
      const querySnapshot = await getDocs(q);
      let newDropshipperId = "202110";
      if (!querySnapshot.empty) {
          const lastDropshipper = querySnapshot.docs[0].data();
          if (lastDropshipper.dropshipperId && !isNaN(Number(lastDropshipper.dropshipperId))) {
              newDropshipperId = (Number(lastDropshipper.dropshipperId) + 1).toString();
          }
      }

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
        dropshipperId: newDropshipperId,
        storeName: storeName,
        address: address,
        nidNumber: nidNumber,
        nidImageUrl: formData.nidImageUrl,
        joinedAt: serverTimestamp(),
      });
      
      toast({ title: 'Registration Successful', description: `Your account has been created with ID ${newDropshipperId}.` });
      
      const link = `${window.location.origin}/d`;
      setDashboardLink(link);
      setShowSuccessDialog(true);

    } catch (error: any) {
      console.error("Registration Error:", error);
      let description = "An unknown error occurred.";
      if (error.code === 'auth/email-already-in-use') {
        description = "This email address is already in use by another account.";
      } else if (error.message) {
        description = error.message;
      }
      toast({ variant: 'destructive', title: 'Registration Failed', description: description });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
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
                  <Label htmlFor="confirmPassword">Confirm Password</Label>
                  <Input id="confirmPassword" name="confirmPassword" type="password" required onChange={handleInputChange} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input id="phone" name="phone" required onChange={handleInputChange} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="storeName">Store Name</Label>
                  <Input id="storeName" name="storeName" required onChange={handleInputChange} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="nidNumber">NID Number</Label>
                <Input id="nidNumber" name="nidNumber" required onChange={handleInputChange} />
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
      
      <AlertDialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>রেজিস্ট্রেশন সফল হয়েছে!</AlertDialogTitle>
                <AlertDialogDescription>
                    আপনার ড্যাশবোর্ড লিংকটি কপি করে সেইভ করে রাখুন, যাতে হারিয়ে না যায়। এই লিংক এ গিয়ে লগ-ইন করুন।
                </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex w-full items-center space-x-2 my-4">
                <Input value={dashboardLink} readOnly />
                <Button type="button" size="icon" onClick={handleCopyLink}>
                    <Copy className="h-4 w-4" />
                </Button>
            </div>
            <AlertDialogFooter>
                <AlertDialogAction onClick={() => router.push('/')}>
                  Login
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
