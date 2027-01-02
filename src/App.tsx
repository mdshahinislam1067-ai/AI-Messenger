import { useEffect, useMemo, useState } from "react";
import Chat from "./Chat";
import { createClient, type Session } from "@supabase/supabase-js";
import { Bell, Compass, Heart, Home, ImagePlus, LogOut, MessageCircle, Plus, Search, Send, Settings, Sparkles, UserRound, Video } from "lucide-react";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

type Post = {
  id: string;
  body: string;
  media_url: string | null;
  media_type: "image" | "video" | null;
  created_at: string;
  author?: { username?: string; display_name?: string; avatar_url?: string | null } | null;
};

const fallbackPosts: Post[] = [
  { id: "demo-1", body: "Bondhu-তে সবাইকে স্বাগতম! এখানে বন্ধুদের সঙ্গে মুহূর্ত, ছবি ও ভিডিও শেয়ার করুন।", media_url: null, media_type: null, created_at: new Date().toISOString(), author: { display_name: "Bondhu Team", username: "bondhu" } },
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [posts, setPosts] = useState<Post[]>(fallbackPosts);
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState("Home");
  const [profileName, setProfileName] = useState("আপনার প্রোফাইল");
  const configured = Boolean(supabase);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session) return;
    void loadFeed();
    void loadProfile();
  }, [session]);

  async function loadProfile() {
    if (!supabase || !session) return;
    const { data } = await supabase.from("profiles").select("display_name,username").eq("id", session.user.id).maybeSingle();
    if (data) setProfileName(data.display_name || data.username || "আপনার প্রোফাইল");
  }

  async function loadFeed() {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("posts")
      .select("id,body,media_url,media_type,created_at,author:profiles!posts_author_id_fkey(username,display_name,avatar_url)")
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) { setNotice("ফিড লোড হয়নি: " + error.message); return; }
    setPosts((data as unknown as Post[]) ?? []);
  }

  async function sendOtp() {
    if (!supabase) return;
    setBusy(true); setNotice("");
    const { error } = await supabase.auth.signInWithOtp({ phone: phone.trim() });
    setBusy(false);
    if (error) setNotice(error.message);
    else { setOtpSent(true); setNotice("আপনার ফোনে OTP পাঠানো হয়েছে।"); }
  }

  async function verifyOtp() {
    if (!supabase) return;
    setBusy(true); setNotice("");
    const { error } = await supabase.auth.verifyOtp({ phone: phone.trim(), token: otp.trim(), type: "sms" });
    setBusy(false);
    if (error) setNotice(error.message);
  }

  async function publishPost() {
    if (!supabase || !session || !draft.trim()) return;
    setBusy(true); setNotice("");
    const { error } = await supabase.from("posts").insert({ author_id: session.user.id, body: draft.trim(), visibility: "public" });
    setBusy(false);
    if (error) setNotice("পোস্ট করা যায়নি: " + error.message);
    else { setDraft(""); await loadFeed(); }
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
  }

  const initials = useMemo(() => profileName.slice(0, 1) || "B", [profileName]);

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark">b</span><span>Bondhu</span></a>
      <div className="searchbox"><Search size={18}/><input placeholder="বন্ধু, পোস্ট খুঁজুন..." /></div>
      <div className="top-actions"><button className="icon-btn" aria-label="Notifications"><Bell/></button><button className="avatar">{initials}</button></div>
    </header>

    <div className="layout">
      <aside className="sidebar">
        <div className="side-profile"><div className="avatar large">{initials}</div><div><b>{session ? profileName : "Bondhu-তে স্বাগতম"}</b><small>{session ? "আপনার অ্যাকাউন্ট" : "আপনার সামাজিক জগৎ"}</small></div></div>
        {[{Icon:Home,label:"Home"},{Icon:Compass,label:"Explore"},{Icon:Video,label:"Videos"},{Icon:MessageCircle,label:"Messages"},{Icon:Bell,label:"Notifications"},{Icon:UserRound,label:"Profile"},{Icon:Settings,label:"Settings"}].map(({Icon,label}) => <button key={label} className={tab===label ? "nav-item active" : "nav-item"} onClick={()=>setTab(label)}><Icon size={19}/>{label}</button>)}
        {session && <button className="nav-item signout" onClick={signOut}><LogOut size={19}/>লগ আউট</button>}
        <div className="sidebar-foot">বন্ধুত্ব থাকুক সবসময় <Heart size={13} fill="currentColor"/></div>
      </aside>

      <main className="feed">
        {tab === "Messages" && session && supabase ? <Chat supabase={supabase} session={session} /> : <>
        <div className="welcome"><div><span className="eyebrow">YOUR COMMUNITY</span><h1>সবাইকে নিয়ে, <em>Bondhu.</em></h1><p>আপনার মুহূর্তগুলো ভাগ করে নিন।</p></div><div className="welcome-icon"><Sparkles size={27}/></div></div>
        {!configured && <div className="notice warning">Supabase সংযোগের জন্য hosting environment-এ VITE_SUPABASE_URL ও VITE_SUPABASE_PUBLISHABLE_KEY যোগ করতে হবে।</div>}
        {!session && configured && <section className="auth-card"><div><h2>Bondhu-তে প্রবেশ করুন</h2><p>ফোন নম্বর দিয়ে OTP ব্যবহার করে নিরাপদে লগইন করুন।</p></div><label>ফোন নম্বর</label><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+8801XXXXXXXXX" /><button className="primary" disabled={busy || !phone.trim()} onClick={sendOtp}>{busy ? "অপেক্ষা করুন..." : "OTP পাঠান"}</button>{otpSent && <><label>৬ সংখ্যার OTP</label><input value={otp} onChange={e=>setOtp(e.target.value)} placeholder="OTP লিখুন" inputMode="numeric"/><button className="primary" disabled={busy || !otp.trim()} onClick={verifyOtp}>যাচাই করে লগইন</button></>}{notice && <p className="notice">{notice}</p>}</section>}
        <section className="stories"><div className="section-head"><h2>স্টোরি</h2><span>২৪ ঘণ্টায় শেষ</span></div><div className="story-row"><button className="story add-story"><span><Plus/></span><b>আপনার স্টোরি</b></button>{["Riya","Sami","Nadia","Arif"].map((name,i)=><button className="story" key={name}><span className={"story-ring ring-"+i}>{name[0]}</span><b>{name}</b></button>)}</div></section>
        {session && <section className="composer"><div className="avatar">{initials}</div><div className="composer-main"><textarea value={draft} onChange={e=>setDraft(e.target.value)} placeholder="আপনার মনে কী চলছে?"/><div className="composer-actions"><span><ImagePlus size={17}/> ছবি / ভিডিও</span><button className="primary small" disabled={busy || !draft.trim()} onClick={publishPost}><Send size={15}/> পোস্ট করুন</button></div></div></section>}
        <div className="section-head feed-heading"><h2>{tab==="Home" ? "আপনার ফিড" : tab}</h2><button onClick={loadFeed}>রিফ্রেশ</button></div>
        {notice && session && <p className="notice">{notice}</p>}
        {posts.length===0 ? <div className="empty">এখনো কোনো পোস্ট নেই। প্রথম পোস্টটি আপনিই করুন!</div> : posts.map(post=><article className="post" key={post.id}><div className="post-head"><div className="avatar">{(post.author?.display_name || post.author?.username || "B").slice(0,1)}</div><div><b>{post.author?.display_name || post.author?.username || "Bondhu সদস্য"}</b><small>@{post.author?.username || "bondhu"} · {new Date(post.created_at).toLocaleString("bn-BD")}</small></div><button className="more">•••</button></div><p className="post-body">{post.body}</p>{post.media_url && (post.media_type==="video" ? <video className="post-media" controls src={post.media_url}/> : <img className="post-media" src={post.media_url} alt="পোস্টের ছবি"/>)}<div className="post-actions"><button><Heart size={18}/> ভালো লাগল</button><button><MessageCircle size={18}/> মন্তব্য</button><button><Send size={18}/> শেয়ার</button></div></article>)}
        <footer>Bondhu · আপনার বন্ধুদের সঙ্গে যুক্ত থাকুন</footer>
        </>}
      </main>
      <aside className="rightbar"><section className="promo"><div className="promo-icon"><Sparkles/></div><h3>Bondhu AI</h3><p>আইডিয়া, ক্যাপশন ও লেখালেখিতে AI সহকারী।</p><span>শীঘ্রই আসছে</span></section><section className="online"><h3>আপনার কমিউনিটি</h3><p>বন্ধুদের সঙ্গে যোগাযোগ রাখুন, নতুন মানুষ খুঁজুন এবং একসঙ্গে ভালো মুহূর্ত তৈরি করুন।</p></section></aside>
    </div>
  </div>;
}
