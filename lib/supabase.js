import 'react-native-url-polyfill/auto'
import { Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://grccfeyfkxbfbaocrqgh.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdyY2NmZXlma3hiZmJhb2NycWdoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4MDAyOTcsImV4cCI6MjA5NTM3NjI5N30.gfVOFg4BOyqSNPHc7OHK7TGHiScrkP1OeeOK5E677x8'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
})