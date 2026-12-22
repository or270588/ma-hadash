// Reads the store's public product list and updates site/data.json. No AI, no dependencies.
import {readFile,writeFile} from 'node:fs/promises';
const STORE={name:'פוט לוקר',base:process.env.STORE_BASE||'https://footlocker.co.il'};
const FILE=process.env.DATA||'site/data.json',WAIT=+(process.env.WAIT??1500),DAY=864e5;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function page(n){
  for(let t=0;t<3;t++){
    const r=await fetch(`${STORE.base}/products.json?limit=250&page=${n}`,{headers:{'user-agent':'ma-hadash-feed/1.0 (personal product feed)',accept:'application/json'}});
    if(r.ok)return (await r.json()).products;
    if(r.status!==429&&r.status<500)throw new Error(`HTTP ${r.status} on page ${n}`);
    await sleep(WAIT*10*(t+1));
  }
  throw new Error(`page ${n} kept failing`);
}
const clean=s=>s.replace(/סניקרס/g,'').replace(/\s+נעלי\s*$/,'').replace(/\s+/g,' ').trim();
export function toItem(p,now,old){
  const live=p.variants.filter(v=>v.available),pick=live.length?live:p.variants;
  const price=Math.min(...pick.map(v=>+v.price)),v=pick.find(x=>+x.price===price),was=+v.compare_at_price;
  const hist=old?.hist?[...old.hist]:[];if(!hist.length||hist.at(-1)[1]!==price)hist.push([now.slice(0,10),price]);
  const it={id:p.handle,store:STORE.name,name:clean(p.title)||p.title,brand:p.vendor,type:p.product_type,tags:p.tags.filter(t=>/[\u0590-\u05ff]/.test(t)),img:p.images[0]?.src,published:p.published_at,price,sizes:Object.fromEntries(p.variants.map(v=>[v.option1,!!v.available])),url:`${STORE.base}/products/${p.handle}`,firstSeen:old?.firstSeen||now,hist:hist.slice(-60)};
  if(was>price)it.was=was;
  const code=(p.variants[0]?.sku||'').match(/^[A-Z]{1,2}\d{4}-\d{3}/);if(code)it.code=code[0];
  return it;
}
if(process.argv[1]?.endsWith('scan.mjs')){
  const now=new Date().toISOString();
  let old={items:[]};try{old=JSON.parse(await readFile(FILE,'utf8'))}catch{}
  const by=new Map(old.items.map(i=>[i.id,i])),all=[];
  for(let n=1;n<=60;n++){const ps=await page(n);all.push(...ps);if(ps.length<250)break;await sleep(WAIT)}
  const items=[...new Map(all.map(p=>[p.handle,p])).values()].filter(p=>p.variants?.length&&p.images?.length).map(p=>toItem(p,now,by.get(p.handle)))
    .filter(i=>i.was||Date.now()-new Date(i.published)<365*DAY).sort((a,b)=>new Date(b.published)-new Date(a.published));
  // A half-empty answer must never wipe the feed and its price history.
  if(!items.length||(old.full&&items.length<old.items.length/2))throw new Error(`only ${items.length} items, keeping the old file`);
  await writeFile(FILE,JSON.stringify({at:now,full:true,items}));
  console.log(`${items.length} items, ${items.filter(i=>!by.has(i.id)).length} new, ${items.filter(i=>by.has(i.id)&&by.get(i.id).price>i.price).length} cheaper`);
}
