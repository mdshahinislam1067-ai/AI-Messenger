# AI Messenger চালু করার সহজ নিয়ম

১. ZIP extract করুন।
২. Supabase-এ project তৈরি করে `supabase/schema.sql` চালান।
৩. Supabase-এর Project URL ও Publishable/anon key hosting-এর Environment Variables-এ দিন:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
৪. Supabase → Authentication → Providers → Phone-এ Phone Provider এবং SMS provider configure করুন।
৫. Google AI Studio-এর Gemini key server-side Secret `GEMINI_API_KEY` হিসেবে দিন।
৬. `npm install`, তারপর `npm run build` চালান।

**গুরুত্বপূর্ণ:** ZIP-এ আপনার ব্যক্তিগত API key বা SMS gateway password নেই। এগুলো আপনার নিজের hosting/Supabase dashboard-এ দিতে হবে। বিস্তারিত `SUPABASE_SETUP.md`-এ আছে।
