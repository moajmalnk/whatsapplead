'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { MessageSquare } from 'lucide-react';

export default function Home() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.push('/dashboard');
    }
  }, [isLoading, isAuthenticated, router]);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="px-4 lg:px-6 h-14 flex items-center border-b">
        <div className="flex items-center space-x-2 font-bold text-xl">
          <MessageSquare className="h-6 w-6 text-[#25D366]" />
          <span>WhatsApp Lead Gen</span>
        </div>
        <div className="ml-auto flex items-center space-x-4">
          <Button 
            onClick={() => router.push('/login')}
            variant="ghost"
          >
            Login
          </Button>
          <Button 
            onClick={() => router.push('/register')}
            className="bg-[#25D366] hover:bg-[#128C7E]"
          >
            Register
          </Button>
        </div>
      </header>
      <main className="flex-1">
        <section className="w-full py-12 md:py-24 lg:py-32 bg-white">
          <div className="container px-4 md:px-6">
            <div className="grid gap-6 lg:grid-cols-2 lg:gap-12 items-center">
              <div className="space-y-4">
                <h1 className="text-3xl font-bold tracking-tighter sm:text-5xl">
                  Connect with Leads through WhatsApp
                </h1>
                <p className="max-w-[600px] text-gray-500 md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                  Our platform enables businesses to manage WhatsApp conversations efficiently. 
                  Connect with potential customers, nurture leads, and grow your business.
                </p>
                <div className="flex flex-col gap-2 min-[400px]:flex-row">
                  <Button 
                    onClick={() => router.push('/register')}
                    className="bg-[#25D366] hover:bg-[#128C7E]"
                    size="lg"
                  >
                    Get Started
                  </Button>
                  <Button 
                    onClick={() => router.push('/login')}
                    variant="outline"
                    size="lg"
                  >
                    Login
                  </Button>
                </div>
              </div>
              <div className="mx-auto lg:mx-0 lg:flex lg:justify-center">
                <div className="relative h-[350px] w-full max-w-[400px] lg:h-[450px] lg:max-w-[450px] rounded-lg overflow-hidden border shadow-lg bg-gray-100 flex items-center justify-center">
                  <div className="text-center p-6">
                    <MessageSquare className="h-16 w-16 text-[#25D366] mx-auto mb-4" />
                    <h3 className="text-xl font-semibold mb-2">WhatsApp Integration</h3>
                    <p className="text-gray-500">
                      Connect your WhatsApp account and manage all your leads in one place
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="w-full py-12 md:py-24 bg-gray-50">
          <div className="container px-4 md:px-6">
            <div className="flex flex-col items-center justify-center space-y-4 text-center">
              <div className="space-y-2">
                <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl">
                  Features
                </h2>
                <p className="max-w-[700px] text-gray-500 md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                  Everything you need to manage your WhatsApp communications effectively
                </p>
              </div>
            </div>
            <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 mt-8">
              {[
                {
                  title: "Multi-User Access",
                  description: "Invite collaborators to manage WhatsApp sessions"
                },
                {
                  title: "QR Code Connection",
                  description: "Quick and easy WhatsApp Web connection"
                },
                {
                  title: "Session Management",
                  description: "Monitor and control all your WhatsApp sessions"
                },
                {
                  title: "Role-Based Access",
                  description: "Different permissions for owners and collaborators"
                },
                {
                  title: "Real-time Status",
                  description: "Live updates on session status"
                },
                {
                  title: "Secure Authentication",
                  description: "Protected access with JWT tokens"
                }
              ].map((feature, index) => (
                <div 
                  key={index}
                  className="flex flex-col items-center space-y-2 rounded-lg border p-6 bg-white shadow-sm"
                >
                  <div className="h-12 w-12 rounded-lg bg-[#25D366]/10 flex items-center justify-center">
                    <MessageSquare className="h-6 w-6 text-[#25D366]" />
                  </div>
                  <h3 className="text-xl font-bold">{feature.title}</h3>
                  <p className="text-gray-500 text-center">{feature.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t py-6 md:py-8">
        <div className="container flex flex-col items-center justify-center gap-4 px-4 md:flex-row md:gap-8 md:px-6">
          <div className="flex items-center space-x-2">
            <MessageSquare className="h-5 w-5 text-[#25D366]" />
            <span className="font-semibold">WhatsApp Lead Gen</span>
          </div>
          <p className="text-center text-sm text-gray-500 md:text-left">
            &copy; {new Date().getFullYear()} WhatsApp Lead Generation. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}