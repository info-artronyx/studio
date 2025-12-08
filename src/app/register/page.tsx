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
import { Loader2, Copy, Rocket, FileText, Package, AlertTriangle, ShieldCheck, Video, Ship, UserX, Image as ImageIcon, BarChart2 } from 'lucide-react';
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
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';

const PolicySection = ({ icon: Icon, title, children }: { icon: React.ElementType, title: string, children: React.ReactNode }) => (
    <div className="flex items-start gap-4">
        <Icon className="h-5 w-5 text-primary mt-1 flex-shrink-0" />
        <div>
            <h4 className="font-semibold">{title}</h4>
            <div className="text-sm text-muted-foreground mt-1 space-y-2">{children}</div>
        </div>
    </div>
);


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
      <main className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 sm:p-6">
        
        <Card className="w-full max-w-4xl mb-8">
            <CardHeader>
                <div className="flex items-center gap-3">
                    <Rocket className="h-6 w-6 text-primary" />
                    <CardTitle>Dropshipping in Bangladesh</CardTitle>
                </div>
                <CardDescription>ডিজিটাল মার্কেটারদের জন্য ঝামেলাহীন ড্রপশিপিং সমাধান।</CardDescription>
            </CardHeader>
            <CardContent>
                <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="item-1">
                    <AccordionTrigger>
                       <p className="font-semibold">
                          স্টক ছাড়াই ব্যবসা করুন — প্রোডাক্ট, প্যাকেজিং, ডেলিভারি ও অর্ডার ম্যানেজমেন্ট আমাদের দায়িত্ব।
                          আপনি শুধু সেল করুন, প্রফিট বুঝে নিন। ✅
                       </p>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-4 pt-4">
                        <PolicySection icon={FileText} title="নিয়মাবলী">
                            <p>🔹 প্রথম ৩টি অর্ডার ডেলিভারি হওয়া পর্যন্ত কোনো Join Fee লাগবে না।</p>
                            <p>🔹 ৩টি সফল অর্ডারের পরে স্বাভাবিক Join Fee প্রযোজ্য হবে।</p>
                            <p>🔹 ভুল তথ্য দিয়ে রেজিস্ট্রেশন করলে সদস্যপদ বাতিল হতে পারে।</p>
                        </PolicySection>
                         <PolicySection icon={BarChart2} title="প্রাইসিং ও বিক্রয় নীতি">
                            <p>💰 ড্রপশিপারকে অবশ্যই আমাদের নির্ধারিত মিনিমাম সেলিং প্রাইস (MSRP) ফলো করতে হবে।</p>
                            <p>❌ বাজার নষ্ট করার মতো দাম কমানো বা প্রতিযোগিতামূলক আন্ডারকাটিং নিষিদ্ধ।</p>
                            <p>🔍 প্রোডাক্ট সম্পর্কিত ভুল/ভ্রান্ত তথ্য ছড়ানো যাবে না।</p>
                        </PolicySection>
                         <PolicySection icon={Package} title="অর্ডার প্লেসমেন্ট নিয়ম">
                            <p>📝 কাস্টমারের পুরো তথ্য পাঠাতে হবে: নাম, ফোন, ঠিকানা, প্রোডাক্ট ভ্যারিয়েন্ট।</p>
                            <p>💳 অর্ডারের আগে ফুল পেমেন্ট কনফার্ম থাকতে হবে অথবা মিনিমাম ২০০ টাকা অগ্রীম পেমেন্ট করতে হবে।</p>
                            <p>⚠️ ভুল ঠিকানা বা ভুল তথ্য দিলে ডেলিভারি সমস্যার জন্য ড্রপশিপার দায়ী। এবং ২০০ টাকা পেনাল্টিস্বরূপ কেটে নেওয়া হবে।</p>
                        </PolicySection>
                        <PolicySection icon={ShieldCheck} title="অর্ডার ম্যানেজমেন্ট ব্যবস্থা">
                            <p>সব অর্ডার যাবে আমাদের POS System-এ, যেখানে থাকবে:</p>
                            <ul className="list-disc pl-5">
                                <li>🧾 Branding সহ Invoice Printing</li>
                                <li>🧮 নিজের order profile</li>
                                <li>📂 order history অটোমেটেডভাবে সংরক্ষণ</li>
                            </ul>
                        </PolicySection>
                        <PolicySection icon={Ship} title="শিপিং ও ডেলিভারি">
                             <p>🚚 ডেলিভারি সময় সাধারণত ১–৫ দিন (এলাকা অনুযায়ী)।</p>
                             <p>📦 কুরিয়ার চার্জ কাস্টমার/ড্রপশিপারের উপরে নির্ভর করবে।</p>
                             <p>⏳ কুরিয়ার দেরির দায় ARTRONYX বহন করবে না।</p>
                             <p>🔐 COD শর্ত: কাস্টমার পণ্য না নিলে রিটার্ন চার্জ ড্রপশিপার বহন করবে।</p>
                        </PolicySection>
                         <PolicySection icon={AlertTriangle} title="রিটার্ন ও রিফান্ড পলিসি">
                              <p>♻️ রিটার্ন গ্রহণযোগ্য শুধুমাত্র: ◾ ত্রুটিপূর্ণ প্রোডাক্ট ◾ ভুল প্রোডাক্ট ◾ ড্যামেজ অবস্থায় পাওয়া</p>
                              <p className="font-semibold">*উপরোক্ত সবগুলোর ক্ষেত্রে আনবক্সিং ভিডিও প্রযোজ্য হবে।  নাহয় পেনাল্টি হিসেবে ২০০ টাকা কেটে নেওয়া হবে।</p>
                              <p>❌ Change of mind এর কারণে রিটার্ন গ্রহণযোগ্য নয়।</p>
                              <p>🛑 ফেক প্রুফ বা মিথ্যা দাবি করলে ড্রপশিপারশিপ স্থায়ীভাবে বাতিল হবে।</p>
                        </PolicySection>
                         <PolicySection icon={ImageIcon} title="মার্কেটিং ও কনটেন্ট ব্যবহার">
                            <p>📸 আমাদের প্রোডাক্ট ছবি/ভিডিও ব্যবহার করা যাবে।</p>
                            <p>🎯 বিজ্ঞাপনের খরচ ড্রপশিপারকে নিজে বহন করতে হবে।</p>
                        </PolicySection>
                        <PolicySection icon={UserX} title="ড্রপশিপার ড্যাশবোর্ডে">
                            <p>📊 প্রফিট–লস</p>
                            <p>📦 মোট অর্ডার</p>
                            <p>❌ ক্যান্সেলেশন রিপোর্ট</p>
                            <p>🔽 সরাসরি ওয়েবসাইট থেকেই অর্ডার প্লেসের সুবিধা।</p>
                        </PolicySection>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
            </CardContent>
        </Card>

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