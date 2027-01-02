import { useCallback, useEffect, useRef, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { Phone, Video, Send, Search, Plus, PhoneOff, Mic, MicOff, VideoOff, MessageCircle } from "lucide-react";

type Profile = { id:string; username:string|null; display_name:string; avatar_url?:string|null };
type Conversation = { id:string; title:string|null; is_group:boolean; peer:Profile|null; lastMessage?:string };
type Message = { id:string; conversation_id:string; sender_id:string; body:string; media_url:string|null; created_at:string };

export default function Chat({supabase,session}:{supabase:SupabaseClient;session:Session}) {
 const me=session.user.id;
 const [conversations,setConversations]=useState<Conversation[]>([]);
 const [active,setActive]=useState<Conversation|null>(null);
 const [messages,setMessages]=useState<Message[]>([]);
 const [draft,setDraft]=useState("");
 const [search,setSearch]=useState("");
 const [results,setResults]=useState<Profile[]>([]);
 const [notice,setNotice]=useState("");
 const [groupTitle,setGroupTitle]=useState("");
 const [groupMembers,setGroupMembers]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [incoming,setIncoming]=useState<{from:string;conversationId:string;video:boolean}|null>(null);
 const [callStatus,setCallStatus]=useState("");
 const [videoCall,setVideoCall]=useState(false);
 const [muted,setMuted]=useState(false);
 const [cameraOff,setCameraOff]=useState(false);
 const pc=useRef<RTCPeerConnection|null>(null);
 const localStream=useRef<MediaStream|null>(null);
 const remoteStream=useRef<MediaStream|null>(null);
 const localVideo=useRef<HTMLVideoElement|null>(null);
 const remoteVideo=useRef<HTMLVideoElement|null>(null);
 const remoteAudio=useRef<HTMLAudioElement|null>(null);
 const activeCall=useRef<{conversationId:string;peerId:string}|null>(null);
 const queuedIce=useRef<RTCIceCandidateInit[]>([]);
 const pendingIce=useRef<Record<string,RTCIceCandidateInit[]>>({});

 const loadConversations=useCallback(async()=>{
  const {data:members,error}=await supabase.from("conversation_members").select("conversation_id").eq("user_id",me);
  if(error){setNotice("চ্যাট তালিকা লোড হয়নি: "+error.message);return;}
  const ids=[...new Set((members??[]).map((x:any)=>x.conversation_id))];
  if(!ids.length){setConversations([]);return;}
  const {data:cs,error:ce}=await supabase.from("conversations").select("id,title,is_group").in("id",ids).order("created_at",{ascending:false});
  if(ce){setNotice(ce.message);return;}
  const out:Conversation[]=[];
  for(const c of cs??[]){
   const {data:ms}=await supabase.from("conversation_members").select("user_id").eq("conversation_id",c.id);
   const other=(ms??[]).find((x:any)=>x.user_id!==me);
   let peer:Profile|null=null;
   if(other){const {data:p}=await supabase.from("profiles").select("id,username,display_name,avatar_url").eq("id",other.user_id).maybeSingle();peer=p as Profile|null;}
   out.push({...c,peer});
  }
  setConversations(out);
 },[supabase,me]);

 const loadMessages=useCallback(async(id:string)=>{
  const {data,error}=await supabase.from("messages").select("id,conversation_id,sender_id,body,media_url,created_at").eq("conversation_id",id).order("created_at",{ascending:true}).limit(200);
  if(error){setNotice("মেসেজ লোড হয়নি: "+error.message);return;}
  setMessages((data??[]) as Message[]);
 },[supabase]);

 useEffect(()=>{void loadConversations();},[loadConversations]);
 useEffect(()=>{
  if(!active)return;
  void loadMessages(active.id);
  const channel=supabase.channel("bondhu-messages-"+active.id)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"conversation_id=eq."+active.id},payload=>{
    const m=payload.new as Message;
    setMessages(old=>old.some(x=>x.id===m.id)?old:[...old,m]);
   }).subscribe();
  return()=>{void supabase.removeChannel(channel);};
 },[active?.id,supabase,loadMessages]);

 useEffect(()=>{
  const channel=supabase.channel("bondhu-call-signals-"+me)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"call_signals",filter:"recipient_id=eq."+me},async payload=>{
    const s=payload.new as any;
    const type=s.signal_type as string;
    if(type==="offer"){
     if(pc.current){await supabase.from("call_signals").insert({conversation_id:s.conversation_id,sender_id:me,recipient_id:s.sender_id,signal_type:"reject",payload:{reason:"busy"}});return;}
     setIncoming({from:s.sender_id,conversationId:s.conversation_id,video:Boolean(s.payload?.video)});
    }else if(type==="answer" && pc.current && activeCall.current?.conversationId===s.conversation_id){
     await pc.current.setRemoteDescription(new RTCSessionDescription(s.payload));
     for(const candidate of queuedIce.current){
      try{await pc.current.addIceCandidate(new RTCIceCandidate(candidate));}
      catch(error){console.warn("Queued ICE candidate could not be applied",error);}
     }
     queuedIce.current=[];
     setCallStatus("কল সংযুক্ত");
    }else if(type==="ice"){
     const candidate=s.payload?.candidate as RTCIceCandidateInit|undefined;
     if(candidate){if(pc.current && activeCall.current?.conversationId===s.conversation_id){if(pc.current.remoteDescription) await pc.current.addIceCandidate(new RTCIceCandidate(candidate));else queuedIce.current.push(candidate);}else{pendingIce.current[s.conversation_id]=[...(pendingIce.current[s.conversation_id]??[]),candidate];}}
    }else if(type==="hangup"||type==="reject"){
     if(activeCall.current?.conversationId===s.conversation_id) cleanupCall(type==="reject"?"কল গ্রহণ করা হয়নি":"কল শেষ হয়েছে");
    }
   }).subscribe();
  return()=>{void supabase.removeChannel(channel);};
 },[supabase,me]);

 async function findPeople(){
  const term=search.trim().replace(/^@/,"");
  if(!term)return;
  setBusy(true);
  const {data,error}=await supabase.from("profiles").select("id,username,display_name,avatar_url").or("username.ilike.%"+term+"%,display_name.ilike.%"+term+"%").neq("id",me).limit(12);
  setBusy(false);
  if(error)setNotice(error.message);else setResults((data??[]) as Profile[]);
 }
 async function openChat(person:Profile){
  setBusy(true);setNotice("");
  const {data:mine}=await supabase.from("conversation_members").select("conversation_id").eq("user_id",me);
  let found:Conversation|null=null;
  for(const row of mine??[]){
   const {data:conv}=await supabase.from("conversations").select("id,title,is_group").eq("id",row.conversation_id).eq("is_group",false).maybeSingle();
   if(!conv)continue;
   const {data:mem}=await supabase.from("conversation_members").select("user_id").eq("conversation_id",conv.id);
   if(mem?.length===2&&mem.some((x:any)=>x.user_id===person.id)){found={...conv,peer:person};break;}
  }
  if(!found){
   const {data:conv,error}=await supabase.from("conversations").insert({created_by:me,is_group:false}).select("id,title,is_group").single();
   if(error||!conv){setNotice("চ্যাট তৈরি হয়নি: "+(error?.message??"unknown"));setBusy(false);return;}
   const {error:memberError}=await supabase.from("conversation_members").insert([{conversation_id:conv.id,user_id:me},{conversation_id:conv.id,user_id:person.id}]);
   if(memberError){setNotice("চ্যাট সদস্য যোগ হয়নি: "+memberError.message);setBusy(false);return;}
   found={...conv,peer:person};
  }
  setActive(found);setResults([]);setSearch("");setBusy(false);await loadConversations();
 }
 async function createGroup(){
  const title=groupTitle.trim();
  if(!title||groupMembers.length<1){setNotice("গ্রুপের নাম দিন এবং অন্তত একজন সদস্য নির্বাচন করুন।");return;}
  setBusy(true);setNotice("");
  const {data:conv,error}=await supabase.from("conversations").insert({created_by:me,is_group:true,title}).select("id,title,is_group").single();
  if(error||!conv){setNotice("গ্রুপ তৈরি হয়নি: "+(error?.message??"অজানা সমস্যা"));setBusy(false);return;}
  const ids=[me,...groupMembers];
  const {error:memberError}=await supabase.from("conversation_members").insert(ids.map(user_id=>({conversation_id:conv.id,user_id})));
  if(memberError){setNotice("গ্রুপ সদস্য যোগ হয়নি: "+memberError.message);setBusy(false);return;}
  const created:Conversation={...conv,peer:null};
  setConversations(old=>[created,...old]);setActive(created);setGroupTitle("");setGroupMembers([]);setResults([]);setSearch("");setBusy(false);setNotice("গ্রুপ তৈরি হয়েছে।");
 }
 async function sendMessage(){
  if(!active||!draft.trim())return;
  const body=draft.trim();setDraft("");
  const {error}=await supabase.from("messages").insert({conversation_id:active.id,sender_id:me,body});
  if(error){setDraft(body);setNotice("মেসেজ পাঠানো যায়নি: "+error.message);}
 }
 async function signal(conversationId:string,recipientId:string,signal_type:string,payload:any={}){
  const {error}=await supabase.from("call_signals").insert({conversation_id:conversationId,sender_id:me,recipient_id:recipientId,signal_type,payload});
  if(error)throw error;
 }
 function cleanupCall(message:string){
  pc.current?.close();pc.current=null;
  localStream.current?.getTracks().forEach(t=>t.stop());localStream.current=null;
  remoteStream.current?.getTracks().forEach(t=>t.stop());remoteStream.current=null;
  if(localVideo.current)localVideo.current.srcObject=null;
  if(remoteVideo.current)remoteVideo.current.srcObject=null;
  if(remoteAudio.current)remoteAudio.current.srcObject=null;
  activeCall.current=null;queuedIce.current=[];pendingIce.current={};setIncoming(null);setCallStatus(message);setVideoCall(false);
 }
 async function createPeer(conversationId:string,peerId:string,video:boolean){
  const stream=await navigator.mediaDevices.getUserMedia({audio:true,video});
  localStream.current=stream;
  const connection=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}]});
  pc.current=connection;activeCall.current={conversationId,peerId};
  if(pendingIce.current[conversationId]){queuedIce.current.push(...pendingIce.current[conversationId]);delete pendingIce.current[conversationId];}
  stream.getTracks().forEach(track=>connection.addTrack(track,stream));
  const remote=new MediaStream();remoteStream.current=remote;
  connection.ontrack=e=>{e.streams[0]?.getTracks().forEach(t=>remote.addTrack(t));if(remoteVideo.current)remoteVideo.current.srcObject=remote;if(remoteAudio.current)remoteAudio.current.srcObject=remote;};
  connection.onicecandidate=e=>{if(e.candidate)void signal(conversationId,peerId,"ice",{candidate:e.candidate.toJSON()}).catch(err=>setNotice(err.message));};
  connection.onconnectionstatechange=()=>{if(connection.connectionState==="connected")setCallStatus("কল সংযুক্ত");if(["failed","disconnected"].includes(connection.connectionState))setCallStatus("সংযোগ দুর্বল বা বিচ্ছিন্ন");};
  if(localVideo.current)localVideo.current.srcObject=stream;
  setVideoCall(video);
  return connection;
 }
 async function startCall(video:boolean){
  if(!active?.peer||pc.current)return;
  try{
   setNotice("");setCallStatus("কল করা হচ্ছে…");
   const connection=await createPeer(active.id,active.peer.id,video);
   const offer=await connection.createOffer();await connection.setLocalDescription(offer);
   await signal(active.id,active.peer.id,"offer",{...offer,video});
  }catch(e:any){cleanupCall("কল শুরু করা যায়নি");setNotice(e.message||"মাইক্রোফোন/ক্যামেরার অনুমতি দিন।");}
 }
 async function acceptCall(){
  if(!incoming)return;
  const call=incoming;setIncoming(null);
  try{
   setCallStatus("কল সংযুক্ত হচ্ছে…");
   const connection=await createPeer(call.conversationId,call.from,call.video);
   const {data:offer,error}=await supabase.from("call_signals").select("payload").eq("conversation_id",call.conversationId).eq("sender_id",call.from).eq("recipient_id",me).eq("signal_type","offer").order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(error||!offer)throw error??new Error("কলের অফার পাওয়া যায়নি");
   await connection.setRemoteDescription(new RTCSessionDescription(offer.payload));
   for(const c of queuedIce.current)await connection.addIceCandidate(new RTCIceCandidate(c));
   queuedIce.current=[];
   const answer=await connection.createAnswer();await connection.setLocalDescription(answer);
   await signal(call.conversationId,call.from,"answer",answer);
  }catch(e:any){cleanupCall("কল সংযোগ হয়নি");setNotice(e.message);}
 }
 async function endCall(){
  const call=activeCall.current;
  if(call){try{await signal(call.conversationId,call.peerId,"hangup");}catch{}}
  cleanupCall("কল শেষ হয়েছে");
 }
 function toggleMute(){const next=!muted;setMuted(next);localStream.current?.getAudioTracks().forEach(t=>t.enabled=!next);}
 function toggleCamera(){const next=!cameraOff;setCameraOff(next);localStream.current?.getVideoTracks().forEach(t=>t.enabled=!next);}

 return <section className="chat-shell">
  <div className="chat-list">
   <div className="chat-title"><div><h2>মেসেজ ও গ্রুপ</h2><small>বন্ধুদের সঙ্গে কথা বলুন</small></div><span className="chat-live">● অনলাইন</span></div>
   <div className="chat-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void findPeople();}} placeholder="নাম বা ইউজারনেম খুঁজুন"/><button onClick={findPeople}><Plus size={17}/></button></div>
   {results.length>0&&<><div className="people-results">{results.map(p=><button key={p.id} onClick={()=>setGroupMembers(old=>old.includes(p.id)?old.filter(id=>id!==p.id):[...old,p.id])}><span className="chat-avatar">{groupMembers.includes(p.id)?"✓":(p.display_name||p.username||"B")[0]}</span><span><b>{p.display_name||p.username}</b><small>@{p.username||"user"} · {groupMembers.includes(p.id)?"নির্বাচিত":"গ্রুপে যোগ করতে চাপুন"}</small></span><span onClick={e=>{e.stopPropagation();void openChat(p);}} style={{fontSize:11,color:"#6258df"}}>চ্যাট</span></button>)}</div><div className="group-create"><input value={groupTitle} onChange={e=>setGroupTitle(e.target.value)} placeholder="নতুন গ্রুপের নাম"/><button disabled={busy||groupMembers.length===0||!groupTitle.trim()} onClick={()=>void createGroup()}>গ্রুপ তৈরি ({groupMembers.length})</button></div></>}
   <div className="chat-people">{conversations.map(c=><button key={c.id} className={active?.id===c.id?"chat-person selected":"chat-person"} onClick={()=>setActive(c)}><span className="chat-avatar">{(c.peer?.display_name||c.peer?.username||c.title||"G")[0]}</span><span><b>{c.peer?.display_name||c.title||"গ্রুপ চ্যাট"}</b><small>{c.peer?.username?"@"+c.peer.username:"গ্রুপ"}</small></span></button>)}</div>
  </div>
  <div className="chat-window">
   {active?<><div className="chat-header"><span className="chat-avatar">{(active.peer?.display_name||active.title||"B")[0]}</span><div><b>{active.peer?.display_name||active.title||"চ্যাট"}</b><small>{callStatus||"Bondhu মেসেজ"}</small></div><div className="chat-call-actions"><button title="অডিও কল" onClick={()=>void startCall(false)} disabled={!active.peer||!!pc.current}><Phone/></button><button title="ভিডিও কল" onClick={()=>void startCall(true)} disabled={!active.peer||!!pc.current}><Video/></button></div></div>
    <div className="message-list">{messages.map(m=><div key={m.id} className={m.sender_id===me?"message mine":"message"}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleTimeString("bn-BD",{hour:"2-digit",minute:"2-digit"})}</small></div>)}</div>
    <div className="message-compose"><input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();void sendMessage();}}} placeholder="মেসেজ লিখুন…"/><button onClick={sendMessage} disabled={!draft.trim()}><Send size={18}/></button></div>
   </>:<div className="chat-empty"><MessageCircle size={35}/><h3>আপনার কথোপকথন শুরু করুন</h3><p>বাম পাশ থেকে বন্ধু খুঁজে মেসেজ পাঠান।</p></div>}
  </div>
  {incoming&&<div className="call-incoming"><div className="call-dialog"><span className="call-pulse"><Phone/></span><h3>ইনকামিং {incoming.video?"ভিডিও":"অডিও"} কল</h3><p>আপনার Bondhu বন্ধু কল করছেন</p><div><button className="call-accept" onClick={()=>void acceptCall()}>গ্রহণ</button><button className="call-reject" onClick={()=>{void signal(incoming.conversationId,incoming.from,"reject");setIncoming(null);}}>বাতিল</button></div></div></div>}
  <audio ref={remoteAudio} autoPlay playsInline />\n  {pc.current&&<div className="call-overlay"><div className="call-stage">{videoCall&&<><video ref={remoteVideo} autoPlay playsInline/><video className="local-video" ref={localVideo} autoPlay muted playsInline/></>}<div className="call-label">{callStatus||"কল চলছে"}</div></div><div className="call-controls"><button onClick={toggleMute}>{muted?<MicOff/>:<Mic/>}</button>{videoCall&&<button onClick={toggleCamera}>{cameraOff?<VideoOff/>:<Video/>}</button>}<button className="hangup" onClick={()=>void endCall()}><PhoneOff/></button></div></div>}
  {notice&&<div className="chat-notice">{notice}<button onClick={()=>setNotice("")}>×</button></div>}
 </section>;
}
