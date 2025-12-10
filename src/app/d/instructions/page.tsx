
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { HandCoins, ListChecks, Package, Play, Send, ShoppingCart, Truck, UserPlus, UserX, FileText, ChevronRight, AlertCircle, CheckCircle } from 'lucide-react';
import { Alert, AlertTitle } from '@/components/ui/alert';

const instructions = [
    {
        icon: UserPlus,
        title: "অ্যাকাউন্ট নিবন্ধন এবং অনুমোদন",
        content: "আমাদের প্ল্যাটফর্মে ড্রপশিপার হিসেবে আপনার ব্যবসা শুরু করার জন্য প্রথমে রেজিস্ট্রেশন ফর্মটি সঠিকভাবে পূরণ করতে হবে। আপনার আবেদনটি আমাদের টিম পর্যালোচনা করবে এবং অনুমোদন পাওয়ার পরেই আপনি আপনার ড্যাশবোর্ডে সম্পূর্ণ অ্যাক্সেস পাবেন।",
    },
    {
        icon: Package,
        title: "প্রোডাক্ট সোর্সিং এবং কন্টেন্ট",
        content: "অনুমোদন পাওয়ার পর, আপনি আমাদের ড্যাশবোর্ড থেকে সকল পণ্যের ছবি, ভিডিও এবং বিস্তারিত বিবরণ পাবেন। এই কন্টেন্টগুলো ব্যবহার করে আপনি আপনার অনলাইন স্টোর, ফেসবুক পেজ, বা অন্য أي প্ল্যাটফর্মে মার্কেটিং করতে পারবেন।",
    },
    {
        icon: ShoppingCart,
        title: "কাস্টমার থেকে অর্ডার গ্রহণ",
        content: "আপনার মার্কেটিংয়ের মাধ্যমে যখন কোনো কাস্টমার পণ্য কিনতে আগ্রহী হবেন, তখন আপনি তাদের কাছ থেকে প্রয়োজনীয় তথ্য (নাম, ঠিকানা, ফোন নম্বর) সংগ্রহ করে অর্ডার কনফার্ম করবেন।",
    },
    {
        icon: FileText,
        title: "ড্যাশবোর্ডের মাধ্যমে অর্ডার সাবমিট",
        content: "কাস্টমারের কাছ থেকে প্রাপ্ত অর্ডারটি আপনি আমাদের ড্রপশিপার ড্যাশবোর্ডে লগইন করে সাবমিট করবেন। অর্ডার করার সময় পণ্যের সেল প্রাইস এবং কাস্টমারের সকল তথ্য নির্ভুলভাবে প্রদান করতে হবে।",
    },
    {
        icon: Send,
        title: "প্যাকেজিং এবং শিপিং",
        content: "অর্ডার সাবমিট করার পর, পণ্যটি প্যাকেজিং করা এবং আপনার ব্র্যান্ডিংয়ে কাস্টমারের ঠিকানায় পাঠানোর সম্পূর্ণ দায়িত্ব আমাদের। আপনাকে ইনভেন্টরি বা প্যাকেজিং নিয়ে কোনো চিন্তা করতে হবে না।",
    },
    {
        icon: Truck,
        title: "ডেলিভারি এবং ট্র্যাকিং",
        content: "আমরা আমাদের বিশ্বস্ত কুরিয়ার পার্টনারদের মাধ্যমে পণ্যটি কাস্টমারের কাছে পৌঁছে দেব। অর্ডারের ট্র্যাকিং আইডি এবং স্ট্যাটাস আপনি আপনার ড্যাশবোর্ড থেকেই দেখতে পারবেন।",
    },
    {
        icon: HandCoins,
        title: "লাভ এবং পেমেন্ট",
        content: "অর্ডারটি সফলভাবে ডেলিভারি হওয়ার পর, পণ্যের বিক্রয় মূল্য এবং আপনার ড্রপশিপিং মূল্যের পার্থক্য (আপনার লাভ) আপনার অ্যাকাউন্টে যোগ হয়ে যাবে। নির্দিষ্ট সময় পর পর আপনি আপনার লাভ উত্তোলন করতে পারবেন।",
    },
];

const rules = [
    {
        title: "অর্ডার প্রক্রিয়া",
        icon: CheckCircle,
        points: [
            "কাস্টমারের কাছ থেকে অর্ডার কনফার্ম করার পরেই কেবল ড্যাশবোর্ডে অর্ডার প্লেস করবেন।",
            "কাস্টমারের সম্পূর্ণ সঠিক নাম, ঠিকানা এবং দুটি সক্রিয় মোবাইল নম্বর প্রদান করতে হবে।",
            "ক্যাশ অন ডেলিভারির ক্ষেত্রে, কাস্টমারকে ডেলিভারি চার্জ সম্পর্কে পূর্বে অবগত করতে হবে।",
        ],
    },
    {
        title: "পেমেন্ট ও লাভ",
        icon: HandCoins,
        points: [
            "আপনার লাভ (বিক্রয় মূল্য - ড্রপশিপার মূল্য) অর্ডার সফলভাবে ডেলিভারি হওয়ার ২৪-৪৮ ঘণ্টার মধ্যে আপনার ড্যাশবোর্ড ব্যালেন্সে যোগ হবে।",
            "নির্দিষ্ট সময়ে আপনার প্রফিট উইথড্র করে দেওয়া হবে। যা প্রাথমিকভাবে আপনার দেওয়া বিকাশ/নগদ নাম্বারে দেওয়া হবে।",
            "পেমেন্ট প্রাথমিকভাবে আপনার রেজিস্টার্ড মোবাইল ফাইন্যান্সিয়াল সার্ভিস (বিকাশ/নগদ) নম্বরে পাঠানো হবে।",
        ],
    },
    {
        title: "ডেলিভারি ও রিটার্ন",
        icon: Truck,
        points: [
            "ডেলিভারির সময়কাল কুরিয়ার সার্ভিস এবং কাস্টমারের অবস্থানের উপর নির্ভরশীল। সাধারণত ঢাকার ভেতরে ২-৩ দিন এবং ঢাকার বাইরে ৪-৭ দিন সময় লাগে।",
            "পণ্য ডেলিভারির পর কাস্টমারকে অবশ্যই ডেলিভারিম্যানের সামনে পণ্য চেক করে রাখার জন্য উৎসাহিত করুন।",
            "কোনো বৈধ কারণ ছাড়া কাস্টমার পণ্য ফেরত দিলে, আপনার ব্যালেন্স থেকে প্রতি অর্ডারের জন্য ২০০ টাকা পেনাল্টি হিসেবে কেটে নেওয়া হবে।",
        ],
    },
    {
        title: "নিষিদ্ধ কার্যক্রম",
        icon: UserX,
        points: [
            "ভুয়া বা অস্তিত্বহীন ঠিকানায় অর্ডার করা কঠোরভাবে নিষিদ্ধ।",
            "পণ্যের গুণমান বা মূল্য সম্পর্কে কাস্টমারকে কোনো মিথ্যা তথ্য প্রদান করা যাবে না।",
            "আমাদের প্ল্যাটফর্মের কোনো ছবি বা তথ্য অন্য কোনো বাণিজ্যিক উদ্দেশ্যে আমাদের অনুমতি ছাড়া ব্যবহার করা যাবে না।",
            "একাধিকবার রিটার্নের ক্ষেত্রে আপনার অ্যাকাউন্ট পর্যালোচনা করা হবে এবং প্রয়োজনে সাময়িকভাবে বা স্থায়ীভাবে বন্ধ করে দেওয়া হতে পারে।",
        ],
    },
];

export default function InstructionsPage() {
    return (
        <div className="p-4 sm:p-6 space-y-8 font-headline">
            <div>
                <h1 className="text-3xl font-bold tracking-tight text-primary">ড্রপশিপিং নির্দেশিকা</h1>
                <p className="text-muted-foreground mt-2">আমাদের সাথে আপনার ড্রপশিপিং ব্যবসা সফলভাবে পরিচালনা করার জন্য প্রয়োজনীয় সকল নিয়মাবলী এবং নির্দেশিকা এখানে দেওয়া হলো।</p>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Play className="h-5 w-5" />
                        কিভাবে কাজ করে (The Dropshipping Process)
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    {instructions.map((item, index) => (
                        <div key={index} className="flex items-start gap-4 p-3 bg-muted/50 rounded-lg">
                            <div className="flex-shrink-0 h-10 w-10 rounded-full bg-background border flex items-center justify-center">
                                <item.icon className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                                <h4 className="font-semibold">{item.title}</h4>
                                <p className="text-sm text-muted-foreground">{item.content}</p>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <ListChecks className="h-5 w-5" />
                        বিস্তারিত নিয়মাবলী এবং শর্তাবলী
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <Accordion type="single" collapsible className="w-full" defaultValue="item-0">
                        {rules.map((rule, index) => (
                            <AccordionItem key={index} value={`item-${index}`}>
                                <AccordionTrigger>
                                    <div className="flex items-center gap-3 text-lg font-semibold">
                                        <rule.icon className="h-5 w-5 text-primary/80" />
                                        <span>{rule.title}</span>
                                    </div>
                                </AccordionTrigger>
                                <AccordionContent>
                                    <ul className="space-y-2 pl-6">
                                        {rule.points.map((point, pIndex) => (
                                            <li key={pIndex} className="flex items-start gap-3">
                                                <ChevronRight className="h-4 w-4 mt-1 text-primary flex-shrink-0" />
                                                <span className="text-muted-foreground">{point}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </AccordionContent>
                            </AccordionItem>
                        ))}
                    </Accordion>
                </CardContent>
            </Card>
            
            <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>গুরুত্বপূর্ণ নোট</AlertTitle>
                <p className="text-sm text-destructive/90">
                    এই নিয়মাবলী যেকোনো সময় পরিবর্তন, পরিবর্ধন বা সংশোধন করার সম্পূর্ণ অধিকার ARTRONYX কর্তৃপক্ষ সংরক্ষণ করে। যেকোনো পরিবর্তনের ক্ষেত্রে আপনাকে ড্যাশবোর্ডের মাধ্যমে জানিয়ে দেওয়া হবে।
                </p>
            </Alert>
        </div>
    );
}
