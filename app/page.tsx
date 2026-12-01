'use client';

import React from 'react';
import { useAuth } from '@/components/FirebaseAuthProvider';
import { LoginScreen } from '@/components/LoginScreen';
import { AppShell } from '@/components/AppShell';

export default function HomePage() {
  const { firebaseUser, profile, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] dark:bg-[#071122] p-4">
        <div className="text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#0B1E3B] border border-[#C89B3C]/50 flex items-center justify-center shadow-lg">
            <div className="w-6 h-6 rounded-full border-2 border-[#E5B84B] border-t-transparent animate-spin" />
          </div>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Memuat LaundryPro...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile || !profile.tenantId || profile.status !== 'approved') {
    return <LoginScreen />;
  }

  return <AppShell />;
}
