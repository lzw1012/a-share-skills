// 在内置浏览器的「新浪行情 JSON 页」里执行（该页不会自动刷新；东方财富涨停板页会自动刷新导致任务丢失）
// 打开：https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=1&num=5&sort=changepercent&asc=0&node=hs_a
// 用法：把 D 改成最近交易日（腾讯分时只给最近一个交易日），执行后轮询 window.ZTJ，done 后执行 download 片段。
window.ZTRUN=Date.now(); window.ZTJ={stage:'start',err:null,done:false,run:window.ZTRUN};
(async()=>{const RUN=window.ZTRUN; try{
const D='__DATE__', J=window.ZTJ, sleep=ms=>new Promise(r=>setTimeout(r,ms));
const j=async(u,n=3)=>{ for(let i=0;i<n;i++){ const ac=new AbortController(); const tm=setTimeout(()=>ac.abort(),12000); try{ const r=await fetch(u,{signal:ac.signal}); if(r.ok){ const x=await r.json(); clearTimeout(tm); return x; } }catch(e){} clearTimeout(tm); } throw new Error('fail '+u.slice(0,60)); };
const pre=c=>/^(92|8|4)/.test(c)?'bj':/^(6|9)/.test(c)?'sh':'sz';
// 1) 涨停池（东财，含首封时间 fbt、炸板次数、连板数、几天几板）
J.stage='zt'; const zt=(await j(`https://push2ex.eastmoney.com/getTopicZTPool?ut=7eea3edcaed734bea9cbfc24409ed989&dpt=wz.ztzt&Pageindex=0&pagesize=1000&sort=fbt:asc&date=${D}`)).data.pool;
// 2) 涨幅榜（新浪，按涨幅降序翻页到 <10%；翻页失败时若上一页末尾已到 ~10% 则剩下的都是 10cm 涨停，已在涨停池里）
J.stage='sina'; let g=[]; for(let p=1;p<=4;p++){ let a; try{ a=await j(`https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=${p}&num=100&sort=changepercent&asc=0&node=hs_a`);}catch(e){ J.sinaNote='page'+p+' failed, last='+(g.length?g[g.length-1].changepercent:'-'); break; } g=g.concat(a); if(+a[a.length-1].changepercent<10) break; }
const zs=new Set(zt.map(x=>x.c)); const U=[];
zt.forEach(x=>U.push({c:x.c,sym:pre(x.c)+x.c,n:x.n,hy:x.hybk,zt:1,fbt:x.fbt,lbt:x.lbt,zbc:x.zbc,lbc:x.lbc,pct:+x.zdp.toFixed(2),amt:Math.round(x.amount/1e6),tj:x.zttj?x.zttj.days+'天'+x.zttj.ct+'板':''}));
g.forEach(x=>{ const c=x.code; if(zs.has(c)||/^N/.test(x.name)||+x.changepercent<10) return; U.push({c,sym:x.symbol,n:x.name,hy:'',zt:0,pct:+(+x.changepercent).toFixed(2),amt:Math.round(x.amount/1e6)}); });
J.nU=U.length;
// 3) 全市场东财行业（EM2016 取二级）
J.stage='ind'; const IND={};
for(let p=1;p<=60;p+=10){ const ps=[];for(let q=p;q<p+10;q++)ps.push(q);
  const rs=await Promise.all(ps.map(q=>j(`https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPT_F10_ORG_BASICINFO&columns=SECURITY_CODE,EM2016&pageSize=500&pageNumber=${q}`).catch(()=>null)));
  let any=false; rs.forEach(r=>{ if(r&&r.result&&r.result.data&&r.result.data.length){ any=true; r.result.data.forEach(x=>{ if(x.EM2016&&/^\d{6}$/.test(x.SECURITY_CODE)) IND[x.SECURITY_CODE]=x.EM2016.split('-')[1]; }); } }); J.ind=Object.keys(IND).length; J.indPage=p; if(!any) break; }
U.forEach(u=>{ u.ind=IND[u.c]||u.hy||'其他'; });
// 4) 分时（腾讯，最近交易日；统一成 241 个分钟点，单位 bp=0.01%）
const T=[];for(let m=570;m<=690;m++)T.push(String(Math.floor(m/60)).padStart(2,'0')+String(m%60).padStart(2,'0'));for(let m=781;m<=900;m++)T.push(String(Math.floor(m/60)).padStart(2,'0')+String(m%60).padStart(2,'0'));
const HOSTS=['https://ifzq.gtimg.cn','https://proxy.finance.qq.com/ifzqgtimg','https://web.ifzq.gtimg.cn']; let hi=0;
const getMin=async sym=>{ const r=await j(HOSTS[(hi++)%HOSTS.length]+'/appstock/app/minute/query?code='+sym,2); const d=r.data[sym]; const p0=+d.qt[sym][4]; const mp={}; d.data.data.forEach(l=>{const a=l.split(' '); mp[a[0]]=+a[1];}); let last=d.data.data.length? +d.data.data[0].split(' ')[1]:p0; return {date:d.data.date, pre:p0, p:T.map(t=>{ if(mp[t]>0) last=mp[t]; return Math.round((last/p0-1)*10000); })}; };
const pool=async(list,fn,k=12)=>{ const out={}; let i=0; await Promise.all(Array.from({length:k},async()=>{ while(i<list.length){ const s=list[i++]; try{ out[s]=await fn(s);}catch(e){} J.prog=(J.prog||0)+1; } })); return out; };
J.stage='min'; J.prog=0; const IDXS=['sh000001','sz399001','sz399006','sh000688'];
const M=await pool([...IDXS,...U.map(u=>u.sym)],getMin);
// 5) 板块：入选数最多的 8 个二级行业，全部成分股分时等权平均
J.stage='sector'; const cnt={}; U.forEach(u=>cnt[u.ind]=(cnt[u.ind]||0)+1);
const top=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,8).map(x=>x[0]);
const cons={}; const isA=c=>/^(00|30|60|68|92)/.test(c); top.forEach(s=>cons[s]=Object.keys(IND).filter(c=>IND[c]===s&&isA(c)));
const need=[...new Set([].concat(...Object.values(cons)).map(c=>pre(c)+c))].filter(s=>!M[s]); J.need=need.length; J.prog=0;
const M2=await pool(need,getMin,8); Object.assign(M2,M);
const sectors=top.map(s=>{ const ss=cons[s].map(c=>M2[pre(c)+c]).filter(x=>x&&x.date===D); const p=T.map((_,i)=>Math.round(ss.reduce((a,x)=>a+x.p[i],0)/ss.length)); return {name:s,n:ss.length,hits:cnt[s],p}; });
if(window.ZTRUN!==RUN) return; // 有更新的任务在跑，丢弃本次结果
window.M_RAW=M; window.OUT={date:D, made:new Date().toISOString(), T, idx:Object.fromEntries(IDXS.map(s=>[s,M[s]])), sectors, s:U.filter(u=>M[u.sym]&&M[u.sym].date===D).map(u=>({...u, pre:M[u.sym].pre, p:M[u.sym].p}))};
// 6) 实时涨停/跌停数：每分钟处于交易所涨停价/跌停价（腾讯 qt[47]/qt[48]）的个股数，全市场（剔除 N/C 无涨跌幅新股）
J.stage='limits'; J.prog=0;
const pool2=api=>j(`https://push2ex.eastmoney.com/${api}?ut=7eea3edcaed734bea9cbfc24409ed989&dpt=wz.ztzt&Pageindex=0&pagesize=1000&sort=${api==='getTopicDTPool'?'fund:asc':'fbt:asc'}&date=${D}`).then(r=>(r.data&&r.data.pool)||[]).catch(()=>[]);
const sinaR=async(asc,stop,node='hs_a')=>{ let out=[]; for(let p=1;p<=12;p++){ let a; try{ a=await j(`https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=${p}&num=100&sort=changepercent&asc=${asc}&node=${node}`);}catch(e){ break;} if(!a||!a.length) break; out=out.concat(a); if(stop(+a[a.length-1].changepercent)) break; } return out; };
const CAND={}; const addC=c=>{ if(/^\d{6}$/.test(c)) CAND[c]=1; };
zt.forEach(x=>addC(x.c)); (await pool2('getTopicZBPool')).forEach(x=>addC(x.c)); (await pool2('getTopicDTPool')).forEach(x=>addC(x.c));
(await sinaR(0,v=>v<4.5)).forEach(x=>{ if(!/^[NC]/.test(x.name)) addC(x.code); }); (await sinaR(1,v=>v>-3)).forEach(x=>{ if(!/^[NC]/.test(x.name)) addC(x.code); });
const getRaw=async sym=>{ const r=await j(HOSTS[(hi++)%HOSTS.length]+'/appstock/app/minute/query?code='+sym,3); const d=r.data[sym], q=d.qt[sym]; return {date:d.data.date, n:q[1], pre:+q[4], lu:+q[47], ld:+q[48], pts:d.data.data.map(l=>{const a=l.split(' ');return [a[0],+a[1]]})}; };
const RAW=await pool(Object.keys(CAND).map(c=>pre(c)+c),getRaw,6);
const ztc=T.map(()=>0), dtc=T.map(()=>0);
// 口径（与东财涨停/跌停池一致）：剔除 ST、退市整理、N/C 新股；跌停不含北交所
Object.entries(RAW).forEach(([sym,d])=>{ if(d.date!==D||!(d.lu>0)||!(d.ld>0)||/^[NC]/.test(d.n)||/ST|退/.test(d.n)) return; const bj=sym.startsWith('bj'); const mp={}; d.pts.forEach(([t,p])=>mp[t]=p); let last=d.pts.length?d.pts[0][1]:d.pre;
  T.forEach((t,k)=>{ if(mp[t]>0) last=mp[t]; if(last>=d.lu-1e-9) ztc[k]++; if(!bj && last<=d.ld+1e-9) dtc[k]++; }); });
// 7) 全市场量能：沪（sh000001）+ 深（sz399001，即深市全部）+ 京（北交所逐只：分钟成交量差×价×100，按新浪全日成交额校准）；昨日同口径
J.stage='vol'; J.prog=0;
const dayQ=async sym=>{ const r=await j(HOSTS[(hi++)%HOSTS.length]+'/appstock/app/day/query?code='+sym,3); return r.data[sym].data; };
const cumAmt=(days,date)=>{ const dd=days&&days.find(x=>x.date===date); if(!dd) return T.map(()=>0); const mp={}; dd.data.forEach(l=>{const a=l.split(' '); mp[a[0]]=+a[3];}); let last=0; return T.map(t=>{ if(mp[t]>0) last=mp[t]; return last; }); };
const cumBJ=(lines,m)=>{ const mp={}; let pv=0, acc=0; lines.forEach(l=>{ const a=l.split(' '); acc+=Math.max(0,+a[2]-pv)*(+a[1])*m; pv=+a[2]; mp[a[0]]=acc; }); let last=0; return T.map(t=>{ if(mp[t]!=null) last=mp[t]; return last; }); };
const shD=await dayQ('sh000001'), szD=await dayQ('sz399001'); const YD=shD.map(x=>x.date).filter(d=>d<D).sort().pop();
const bjL=await sinaR(0,()=>false,'hs_bjs'); const bjT=T.map(()=>0), bjY=T.map(()=>0); let bi=0;
await Promise.all(Array.from({length:6},async()=>{ while(bi<bjL.length){ const x=bjL[bi++]; try{ const days=await dayQ(x.symbol); const td=days.find(d=>d.date===D), yd=days.find(d=>d.date===YD); const tot=+x.amount;
  if(td){ const raw=cumBJ(td.data,100); const sc=raw[240]>0&&tot>0? tot/raw[240] : 1; cumBJ(td.data,100*sc).forEach((v,z)=>bjT[z]+=v); }
  if(yd) cumBJ(yd.data,100).forEach((v,z)=>bjY[z]+=v); }catch(e){} J.prog++; } }));
const a1=cumAmt(shD,D), a2=cumAmt(szD,D), b1=cumAmt(shD,YD), b2=cumAmt(szD,YD);
const vt=T.map((_,z)=>Math.round((a1[z]+a2[z]+bjT[z])/1e6)/100), vy=T.map((_,z)=>Math.round((b1[z]+b2[z]+bjY[z])/1e6)/100);
if(window.ZTRUN!==RUN) return;
window.OUT.extra={ztc,dtc,vol:{today:vt,yday:vy,ydate:YD,unit:'亿元',bj:{today:Math.round(bjT[240]/1e6)/100,yday:Math.round(bjY[240]/1e6)/100,n:bjL.length},scope:'沪深京全市场'}};
J.limits=`涨停 ${ztc[240]}(峰${Math.max(...ztc)}) 跌停 ${dtc[240]}(峰${Math.max(...dtc)})`; J.vol=`${vt[240]}亿 vs ${YD} ${vy[240]}亿`;
try{ localStorage.setItem('zt_OUT_'+D, JSON.stringify(window.OUT)); }catch(e){}
J.minDate=M['sh000001']&&M['sh000001'].date; J.size=JSON.stringify(window.OUT).length; J.n=window.OUT.s.length; J.top=sectors.map(s=>`${s.name}:${s.hits}/${s.n}`); J.done=true;
}catch(e){window.ZTJ.err=String(e&&e.stack||e)}})(); 'started';
// ---- download 片段（job done 后单独执行）----
// const b=new Blob([JSON.stringify(window.OUT)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download='zt_'+window.OUT.date+'.json'; document.body.appendChild(a); a.click(); 'downloaded '+b.size
