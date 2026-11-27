// 概念板块（同花顺）：在 fetch_job.js 完成后、同一个新浪 JSON 页里执行；直接改写 window.OUT（s[].ind=概念、sectors=概念指数分时）
// 规则：同花顺当日强势概念 block_top（按涨停数选出约 20 个）→ 按当日涨幅排序；
//       个股归属 = 它所属（板块涨停名单 或 个股概念列表）的强势概念里当日涨幅最高的那个；都不属于 → 同花顺涨停原因的第一个概念 → 个股第一个概念 → '其他'
//       面板显示有入选股的前 8 个概念，分时用同花顺概念指数 bk_xxxxxx。
window.CJ={stage:'start',done:false,err:null,prog:0};
(async()=>{try{
const D=window.OUT.date, J=window.CJ, codes=window.OUT.s.map(s=>s.c);
const get=async(u,json=true,n=3)=>{ for(let i=0;i<n;i++){ const ac=new AbortController(); const tm=setTimeout(()=>ac.abort(),12000); try{ const r=await fetch(u,{signal:ac.signal}); if(r.ok){ const x=json? await r.json() : await r.text(); clearTimeout(tm); return x; } }catch(e){} clearTimeout(tm);} throw new Error('fail '+u.slice(0,70)); };
J.stage='block_top'; const bt=(await get(`https://data.10jqka.com.cn/dataapi/limit_up/block_top?filter=HS,GEM2STAR&date=${D}`)).data||[];
const blocks=bt.map((b,i)=>({thsRank:i+1,code:b.code,name:b.name,change:+(+b.change).toFixed(2),ztn:b.limit_up_num,stocks:(b.stock_list||[]).map(s=>s.code)})).sort((a,b)=>b.change-a.change);
blocks.forEach((b,i)=>b.rank=i+1);
J.stage='reason'; const reason={}; for(let p=1;p<=3;p++){ const r=await get(`https://data.10jqka.com.cn/dataapi/limit_up/limit_up_pool?page=${p}&limit=100&field=199112,10,9001,330323,330324,330325,9002,330329,133971,133970,1968584,3475914,9003,9004&filter=HS,GEM2STAR&order_field=330324&order_type=0&date=${D}`); (r.data.info||[]).forEach(x=>reason[x.code]=x.reason_type); if((r.data.info||[]).length<100) break; }
J.stage='concept'; const CON={}; let i=0;
await Promise.all(Array.from({length:6},async()=>{ while(i<codes.length){ const c=codes[i++]; try{ const r=await get(`https://basic.10jqka.com.cn/api/stockph/conceptdetail/${c}/`); CON[c]=(r.data||[]).map(x=>x.title); }catch(e){ CON[c]=[]; } J.prog++; } }));
const assign={};
codes.forEach(c=>{ const mem=blocks.filter(b=>b.stocks.includes(c)||(CON[c]||[]).includes(b.name)).sort((x,y)=>x.rank-y.rank);
  assign[c]= mem.length? {name:mem[0].name, rank:mem[0].rank, all:mem.map(b=>b.name)} : {name:(reason[c]||'').split('+')[0]||(CON[c]||[])[0]||'其他', rank:99, all:[]}; });
const cnt={}; Object.values(assign).forEach(a=>{ if(a.rank<99) cnt[a.name]=(cnt[a.name]||0)+1; });
J.stage='bkmin'; const T=window.OUT.T, sectors=[];
for(const b of blocks.filter(b=>cnt[b.name]).slice(0,8)){ try{ const t=await get(`https://d.10jqka.com.cn/v6/time/bk_${b.code}/last.js`,false); const js=JSON.parse(t.slice(t.indexOf('(')+1,t.lastIndexOf(')'))); const d=js['bk_'+b.code]; const pre=+d.pre; const mp={}; d.data.split(';').forEach(l=>{ const a=l.split(','); mp[a[0]]=+a[1]; }); let last=null; const p=T.map(tt=>{ if(mp[tt]>0) last=mp[tt]; return last; }); const f=p.find(v=>v!=null);
  sectors.push({name:b.name,code:b.code,rank:b.rank,change:b.change,ztn:b.ztn,n:0,hits:cnt[b.name],date:d.date,p:p.map(v=>Math.round(((v==null?f:v)/pre-1)*10000))}); }catch(e){ J['bkfail_'+b.code]=String(e); } }
window.OUT.sectors_em=window.OUT.sectors; window.OUT.sectors=sectors;
window.OUT.s.forEach(s=>{ const a=assign[s.c]; s.ind_em=s.ind; s.ind=a.name; s.concepts=a.all.slice(0,4); s.reason=reason[s.c]||''; });
window.OUT.concept_blocks=blocks.map(({stocks,...r})=>({...r,n:stocks.length}));
try{ localStorage.setItem('zt_OUT_'+D, JSON.stringify(window.OUT)); }catch(e){}
J.res={order:sectors.map(s=>`${s.rank}.${s.name} ${s.change}% 入选${s.hits}`), unassigned:codes.filter(c=>assign[c].rank===99).length}; J.done=true;
}catch(e){window.CJ.err=String(e&&e.stack||e)}})(); 'started';
