
'use client';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { auth, db, storage } from '@/lib/firebase';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, serverTimestamp, collection, query, orderBy, limit, getDocs, getDoc } from 'firebase/firestore';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { Loader2, Copy, Rocket, FileText, Package, AlertTriangle, ShieldCheck, Video, Ship, UserX, Image as ImageIcon, BarChart2, ListChecks, UserPlus, FileSignature, ArrowRight, Store, Send, HandCoins, User, Phone, MapPin, Eye, EyeOff, Lock, Camera, CheckCircle, XCircle, ShoppingCart, Box, Truck, Mail } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from '@/lib/utils';

const roadmapSteps = [
    { icon: UserPlus, title: "অ্যাকাউন্ট নিবন্ধন করুন", description: "আপনার ড্রপশিপার অ্যাকাউন্ট তৈরি করতে ফর্মটি পূরণ করুন।" },
    { icon: Package, title: "প্রোডাক্ট কন্টেন্ট গ্রহণ করুন", description: "আমাদের উন্নত মানের পণ্যের ছবি, ভিডিও এবং বিবরণ ব্যবহার করার সুযোগ পান।" },
    { icon: ShoppingCart, title: "কাস্টমার অর্ডার গ্রহণ করুন", description: "আপনার প্ল্যাটফর্মে পণ্য মার্কেটিং করুন এবং কাস্টমারের কাছ থেকে অর্ডার নিন।" },
    { icon: FileText, title: "ড্যাশবোর্ডের মাধ্যমে অর্ডার সাবমিট করুন", description: "আপনার কাস্টমারের অর্ডারটি আমাদের ডেডিকেটেড ড্যাশবোর্ডের মাধ্যমে প্লেস করুন।" },
    { icon: Box, title: "ARTRONYX প্যাকিং ও শিপিং", description: "আমরা আপনার জন্য ইনভেন্টরি, প্যাকেজিং এবং ব্র্যান্ডিংয়ের সব দায়িত্ব পালন করব।" },
    { icon: Truck, title: "পণ্য ডেলিভারি", description: "আমাদের বিশ্বস্ত কুরিয়ার পার্টনাররা আপনার কাস্টমারের দোরগোড়ায় পণ্য পৌঁছে দেবে।" },
    { icon: HandCoins, title: "আপনার প্রফিট গ্রহণ করুন", description: "অর্ডার সম্পন্ন হওয়ার সাথে সাথে আপনার প্রফিট অ্যাকাউন্টে যোগ হয়ে যাবে এবং আপনি তা উত্তোলন করতে পারবেন।" },
];

const RoadmapStep = ({ icon: Icon, title, description, isLast }: { icon: React.ElementType, title: string, description: string, isLast?: boolean }) => (
    <div className="relative flex items-start">
        <div className={cn("flex-shrink-0 h-16 w-16 rounded-full bg-background border-2 border-primary/20 flex items-center justify-center z-10", "animate-step-appear")}>
            <Icon className="h-8 w-8 text-primary" />
        </div>
        {!isLast && <div className="absolute left-8 top-16 h-full border-l-2 border-dashed border-primary/30 animate-line-draw" />}
        <div className="ml-6">
            <h3 className="font-semibold text-lg text-foreground">{title}</h3>
            <p className="text-muted-foreground mt-1">{description}</p>
        </div>
    </div>
);

const IconInput = ({ icon: Icon, id, ...props }: React.ComponentProps<typeof Input> & { icon: React.ElementType }) => (
    <div className="relative">
        <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
        <Input id={id} className="pl-10" {...props} />
    </div>
);


export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [dashboardLink, setDashboardLink] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [isCouponValid, setIsCouponValid] = useState<boolean | null>(null);
  const [isCheckingCoupon, setIsCheckingCoupon] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    storeName: '',
    address: '',
    nidNumber: '',
    nidImage: null as File | null,
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFormData(prev => ({ ...prev, nidImage: e.target.files![0] }));
    }
  };
  
  const checkCoupon = async () => {
      if (!couponCode) {
          setIsCouponValid(false);
          return;
      }
      setIsCheckingCoupon(true);
      try {
          const couponRef = doc(db, 'coupons', couponCode);
          const couponSnap = await getDoc(couponRef);
          if (couponSnap.exists() && couponSnap.data().isActive) {
              setIsCouponValid(true);
          } else {
              setIsCouponValid(false);
          }
      } catch (error) {
          setIsCouponValid(false);
      } finally {
          setIsCheckingCoupon(false);
      }
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { name, email, password, confirmPassword, phone, storeName, address, nidNumber, nidImage } = formData;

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

      let nidImageUrl = '';
      if (nidImage) {
          const storageRef = ref(storage, `nid_images/${user.uid}/${nidImage.name}`);
          const uploadTask = await uploadString(ref(storageRef), await nidImage.arrayBuffer().then(buf => new TextDecoder('utf-8').decode(buf)), 'base64');
          nidImageUrl = await getDownloadURL(uploadTask.ref);
      }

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
        nidImageURL: nidImageUrl,
        joinedAt: serverTimestamp(),
        registrationFeePaid: isCouponValid,
        usedCoupon: isCouponValid ? couponCode : null,
        status: 'pending',
      });
      
      toast({ title: 'Registration Under Review', description: `Your account has been created with ID ${newDropshipperId} and is now pending approval.` });
      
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
      <main className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 sm:p-6 lg:p-8 dropship-register-background">
        <div className="w-full max-w-6xl mx-auto">
            <div className="text-center mb-12">
                 <h1 className="font-headline text-4xl md:text-5xl font-bold tracking-tight bg-gradient-to-r from-green-400 via-blue-500 to-purple-500 text-transparent bg-clip-text">
                    স্টক ছাড়াই আপনার ব্যবসা শুরু করুন
                </h1>
                <p className="font-headline mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
                    প্রোডাক্ট, প্যাকেজিং, ডেলিভারি ও অর্ডার ম্যানেজমেন্টের দায়িত্ব আমাদের। আপনি শুধু সেল করুন, আর প্রফিট বুঝে নিন।
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
                <div className="space-y-8 animate-fade-in">
                    <Card className="bg-card/50 backdrop-blur-sm">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-2xl"><Rocket className="h-6 w-6 text-primary" /> কিভাবে কাজ করে</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-6">
                           <div className="flex flex-col gap-8">
                                {roadmapSteps.map((step, index) => (
                                    <RoadmapStep key={step.title} {...step} isLast={index === roadmapSteps.length - 1} />
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="bg-card/50 backdrop-blur-sm">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-2xl"><ListChecks className="h-6 w-6 text-primary" /> ড্রপশিপিংয়ের নিয়মাবলী</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Accordion type="single" collapsible className="w-full">
                                <AccordionItem value="item-1">
                                    <AccordionTrigger>
                                        <div className="flex items-center gap-2">
                                            <FileText className="h-5 w-5 text-primary/80"/>
                                            <span>অর্ডার প্রক্রিয়া</span>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent>
                                        আপনার ড্যাশবোর্ডে লগইন করে কাস্টমারের সঠিক তথ্য দিয়ে অর্ডার প্লেস করতে হবে। আমরা আপনার ব্র্যান্ডিংয়ে অর্ডারটি কাস্টমারের কাছে পৌঁছে দেব।
                                    </AccordionContent>
                                </AccordionItem>
                                <AccordionItem value="item-2">
                                    <AccordionTrigger>
                                        <div className="flex items-center gap-2">
                                            <HandCoins className="h-5 w-5 text-primary/80"/>
                                            <span>পেমেন্ট ও লাভ</span>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent>
                                        প্রতিটি সফল ডেলিভারির পর আপনার পণ্যের বিক্রয়মূল্য এবং আমাদের দেওয়া ড্রপ প্রাইসের পার্থক্য আপনার অ্যাকাউন্টে লাভ হিসেবে যোগ হবে। আপনি যেকোনো সময় আপনার লাভ উত্তোলন করতে পারবেন।
                                    </AccordionContent>
                                </AccordionItem>
                                <AccordionItem value="item-3">
                                    <AccordionTrigger>
                                        <div className="flex items-center gap-2">
                                            <Truck className="h-5 w-5 text-primary/80"/>
                                            <span>ডেলিভারি ও রিটার্ন</span>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent>
                                        আমরা বাংলাদেশের সেরা কুরিয়ার সার্ভিসের মাধ্যমে পণ্য ডেলিভারি করে থাকি। কোনো কারণে পণ্য রিটার্ন হলে, আপনাকে শুধুমাত্র কুরিয়ার চার্জ বহন করতে হবে। তবে, কোনো বৈধ কারণ ছাড়া পণ্য রিটার্ন হলে ২০০ টাকা জরিমানা করা হবে।
                                    </AccordionContent>
                                </AccordionItem>
                                <AccordionItem value="item-4">
                                     <AccordionTrigger>
                                        <div className="flex items-center gap-2">
                                            <UserX className="h-5 w-5 text-primary/80"/>
                                            <span>নিষিদ্ধ কার্যক্রম</span>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent>
                                        ভুয়া অর্ডার করা, কাস্টমারের সাথে প্রতারণা করা বা আমাদের প্ল্যাটফর্মের কোনো অপব্যবহার করলে আপনার অ্যাকাউন্ট স্থায়ীভাবে নিষিদ্ধ করা হতে পারে।
                                    </AccordionContent>
                                </AccordionItem>
                            </Accordion>
                        </CardContent>
                    </Card>
                </div>
                <div className="animate-fade-in-delay">
                    <Card className="w-full shadow-2xl bg-card/60 backdrop-blur-sm border-primary/20 mb-8">
                        <CardHeader>
                            <CardTitle className="text-2xl">Registration Fee</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                             <div className="flex items-center justify-between p-4 border rounded-lg">
                                <div>
                                    <p className={cn("text-4xl font-bold transition-all", isCouponValid && "line-through text-muted-foreground")}>৳2000</p>
                                    <p className="text-sm text-muted-foreground">One-time fee</p>
                                </div>
                                {isCouponValid && (
                                    <div className="text-right">
                                        <p className="text-4xl font-bold text-green-500">FREE</p>
                                        <p className="text-sm text-green-500/80">Coupon Applied!</p>
                                    </div>
                                )}
                            </div>
                            <div className="flex gap-2">
                                <Input placeholder="Enter Coupon Code" value={couponCode} onChange={e => setCouponCode(e.target.value)} disabled={isCheckingCoupon}/>
                                <Button onClick={checkCoupon} disabled={isCheckingCoupon}>
                                    {isCheckingCoupon ? <Loader2 className="h-4 w-4 animate-spin"/> : isCouponValid === null ? 'Apply' : isCouponValid ? <CheckCircle className="h-4 w-4"/> : <XCircle className="h-4 w-4"/> }
                                </Button>
                            </div>
                            <p className="text-sm text-muted-foreground">Have a coupon code? Apply it to get a discount. Use `DROPFORME` for a free registration!</p>
                        </CardContent>
                    </Card>
                     <Card className="w-full shadow-2xl bg-card/60 backdrop-blur-sm border-primary/20">
                        <CardHeader>
                            <CardTitle className="text-2xl">Create Your Account</CardTitle>
                            <CardDescription>Join our platform to start selling today.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleRegister} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="name">Full Name</Label>
                                    <IconInput icon={User} id="name" name="name" required onChange={handleInputChange} autoComplete="name"/>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="storeName">Store Name</Label>
                                    <IconInput icon={Store} id="storeName" name="storeName" required onChange={handleInputChange}/>
                                </div>
                                 <div className="space-y-2">
                                    <Label htmlFor="email">Email Address</Label>
                                    <IconInput icon={Mail} id="email" name="email" type="email" required onChange={handleInputChange} autoComplete="email"/>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="phone">Phone Number</Label>
                                    <IconInput icon={Phone} id="phone" name="phone" required onChange={handleInputChange} autoComplete="tel"/>
                                </div>
                                <div className="space-y-2 relative">
                                    <Label htmlFor="password">Password</Label>
                                    <IconInput icon={Lock} id="password" name="password" type={showPassword ? 'text' : 'password'} required onChange={handleInputChange} autoComplete="new-password" />
                                    <Button type="button" variant="ghost" size="icon" className="absolute right-1 bottom-1 h-8 w-8 text-muted-foreground" onClick={() => setShowPassword(p => !p)}>
                                        {showPassword ? <EyeOff className="h-5 w-5"/> : <Eye className="h-5 w-5"/>}
                                    </Button>
                                </div>
                                <div className="space-y-2 relative">
                                    <Label htmlFor="confirmPassword">Confirm Password</Label>
                                    <IconInput icon={Lock} id="confirmPassword" name="confirmPassword" type={showConfirmPassword ? 'text' : 'password'} required onChange={handleInputChange} autoComplete="new-password"/>
                                     <Button type="button" variant="ghost" size="icon" className="absolute right-1 bottom-1 h-8 w-8 text-muted-foreground" onClick={() => setShowConfirmPassword(p => !p)}>
                                        {showConfirmPassword ? <EyeOff className="h-5 w-5"/> : <Eye className="h-5 w-5"/>}
                                    </Button>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="nidNumber">NID Number</Label>
                                <IconInput icon={FileSignature} id="nidNumber" name="nidNumber" required onChange={handleInputChange} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="address">Full Address</Label>
                                 <div className="relative">
                                    <MapPin className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
                                    <Textarea id="address" name="address" required onChange={handleInputChange} className="pl-10"/>
                                </div>
                            </div>
                             <div className="space-y-2">
                                <Label htmlFor="nidImage">NID Image</Label>
                                <div className="relative">
                                    <Camera className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                                    <Input id="nidImage" name="nidImage" type="file" required onChange={handleImageChange} className="pl-10 file:text-primary file:font-semibold"/>
                                </div>
                            </div>

                            <Button type="submit" className="w-full bg-gradient-to-r from-green-500 via-blue-500 to-purple-600 text-white hover:opacity-90 text-base font-semibold" disabled={isLoading}>
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
                                Create My Store
                            </Button>
                            <div className="mt-4 text-center text-sm text-muted-foreground">
                                Already have an account?{" "}
                                <Link href="/" className="underline text-primary">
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
                <AlertDialogTitle>Registration Submitted!</AlertDialogTitle>
                <AlertDialogDescription>
                    Your registration is now under review. We will notify you once your account has been approved. Thank you for joining DROPX!
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogAction onClick={() => router.push('/')}>
                  Go to Login
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
