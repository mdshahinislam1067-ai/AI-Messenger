# AI Messenger — Gemini AI + real phone OTP setup

এই প্রজেক্টে Gemini AI এবং Supabase Phone OTP-এর কোড আছে। কিন্তু আপনার নিজের API key,
Supabase project এবং SMS provider credentials ছাড়া বাস্তবে AI/SMS চালু হবে না।
কোনো OTP ভুয়া করে দেখানো হয় না।

## A. Supabase project ও database

1. https://supabase.com এ নিজের project খুলুন।
2. Project-এর **SQL Editor** খুলুন।
3. এই ZIP-এর `supabase/schema.sql` ফাইলের সম্পূর্ণ SQL কপি করে Run করুন।
4. Project Settings → API থেকে Project URL এবং Publishable key (অথবা legacy anon key) নিন।

## B. ফোন নম্বরের OTP চালু করা

1. Supabase Dashboard → Authentication → Providers → Phone-এ যান।
2. **Enable Phone Provider** চালু করুন।
3. Supabase-এ সমর্থিত SMS provider যুক্ত করে তার credentials Supabase Dashboard-এ দিন।
   বাংলাদেশি `+880` নম্বরে SMS পাঠাতে provider-এর Bangladesh route/geo-permission চালু থাকতে হবে।
4. OTP expiry 300 seconds এবং OTP length 6 digits সেট করতে পারেন।
5. **Confirm Phone** চালু রাখুন।
6. Supabase-এর Test Phone Numbers শুধু পরীক্ষার জন্য; production-এ ব্যবহার করবেন না।

### বাংলাদেশি SMS Gateway বিষয়ে

BulkSMSBD, SSL Wireless, GreenWeb বা অন্য স্থানীয় gateway ব্যবহার করতে চাইলে আগে নিশ্চিত করুন
আপনার Supabase Phone Auth সেটিংসে সেটি সরাসরি সমর্থিত কি না। সরাসরি সমর্থিত না হলে Supabase-এর
**Send SMS Hook**-এর জন্য একটি নিরাপদ Supabase Edge Function তৈরি করতে হবে, যা Supabase-এর
OTP payload নিয়ে gateway API-তে পাঠাবে। Gateway API key কেবল Edge Function-এর server-side
Secrets-এ রাখবেন। শুধু provider-এর নাম লিখলেই SMS চালু হয় না।

## C. Gemini AI চালু করা

1. Google AI Studio থেকে Gemini API key তৈরি করুন।
2. Hosting provider-এর **Server-side Environment Variables / Secrets**-এ `GEMINI_API_KEY` যোগ করুন।
3. Key-টি `VITE_` দিয়ে শুরু হওয়া variable-এ, React code-এ, বা public repository-তে রাখবেন না।

## D. App environment variables

Hosting provider-এর environment settings-এ নিচের public Supabase values দিন:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

Server-side secret হিসেবে দিন:

```env
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
```

পুরোনো Supabase project হলে `VITE_SUPABASE_ANON_KEY` নামটিও সমর্থিত।
কখনো `service_role` বা `sb_secret_` key browser/frontend-এ দেবেন না।

## E. Build ও run

```bash
npm install
npm run build
npm run dev
```

## কীভাবে কাজ করবে

- একই ফোন নম্বর দিয়ে পরেরবার OTP login করলে Supabase একই স্থায়ী Auth UUID ফেরত দেয়।
- Registration-এর সময় username ও profile Supabase `profiles` টেবিলে সংরক্ষিত হয়।
- OTP পাঠানো ও যাচাই হয় Supabase Phone Auth দিয়ে।
- Gemini উত্তর তৈরি করে server-side `GEMINI_API_KEY` দিয়ে।
- Supabase URL/key বা SMS provider configure না থাকলে OTP কাজ করবে না; Gemini key না থাকলে AI reply কাজ করবে না।

## নিরাপত্তা

কোনো API key বা password এই ZIP-এ বসানো নেই। নিজের credentials hosting dashboard-এর Secrets-এ যোগ করুন।
