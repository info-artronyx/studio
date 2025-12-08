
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
import { Loader2, Copy, Rocket, FileText, Package, AlertTriangle, ShieldCheck, Video, Ship, UserX, Image as ImageIcon, BarChart2, ListChecks, UserPlus, FileSignature, ArrowRight, Store, Send } from 'lucide-react';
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
import { cn } from '@/lib/utils';

const PolicySection = ({ icon: Icon, title, children }: { icon: React.ElementType, title: string, children: React.ReactNode }) => (
    <div className="flex items-start gap-4">
        <Icon className="h-5 w-5 text-green-500 mt-1 flex-shrink-0" />
        <div>
            <h4 className="font-semibold font-headline">{title}</h4>
            <div className="text-sm text-muted-foreground mt-1 space-y-2 font-headline">{children}</div>
        </div>
    </div>
);


const InfoGraphicStep = ({ icon: Icon, title, description, step }: { icon: React.ElementType, title: string, description: string, step: number }) => (
    <div className="flex items-center gap-6">
        <div className="flex-shrink-0 h-16 w-16 rounded-full bg-green-500/10 border-2 border-green-500/30 flex items-center justify-center">
            <Icon className="h-8 w-8 text-green-500" />
        </div>
        <div>
            <p className="font-semibold text-lg text-foreground font-headline">{step}. {title}</p>
            <p className="text-muted-foreground font-headline">{description}</p>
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
      <main className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-6xl mx-auto">
            <div className="text-center mb-12">
                <h1 className="font-headline text-4xl md:text-5xl font-bold tracking-tight bg-gradient-to-r from-green-500 via-blue-500 to-green-500 text-transparent bg-clip-text">
                    স্টক ছাড়াই আপনার ব্যবসা শুরু করুন
                </h1>
                <p className="font-headline mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
                    প্রোডাক্ট, প্যাকেজিং, ডেলিভারি ও অর্ডার ম্যানেজমেন্টের দায়িত্ব আমাদের। আপনি শুধু সেল করুন, আর প্রফিট বুঝে নিন।
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
                <div className="space-y-8">
                     <Card className="bg-card/30">
                        <CardHeader>
                            <CardTitle className="font-headline flex items-center gap-2 text-2xl"><Rocket className="h-6 w-6 text-green-500" /> How It Works</CardTitle>
                            <CardDescription className="font-headline">Our dropshipping model in 5 simple steps.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                           <div className="space-y-8 pl-4 border-l-2 border-dashed border-green-500/30 relative">
                                <InfoGraphicStep step={1} icon={ListChecks} title="List Our Products" description="আমাদের প্রোডাক্ট আপনার অনলাইন স্টোর বা পেইজে লিস্ট করুন।" />
                                <InfoGraphicStep step={2} icon={UserPlus} title="Get Customer Orders" description="কাস্টমার আপনার কাছে পণ্য অর্ডার করবে এবং পেমেন্ট করবে।" />
                                <InfoGraphicStep step={3} icon={FileSignature} title="Place Order With Us" description="আপনি আমাদের ড্যাশবোর্ডে কাস্টমারের তথ্য দিয়ে অর্ডার প্লেস করবেন।" />
                                <InfoGraphicStep step={4} icon={Send} title="We Ship For You" description="আমরা সরাসরি আপনার কাস্টমারের কাছে পণ্য পৌঁছে দেব।" />
                                <InfoGraphicStep step={5} icon={BarChart2} title="You Earn Profit!" description="অর্ডার ডেলিভারি শেষে আপনার লাভ বুঝে নিন।" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="bg-card/30">
                        <CardHeader>
                            <CardTitle className="font-headline text-2xl">ড্রপশিপিং নীতিমালা</CardTitle>
                            <CardDescription className="font-headline">আমাদের সাথে কাজ করার আগে নিয়মাবলী ভালোভাবে পড়ে নিন।</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <Accordion type="single" collapsible className="w-full space-y-3">
                                <AccordionItem value="item-1" className="border-none">
                                    <AccordionTrigger className="p-4 rounded-lg bg-gradient-to-r from-muted to-background hover:no-underline data-[state=open]:from-green-500/20 data-[state=open]:to-blue-500/10 data-[state=open]:border-l-4 data-[state=open]:border-green-500">
                                        <p className="font-headline font-semibold text-left text-lg">
                                            নিয়মাবলী, বিক্রয় নীতি, এবং অর্ডার প্লেসমেন্ট
                                        </p>
                                    </AccordionTrigger>
                                    <AccordionContent className="space-y-6 pt-6 px-2">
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
                                    </AccordionContent>
                                </AccordionItem>
                                 <AccordionItem value="item-2" className="border-none">
                                    <AccordionTrigger className="p-4 rounded-lg bg-gradient-to-r from-muted to-background hover:no-underline data-[state=open]:from-blue-500/20 data-[state=open]:to-green-500/10 data-[state=open]:border-l-4 data-[state=open]:border-blue-500">
                                        <p className="font-headline font-semibold text-left text-lg">
                                            অর্ডার ম্যানেজমেন্ট, শিপিং, এবং রিটার্ন পলিসি
                                        </p>
                                    </AccordionTrigger>
                                    <AccordionContent className="space-y-6 pt-6 px-2">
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
                                    </AccordionContent>
                                </AccordionItem>
                                 <AccordionItem value="item-3" className="border-b-0 border-none">
                                    <AccordionTrigger className="p-4 rounded-lg bg-gradient-to-r from-muted to-background hover:no-underline data-[state=open]:from-red-500/10 data-[state=open]:to-yellow-500/10 data-[state=open]:border-l-4 data-[state=open]:border-red-500">
                                        <p className="font-headline font-semibold text-left text-lg">
                                            মার্কেটিং এবং আপনার ড্রপশিপার ড্যাশবোর্ড
                                        </p>
                                    </AccordionTrigger>
                                    <AccordionContent className="space-y-6 pt-6 px-2">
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
                </div>
                <div>
                     <Card className="w-full shadow-2xl bg-gradient-to-br from-red-500 to-red-700 text-white">
                        <CardHeader>
                            <CardTitle className="text-2xl">Create Your Dropshipper Account</CardTitle>
                            <CardDescription className="text-red-200">Join our platform to start selling today. It's free to get started!</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleRegister} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                <Label htmlFor="name">Full Name</Label>
                                <Input id="name" name="name" required onChange={handleInputChange} className="bg-white/10 border-white/30 placeholder:text-white/60" />
                                </div>
                                <div className="space-y-2">
                                <Label htmlFor="storeName">Store Name</Label>
                                <Input id="storeName" name="storeName" required onChange={handleInputChange} className="bg-white/10 border-white/30 placeholder:text-white/60" />
                                </div>
                                 <div className="space-y-2">
                                <Label htmlFor="email">Email Address</Label>
                                <Input id="email" name="email" type="email" required onChange={handleInputChange} className="bg-white/10 border-white/30 placeholder:text-white/60" />
                                </div>
                                <div className="space-y-2">
                                <Label htmlFor="phone">Phone Number</Label>
                                <Input id="phone" name="phone" required onChange={handleInputChange} className="bg-white/10 border-white/30 placeholder:text-white/60" />
                                </div>
                                <div className="space-y-2">
                                <Label htmlFor="password">Password</Label>
                                <Input id="password" name="password" type="password" required onChange={handleInputChange} className="bg-white/10 border-white/30 placeholder:text-white/60" />
                                </div>
                                <div className="space-y-2">
                                <Label htmlFor="confirmPassword">Confirm Password</Label>
                                <Input id="confirmPassword" name="confirmPassword" type="password" required onChange={handleInputChange} className="bg-white/10 border-white/30 placeholder:text-white/60" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="nidNumber">NID Number</Label>
                                <Input id="nidNumber" name="nidNumber" required onChange={handleInputChange} className="bg-white/10 border-white/30 placeholder:text-white/60" />
                            </div>
                             <div className="space-y-2">
                                <Label htmlFor="address">Full Address</Label>
                                <Textarea id="address" name="address" required onChange={handleInputChange} className="bg-white/10 border-white/30 placeholder:text-white/60" />
                            </div>
                             <div className="space-y-2">
                                <Label htmlFor="nidImageUrl">NID Image URL (Optional)</Label>
                                <Input id="nidImageUrl" name="nidImageUrl" placeholder="https://example.com/nid.jpg" onChange={handleInputChange} className="bg-white/10 border-white/30 placeholder:text-white/60" />
                            </div>

                            <Button type="submit" className="w-full bg-white text-red-600 hover:bg-gray-200 text-base font-semibold" disabled={isLoading}>
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Store className="mr-2 h-4 w-4" />}
                                Create My Store
                            </Button>
                            <div className="mt-4 text-center text-sm text-red-200">
                                Already have an account?{" "}
                                <Link href="/" className="underline hover:text-white">
                                    Log in
                                </Link>
                            </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>

            </div>
        </div>
      </main>
      
      <AlertDialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle className="font-headline">রেজিস্ট্রেশন সফল হয়েছে!</AlertDialogTitle>
                <AlertDialogDescription className="font-headline">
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
