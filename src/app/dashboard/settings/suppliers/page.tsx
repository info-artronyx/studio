
'use client'
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function DeprecatedSuppliersPage() {
    const router = useRouter();
    useEffect(() => {
        router.replace('/dashboard/supplier-payments');
    }, [router]);

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <h2 className="text-2xl font-bold">This page has moved.</h2>
            <p>Supplier management is now part of the Supplier Hub.</p>
            <p>Redirecting you now...</p>
        </div>
    );
}
