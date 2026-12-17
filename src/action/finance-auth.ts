"use server";

import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";
import { cookies } from "next/headers";

// Helper to get the dedicated Finance Supabase client
function getFinanceSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL!,
    process.env.FINANCE_SUPABASE_SERVICE_ROLE_KEY!
  );
}

/**
 * Server Action to verify access PIN based on user's role and email.
 * Uses a Dual-Verification system for Admins and Accountants.
 */
export async function verifyAccessPin(pin: string, userEmail: string, userRole: string) {
  try {
    const supabase = getFinanceSupabase();
    
    // Hash the incoming PIN using SHA-256 for comparison
    const pinHash = crypto.createHash('sha256').update(pin).digest('hex');

    const adminRoles = ['admin', 'administrator', 'superadmin'];
    
    if (adminRoles.includes(userRole)) {
      // 1. ADMIN FLOW: Check against Universal Master PIN
      const { data, error } = await supabase
        .from('portal_access_keys')
        .select('pin_hash')
        .eq('is_active', true)
        .single();
        
      if (error || !data) {
        return { success: false, error: 'Access configuration error' };
      }
      
      if (data.pin_hash !== pinHash) {
        return { success: false, error: 'Invalid PIN or Access Denied' };
      }
      
    } else if (userRole === 'accountant') {
      // 2. ACCOUNTANT FLOW: Check against Individual Password
      const { data, error } = await supabase
        .from('accountant_credentials')
        .select('password_hash')
        .eq('email', userEmail)
        .eq('is_active', true)
        .single();
        
      if (error || !data) {
        return { success: false, error: 'Invalid PIN or Access Denied' };
      }
      
      if (data.password_hash !== pinHash) {
        return { success: false, error: 'Invalid PIN or Access Denied' };
      }
      
    } else {
      // Unauthorized role trying to access the portal
      return { success: false, error: 'Invalid PIN or Access Denied' };
    }

    // On Success: Issue the 24-hour unlock cookie for the portal
    const cookieStore = await cookies();
    cookieStore.set('finance_24h_unlocked', 'true', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 86400, // 24 hours
      path: '/',
      sameSite: 'lax',
    });

    return { success: true };

  } catch (error: any) {
    console.error("verifyAccessPin error:", error);
    return { success: false, error: 'Internal server error' };
  }
}
