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
  kotak.style.cssText='position:fixed;inset:0;z-index:99;overflow:auto;padding:16px;background:var(--grad,#eef5dc),var(--bg,#eef5dc)';
  const logo=document.getElementById('logo')?.src||'';
  kotak.innerHTML='<div class="login"><div class="login-kiri" aria-hidden="true"><div class="slide s1 aktif"></div><div class="slide s2"></div><div class="slide s3"></div><div class="login-teks"><p>Pantau kinerja Kabinet <b>Nawasena</b> secara <b>terukur</b> dan <b>transparan</b>.</p></div><div class="login-titik"><i class="aktif"></i><i></i><i></i><span>HMP HKI UNU Bangil</span></div></div>'+
    '<div class="login-kanan"><div class="merek"><img src="'+logo+'" alt=""><strong>MONIKA</strong></div><section class="gerbang"><h2>Akses web</h2><p class="small tengah" style="text-align:center">Masukkan email dan kata sandi akses yang diberikan pemilik web.</p>'+
    '<form novalidate><label for="sbE">Email</label><input id="sbE" name="e" type="email" autocomplete="username" autocapitalize="none" required><label for="sbP">Kata sandi</label><div class="sandi-wrap"><input id="sbP" name="p" type="password" autocomplete="current-password" required><button type="button" class="mata" aria-label="Tampilkan kata sandi">Lihat</button></div><p class="err e" role="alert"></p><div class="actions"><button class="pri" type="submit">Masuk</button></div></form></section>'+
    '<p class="login-kaki">Monitoring Kinerja Kabinet<br>HMP HKI UNU Bangil · Kabinet Nawasena</p></div></div>';
  document.body.append(kotak);
  const mata=kotak.querySelector('.mata');
  mata.onclick=()=>{const i=kotak.querySelector('#sbP'),t=i.type==='password';i.type=t?'text':'password';mata.textContent=t?'Sembunyi':'Lihat';mata.setAttribute('aria-label',t?'Sembunyikan kata sandi':'Tampilkan kata sandi')};
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches){let n=0;const tm=setInterval(()=>{const k=kotak.querySelector('.login-kiri');if(!k){clearInterval(tm);return}const sl=k.querySelectorAll('.slide'),dt=k.querySelectorAll('.login-titik i');n=(n+1)%sl.length;sl.forEach((x,i)=>x.classList.toggle('aktif',i===n));dt.forEach((x,i)=>x.classList.toggle('aktif',i===n))},5000)}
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
