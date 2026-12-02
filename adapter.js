/* Penyambung ke Supabase: meniru API db, assets, downloads, user milik claude.ai agar kode web tidak berubah. */
(function(){
const C=window.APP_CONFIG||{};
window.BLOB=C.supabaseUrl+'/storage/v1/object/public/lampiran/';
if(window.claude)return;
const sb=window.supabase.createClient(C.supabaseUrl,C.anonKey);
let sesi=null;
const lis={};                                   // koleksi -> kumpulan fungsi penyegar
const daftar=(c,f)=>{(lis[c]=lis[c]||new Set()).add(f);return()=>lis[c].delete(f)};
const segarkan=c=>[...(lis[c]||[])].forEach(f=>f());
sb.channel('docs-semua').on('postgres_changes',{event:'*',schema:'public',table:'docs'},p=>segarkan((p.new?.collection)||(p.old?.collection))).subscribe();
function lapor(e){
  console.error('Supabase:',e);
  let k=document.getElementById('lapSb');
  if(!k){k=document.createElement('div');k.id='lapSb';k.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:98;background:#fff4f0;color:#7a2418;border:1px solid #a83a28;border-radius:8px;padding:10px 12px;font:13px system-ui,sans-serif;overflow-wrap:anywhere';document.body.append(k)}
  const m=String(e?.message||e),t=e?.code||'';
  k.textContent='Supabase menolak permintaan'+(t?' ('+t+')':'')+': '+m+(/relation|does not exist|schema cache|42P01|PGRST205/i.test(m+t)?' → Tabel docs belum dibuat. Jalankan schema.sql di SQL Editor.':/permission|row-level|policy|42501|401|403/i.test(m+t)?' → Izin ditolak. Jalankan ulang schema.sql, dan pastikan sudah masuk lewat layar Akses web.':/api key|jwt|apikey/i.test(m)?' → Kunci di config.js ditolak. Coba kunci dari tab Legacy API keys (eyJ…).':'');
}
const idBaru=()=>crypto.randomUUID().replace(/-/g,'').slice(0,16);
const bagi=p=>{const i=p.indexOf('/');return[p.slice(0,i),p.slice(i+1)]};
async function baca(c){const{data,error}=await sb.from('docs').select('id,data').eq('collection',c);if(error)throw error;return data.map(r=>({id:r.id,...r.data}))}
function koleksi(c,urut){
  return{
    orderBy(f){return koleksi(c,f)},
    onSnapshot(f,err){
      const jalan=async()=>{try{let l=await baca(c);if(urut)l.sort((a,b)=>(a[urut]>b[urut])-(a[urut]<b[urut]));
        f({docs:l.map(({id,...d})=>({id,data:()=>d})),metadata:{fromCache:false}})}catch(e){lapor(e);err&&err(e)}};
      daftar(c,jalan);jalan();
    },
    async add(o){const id=idBaru();await tulis(c,id,o);return{id}}
  };
}
async function tulis(c,id,o){const{error}=await sb.from('docs').upsert({collection:c,id,data:o,updated_at:new Date().toISOString()});if(error)throw error;segarkan(c)}
function dok(p){
  const[c,id]=bagi(p);
  return{
    onSnapshot(f,err){
      const jalan=async()=>{try{const{data,error}=await sb.from('docs').select('data').eq('collection',c).eq('id',id).maybeSingle();if(error)throw error;
        f({data:()=>data?.data,exists:!!data,metadata:{fromCache:false}})}catch(e){lapor(e);err&&err(e)}};
      daftar(c,jalan);jalan();
    },
    set:o=>tulis(c,id,o),
    async update(o){const{data,error}=await sb.from('docs').select('data').eq('collection',c).eq('id',id).maybeSingle();if(error)throw error;
      if(!data)throw new Error('tidak ada');await tulis(c,id,{...data.data,...o})},
    async delete(){const{error}=await sb.from('docs').delete().eq('collection',c).eq('id',id);if(error)throw error;segarkan(c)}
  };
}
const db={collection:c=>koleksi(c),doc:dok};
const assets={
  async upload(blob,o={}){const id=idBaru()+idBaru(),type=o.type||blob.type;
    const{error}=await sb.storage.from('lampiran').upload(id,blob,{contentType:type});
    if(error)throw{code:/size|exceed/i.test(error.message)?'too_large':'upstream_error',message:error.message};
    return{id,url:window.BLOB+id,sizeBytes:blob.size,contentType:type}},
  async delete(id){await sb.storage.from('lampiran').remove([id]);return{deleted:true}}
};
const downloads={async save({filename,data}){
  const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data])),a=document.createElement('a');
  a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);return{status:'saved'}}};
const user={can:async()=>true,isOwner:async()=>!!sesi&&sesi.user.email.toLowerCase()===String(C.ownerEmail||'').toLowerCase()};
/* gerbang: satu akun Supabase menjaga data dari orang luar; login pengurus ada di dalam web */
const siap=new Promise(async ok=>{
  const{data}=await sb.auth.getSession();
  if(data.session){sesi=data.session;return ok()}
  const kotak=document.createElement('div');kotak.id='gerbangSb';
  kotak.style.cssText='position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:#103020;padding:16px;font:16px system-ui,sans-serif';
  kotak.innerHTML='<form style="background:#fbfdf4;color:#17301c;border-radius:10px;padding:20px;max-width:380px;width:100%;display:grid;gap:10px"><h2 style="margin:0">Akses web</h2><p style="margin:0;font-size:.9rem">Masukkan email dan kata sandi akses yang diberikan pemilik web.</p><input name="e" type="email" placeholder="Email" autocomplete="username" required style="padding:8px"><input name="p" type="password" placeholder="Kata sandi" autocomplete="current-password" required style="padding:8px"><p class="e" role="alert" style="margin:0;color:#a83a28"></p><button style="padding:8px;background:#2f6e22;color:#fff;border:0;border-radius:6px">Masuk</button></form>';
  document.body.append(kotak);
  kotak.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=e.target;
    const{data:d,error}=await sb.auth.signInWithPassword({email:f.e.value.trim(),password:f.p.value});
    if(error){const m=String(error.message||'');f.querySelector('.e').textContent=
      /invalid login/i.test(m)?'Email atau kata sandi salah, atau akun belum dibuat di Supabase (Authentication > Users).':
      /not confirmed/i.test(m)?'Email akun ini belum dikonfirmasi. Di Supabase, buka Authentication > Users, lalu konfirmasi akunnya.':
      /api key|apikey|jwt/i.test(m)?'Kunci anon di config.js salah. Salin ulang dari Supabase (Project Settings > API).':
      /disabled|not allowed|provider/i.test(m)?'Login email dimatikan di Supabase (Authentication > Sign In / Providers > Email).':
      /fetch|network/i.test(m)?'Tidak bisa menghubungi Supabase. Periksa supabaseUrl di config.js dan koneksi internet.':
      'Gagal masuk: '+m;return}
    sesi=d.session;kotak.remove();ok()};
});
window.claude={use:async n=>{await siap;return({db,assets,downloads,user})[n]??null}};
})();
