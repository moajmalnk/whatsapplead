'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import RegisterForm from '@/components/auth/RegisterForm';
import { MessageSquare } from 'lucide-react';

export default function RegisterPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.push('/dashboard');
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse text-center">
          <MessageSquare className="h-8 w-8 text-[#25D366] mx-auto mb-4" />
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex min-h-screen items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-md space-y-8">
          <div className="flex justify-center">
            <Link href="/" className="flex items-center gap-2">
              <MessageSquare className="h-8 w-8 text-[#25D366]" />
              <span className="text-xl font-bold">WhatsApp Lead Gen</span>
            </Link>
          </div>
          <div className="mt-8 rounded-lg border bg-white p-8 shadow-sm">
            <RegisterForm />
          </div>
          <div className="mt-4 text-center text-sm">
            <span className="text-gray-500">Already have an account?</span>{' '}
            <Link href="/login" className="font-medium text-[#25D366] hover:text-[#128C7E]">
              Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}