/* AdGenius Client Portal · Download report
   Builds A4 landscape pages from the numbers on screen (same brand / branch / dates),
   compares them with the period just before, and saves them as a PDF through the browser.
   Meta-only view (brands with no Monday sales): spend, messages and leads pages only, no sales pages. */
(function(){
var A = window.AGP; if(!A) return;
function $(id){ return document.getElementById(id); }
var esc=A.esc, peso=A.peso, int=A.int;
var DOW=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
var busy=false, prevCache={};

// ---------- helpers ----------
function niceRange(f,t){ var a=A.parse(f), b=A.parse(t), y=b.getUTCFullYear();
  return f===t ? A.nice(f)+", "+y : A.nice(f)+" – "+A.nice(t)+", "+y; }
function pctTxt(v){ return isFinite(v) ? Math.round(v*100)+"%" : "—"; }
function ratio(a,b){ return b>0 ? a/b : NaN; }
function x2(v){ return isFinite(v)&&v>0 ? v.toFixed(2)+"×" : "—"; }
// change cell: kind "num" = % change, "pts" = percentage points; better = "up" | "down" | "none"
function change(cur, prev, kind, better){
  if(!isFinite(cur)||!isFinite(prev)) return {txt:"—", cls:"flat", v:NaN};
  var d = kind==="pts" ? (cur-prev)*100 : (prev ? (cur-prev)/Math.abs(prev)*100 : NaN);
  if(!isFinite(d)) return {txt: cur>0?"new":"—", cls:"flat", v:NaN};
  var r=Math.round(d*10)/10, s=Math.abs(r)<0.05 ? "0" : (r>0?"▲ ":"▼ ")+Math.abs(r).toFixed(Math.abs(r)>=10?0:1)+(kind==="pts"?" pts":"%");
  var cls = Math.abs(r)<0.05||better==="none" ? "flat" : ((r>0)===(better==="up") ? "up" : "down");
  return {txt:s, cls:cls, v:d};
}
function logoHtml(d){ return d.client.logo ? '<img src="'+esc(d.client.logo)+'" alt="">' : '<img src="adgenius-logo.png" alt="">'; }
function recent(d){ var n=new Date(Date.now()+8*3600e3), t=n.toISOString().slice(0,10); return d.range.to>=A.addDays(t,-1); }
function chunk(a,n){ var o=[]; for(var i=0;i<a.length;i+=n) o.push(a.slice(i,i+n)); return o; }

// run the portal's own math on a payload (current or previous period)
function snap(data, branchIdx){
  var s=A.state, d0=s.data, b0=s.branch, out;
  s.data=data; s.branch=branchIdx;
  try{ var C=A.compute(); out={C:C, X:A.taliData(), BB:A.brandBranchRows(C), MR:A.metaAdRows?A.metaAdRows():[]}; }
  finally{ s.data=d0; s.branch=b0; }
  return out;
}
// ROAS / cost per booking use only the spend of brands with Monday sales (sspend = spend unless Meta-only brands are in view)
function metrics(C){
  var T=C.T, n=C.days.length||1, res=T.msgs+T.leads;
  return { g:T.g, bk:T.bk, ar:T.ar, pc:T.pc, spend:T.spend, msgs:T.msgs, perDay:T.g/n,
    show:ratio(T.ar,T.bk), aov:ratio(T.g,T.pc), roas:C.spendOk?ratio(T.g,T.sspend):NaN,
    cpb:C.spendOk?ratio(T.sspend,T.bk):NaN, cpm:C.spendOk?ratio(T.spend,T.msgs):NaN, spendOk:C.spendOk,
    meta:!!C.meta, mixed:!!C.mixed, leads:T.leads, res:res, cpl:C.spendOk?ratio(T.spend,T.leads):NaN, cpr:C.spendOk?ratio(T.spend,res):NaN,
    spendDay:T.spend/n, msgsDay:T.msgs/n, leadsDay:T.leads/n };
}

// ---------- data ----------
function fetchPrev(d){
  var len=Math.round((A.parse(d.range.to)-A.parse(d.range.from))/864e5)+1;
  var to=A.addDays(d.range.from,-1), from=A.addDays(to,-(len-1)), key=from+"|"+to;
  if(prevCache[key]) return Promise.resolve(prevCache[key]);
  return fetch(A.API+"?t="+encodeURIComponent(A.state.token)+"&from="+from+"&to="+to)
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(j){ if(j&&j.cells) prevCache[key]=j; return j&&j.cells?j:null; })
    .catch(function(){ return null; });
}

// ---------- pages ----------
function page(d, title, body, cls){
  return '<section class="rpage'+(cls?" "+cls:"")+'">'+
    (cls==="cover"?'':'<header class="rhead"><div class="rlogo">'+logoHtml(d)+'<span>'+esc(d.client.name)+'</span></div><div class="rtitle">'+esc(title)+'</div><div class="rmeta">'+esc(rangeTxt)+'</div></header>')+
    '<div class="rbody">'+body+'</div>'+
    '<footer class="rfoot"><span>'+esc(scopeTxt)+' · '+esc(srcTxt)+'</span><span class="pg"></span></footer></section>';
}
var rangeTxt="", scopeTxt="", srcTxt="Sales from Monday.com · Ad spend from Meta Ads";

function coverPage(d, M, P){
  function st(label, v, c){ return '<div class="stat"><span>'+label+'</span><b>'+v+'</b><i class="'+(c?c.cls:"flat")+'">'+(c&&c.txt!=="—"?c.txt+" vs last period":"&nbsp;")+'</i></div>'; }
  var s = st("Gross sales", peso(M.g), P&&change(M.g,P.g,"num","up")) +
    (M.spendOk ? st("Ad spend", peso(M.spend), P&&change(M.spend,P.spend,"num","none")) + st("ROAS", x2(M.roas), P&&change(M.roas,P.roas,"num","up"))
               : st("Arrived", int(M.ar), P&&change(M.ar,P.ar,"num","up")) + st("Show-up rate", pctTxt(M.show), P&&change(M.show,P.show,"pts","up"))) +
    st("Bookings", int(M.bk), P&&change(M.bk,P.bk,"num","up"));
  var logo = d.client.logo ? '<img class="clogo" src="'+esc(d.client.logo)+'" alt="">' : '<img class="clogo" src="adgenius-logo.png" alt="">';
  return page(d,"",
    logo+'<div class="kick">Performance report</div><h1>'+esc(d.client.name)+'</h1>'+
    '<div class="per">'+esc(rangeTxt)+(scopeTxt!==d.client.name?' · '+esc(scopeTxt.replace(d.client.name+" · ","")):'')+'</div>'+
    '<div class="stats">'+s+'</div>'+
    '<div class="src">Prepared by AdGenius on '+esc(new Date().toLocaleDateString("en-PH",{month:"long",day:"numeric",year:"numeric"}))+' · Sales from Monday.com · Ad spend from Meta Ads</div>',"cover");
}

function comparePage(d, M, P, prevRange){
  var rows=[["Gross sales","g",peso,"num","up"],["Bookings","bk",int,"num","up"],["Arrived","ar",int,"num","up"],["Show-up rate","show",pctTxt,"pts","up"],
    ["Paying clients","pc",int,"num","up"],["Average sale per paying client","aov",function(v){return isFinite(v)?peso(v):"—";},"num","up"],["Gross per day","perDay",peso,"num","up"]];
  if(M.spendOk) rows=rows.concat([["Ad spend","spend",peso,"num","none"],["ROAS (gross ÷ ad spend)","roas",x2,"num","up"],
    ["Cost per booking","cpb",function(v){return isFinite(v)?peso(v):"—";},"num","down"],["Messages","msgs",int,"num","up"],["Cost per message","cpm",function(v){return isFinite(v)?peso(v,2):"—";},"num","down"]]);
  var t='<table><thead><tr><th>Metric</th><th>This period</th><th>Last period</th><th>Change</th></tr></thead><tbody>'+
    rows.map(function(r){ var c=P?change(M[r[1]],P[r[1]],r[3],r[4]):{txt:"—",cls:"flat"};
      return '<tr><td class="l">'+r[0]+'</td><td class="n">'+r[2](M[r[1]])+'</td><td class="n">'+(P?r[2](P[r[1]]):"—")+'</td><td class="n '+c.cls+'">'+c.txt+'</td></tr>'; }).join("")+'</tbody></table>';
  var hl=[];
  if(P){
    var cg=change(M.g,P.g,"num","up");
    hl.push(['Gross '+(M.g>=P.g?"up":"down")+' '+cg.txt.replace(/[▲▼] /,""), peso(Math.abs(M.g-P.g))+(M.g>=P.g?" more":" less")+" than "+prevRange+" ("+peso(P.g)+")."]);
    if(M.spendOk&&isFinite(M.roas)&&isFinite(P.roas)) hl.push(['ROAS '+x2(P.roas)+' → '+x2(M.roas), M.roas>=P.roas?"Every peso of ad spend brought back more sales.":"Each peso of ad spend brought back less sales than last period."]);
    if(isFinite(M.show)&&isFinite(P.show)) hl.push(['Show-up rate '+pctTxt(M.show), (M.show>=P.show?"Up ":"Down ")+Math.abs(Math.round((M.show-P.show)*100))+" points: "+int(M.ar)+" of "+int(M.bk)+" bookings arrived."]);
    if(M.spendOk&&isFinite(M.cpb)&&isFinite(P.cpb)) hl.push(['Cost per booking '+peso(M.cpb), M.cpb<=P.cpb?"Cheaper than last period ("+peso(P.cpb)+").":"Higher than last period ("+peso(P.cpb)+")."]);
  } else hl.push(["No comparison","The period before these dates could not be loaded."]);
  return page(d,"This period vs last period",
    '<div class="note">Last period = the same number of days just before: '+esc(prevRange)+'.'+(recent(d)?' The last 1–2 days may still be getting encoded on Monday, so they can look low.':'')+(M.mixed?' ROAS and cost per booking use only the ad spend of brands with Monday sales; ad spend shows all brands.':'')+'</div>'+
    '<div class="rcmp"><div>'+t+'</div><div class="rhl"><h4>Highlights</h4>'+hl.map(function(h){ return '<div class="it"><b>'+esc(h[0])+'</b><span>'+esc(h[1])+'</span></div>'; }).join("")+'</div></div>');
}

// monthly target (when set) + the funnel from message to paying client
function targetFunnelPage(d, C){
  var I=A.targetInfo?A.targetInfo(C):null, T0=C.T, S=C.spendOk, body="";
  var T=Object.assign({},T0,{msgs:T0.smsgs,leads:T0.sleads,spend:T0.sspend}), top=T.msgs+T.leads; // bookings come only from brands with Monday sales
  var hasT=I&&!I.off;
  if(hasT){
    var full=I.done===I.dim, mn=A.title(new Date(Date.UTC(+I.m.slice(0,4),+I.m.slice(5,7)-1,1)).toLocaleDateString("en-PH",{month:"long",timeZone:"UTC"}));
    function f(x,v){ return x.fmt==="int"?int(Math.round(v)):peso(Math.round(v)); }
    body+='<h4 class="rsub">'+esc(mn)+' target'+(full?' · full month':' · day '+I.done+' of '+I.dim)+'</h4><table><thead><tr><th>Metric</th><th>So far</th><th>Target</th><th>Reached</th>'+(full?'':'<th>Should be by now</th><th>Heading for</th>')+'<th>Status</th></tr></thead><tbody>'+
      I.rows.map(function(x){ return '<tr><td class="l">'+esc(x.label)+'</td><td>'+f(x,x.actual)+'</td><td>'+f(x,x.target)+'</td><td>'+Math.round(x.target?x.actual/x.target*100:0)+'%</td>'+(full?'':'<td>'+Math.round(I.done/I.dim*100)+'%</td><td>'+(x.fmt==="int"?int(Math.round(x.proj)):A.pesoK(x.proj))+'</td>')+'<td><span class="rst '+x.st[0]+'">'+esc(x.st[1])+'</span></td></tr>'; }).join("")+'</tbody></table>'+
      (I.partial?'<div class="note" style="margin-top:6px">Counts only the brands with a target ('+I.partial+' of '+I.of+').</div>':'');
  }
  var steps=[];
  if(S&&top>0) steps.push([T.leads&&T.msgs?"Messages & leads":T.leads?"Leads":"Messages",top,T.leads&&T.msgs?"message or lead":T.leads?"lead":"message"]);
  steps.push(["Bookings",T.bk,"booking","booked"],["Arrived",T.ar,"arrived client","showed up"]);
  if(C.hasPa) steps.push(["Paid",T.pa,"paying client","paid"]);
  var first=steps[0][1]||1;
  body+='<h4 class="rsub"'+(hasT?' style="margin-top:22px"':'')+'>From message to sale</h4><table><thead><tr><th>Step</th><th></th><th>Count</th><th>From the step before</th>'+(S&&T.spend>0?'<th>Ad spend per step</th>':'')+'</tr></thead><tbody>'+
    steps.map(function(st,i){ var prev=i?steps[i-1][1]:0;
      return '<tr><td class="l">'+esc(st[0])+'</td><td style="width:38%;text-align:left"><span class="sbar" style="width:'+(st[1]?Math.max(2,Math.min(100,st[1]/first*100)):0)+'%;'+(i===0&&steps[0][0]!=="Bookings"?'background:var(--spend)':'')+'"></span></td><td>'+int(st[1])+'</td><td>'+(i?(prev?A.stepPct(st[1],prev)+"% "+st[3]:"—"):"")+'</td>'+(S&&T.spend>0?'<td>'+(st[1]?peso(T.spend/st[1])+" per "+st[2]:"—")+'</td>':'')+'</tr>'; }).join("")+'</tbody></table>'+
    '<div class="note" style="margin-top:6px">Bookings, arrived and paid come from Monday and count every lead source'+(steps[0][0]!=="Bookings"?'; messages and leads come from Meta ads':'')+'. Paid = arrived clients with a sale.'+(C.hasPa&&T.pc>T.pa?' '+int(T.pc-T.pa)+' more booking'+(T.pc-T.pa===1?' has':'s have')+' a payment but no Arrived status yet.':'')+'</div>';
  return page(d, hasT?"Monthly target and funnel":"From message to sale", body);
}

function trendPage(d, C, M){
  var days=C.days, W=1043, H=470, pl=70, pr=12, pt=12, pb=34, iw=W-pl-pr, ih=H-pt-pb, sk=C.mixed?"sspend":"spend";
  var mx=0; days.forEach(function(x){ mx=Math.max(mx,x.g,C.spendOk?x[sk]:0); });
  var top=A.niceMax(mx||1), n=days.length, bw=iw/n, svg='';
  for(var k=0;k<=4;k++){ var v=top*k/4, y=pt+ih-ih*k/4;
    svg+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'" style="stroke:var(--line2)" stroke-width="1"/><text x="'+(pl-8)+'" y="'+(y+4)+'" text-anchor="end" font-size="11" style="fill:var(--ink3)">'+A.pesoK(v)+'</text>'; }
  var step=Math.ceil(n/16);
  days.forEach(function(x,i){ var h=x.g/top*ih, X=pl+i*bw+bw*0.18, w=Math.max(2,bw*0.64);
    if(h>0) svg+='<rect x="'+X.toFixed(1)+'" y="'+(pt+ih-h).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="'+Math.min(4,w/2)+'" style="fill:var(--accent)"/>';
    if(i%step===0) svg+='<text x="'+(pl+i*bw+bw/2).toFixed(1)+'" y="'+(H-12)+'" text-anchor="middle" font-size="11" style="fill:var(--ink3)">'+A.short(x.d)+'</text>'; });
  if(C.spendOk){ var pts=days.map(function(x,i){ return (pl+i*bw+bw/2).toFixed(1)+","+(pt+ih-x[sk]/top*ih).toFixed(1); }).join(" ");
    svg+='<polyline points="'+pts+'" fill="none" style="stroke:var(--spend)" stroke-width="2" stroke-linejoin="round"/>'; }
  var best=days.slice().sort(function(a,b){return b.g-a.g;})[0]||{g:0,d:d.range.from};
  var bkBest=days.slice().sort(function(a,b){return b.bk-a.bk;})[0]||{bk:0,d:d.range.from};
  var dow=[0,0,0,0,0,0,0], dn=[0,0,0,0,0,0,0]; days.forEach(function(x){ var w=A.parse(x.d).getUTCDay(); dow[w]+=x.g; dn[w]++; });
  var bw2=0; for(var i=1;i<7;i++) if(dn[i]&&dow[i]/dn[i]>dow[bw2]/(dn[bw2]||1)) bw2=i;
  var tiles='<div class="rtiles">'+
    '<div class="rtile"><span>Best day</span><b>'+peso(best.g)+'</b><i>'+esc(A.nice(best.d))+'</i></div>'+
    '<div class="rtile"><span>Average per day</span><b>'+peso(M.perDay)+'</b><i>'+int(days.length)+' days</i></div>'+
    '<div class="rtile"><span>Most bookings</span><b>'+int(bkBest.bk)+'</b><i>'+esc(A.nice(bkBest.d))+'</i></div>'+
    '<div class="rtile"><span>Strongest weekday</span><b>'+DOW[bw2]+'</b><i>'+(dn[bw2]?peso(dow[bw2]/dn[bw2])+" average gross":"&nbsp;")+'</i></div></div>';
  return page(d,"Daily sales trend",
    '<div class="rlegend"><span><i style="background:var(--accent)"></i>Gross sales</span>'+(C.spendOk?'<span><i style="background:var(--spend);height:3px;vertical-align:3px"></i>'+(C.mixed?'Ad spend of brands with sales':'Ad spend')+'</span>':'<span class="note">Ad spend is per brand, so it shows only when all branches are picked.</span>')+'</div>'+
    '<div class="rchart"><svg viewBox="0 0 '+W+' '+H+'" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Gross sales per day">'+svg+'</svg></div>'+tiles);
}

function branchPages(d, C, BB){
  var list=BB.list.filter(function(b){ return b.bk>0||b.g>0; }), tot=list.reduce(function(s,b){return s+b.g;},0)||1;
  if(!list.length) return [];
  var multi=d.client.brands.length>1, mx=list[0].g||1;
  return chunk(list,13).map(function(part,pi,all){
    var rows=part.map(function(b,i){ var r=pi*13+i+1;
      return '<tr><td class="l">'+r+'. '+esc(b.name)+(multi?'<span class="tag">'+esc(A.title(d.client.brands[b.p].page))+'</span>':'')+'</td>'+
        '<td class="n"><span class="sbar" style="width:'+Math.max(2,Math.round(b.g/mx*70))+'px"></span>'+peso(b.g)+'</td><td class="n">'+pctTxt(b.g/tot)+'</td>'+
        '<td class="n">'+int(b.bk)+'</td><td class="n">'+int(b.ar)+'</td><td class="n">'+pctTxt(ratio(b.ar,b.bk))+'</td><td class="n">'+int(b.pc)+'</td>'+
        '<td class="n">'+(b.pc?peso(b.g/b.pc):"—")+'</td><td class="n">'+(b.g?pctTxt((b.g-b.ng)/b.g):"—")+'</td></tr>'; }).join("");
    var T=C.T, foot = pi===all.length-1 ? '<tr class="tot"><td class="l">All branches</td><td class="n">'+peso(T.g)+'</td><td class="n">100%</td><td class="n">'+int(T.bk)+'</td><td class="n">'+int(T.ar)+'</td><td class="n">'+pctTxt(ratio(T.ar,T.bk))+'</td><td class="n">'+int(T.pc)+'</td><td class="n">'+(T.pc?peso(T.g/T.pc):"—")+'</td><td class="n"></td></tr>' : '';
    return page(d,"Branch scorecard"+(all.length>1?" ("+(pi+1)+" of "+all.length+")":""),
      '<table><thead><tr><th>Branch</th><th>Gross</th><th>Share</th><th>Bookings</th><th>Arrived</th><th>Show-up</th><th>Paying</th><th>Avg sale</th><th>With AD ID</th></tr></thead><tbody>'+rows+foot+'</tbody></table>'+
      '<div class="note">Show-up = arrived ÷ bookings. Avg sale = gross ÷ paying clients. With AD ID = share of gross matched to an ad.</div>');
  });
}

function winnersPage(d, X, roasOk){
  var w=X.rows.filter(function(r){ return r.found&&r.g>0; }).sort(function(a,b){ return b.g-a.g; }).slice(0,6);
  if(!w.length) return "";
  var S=!d.client.branchLock;
  var cards=w.map(function(r,i){ var cr=A.crOf(r.id)||{}, p=A.postId(cr), roas=r.spend>0?r.g/r.spend:0;
    return '<div class="rwin"><div class="im">'+(cr.thumb?'<img src="'+esc(cr.thumb)+'" alt="">':'No preview')+'<b>#'+(i+1)+'</b></div><div class="bd">'+
      '<div class="nm">'+esc(r.name)+'</div><div class="sm">'+esc(r.campaign)+'</div><div class="sm">'+esc(r.adset)+'</div>'+
      '<div class="st"><div><span>Gross</span><b>'+A.pesoK(r.g)+'</b></div><div><span>ROAS</span><b>'+(roasOk&&roas?roas.toFixed(1)+"×":"—")+'</b></div><div><span>Spend</span><b>'+(S?A.pesoK(r.spend):"—")+'</b></div><div><span>Bookings</span><b>'+int(r.bk)+'</b></div></div>'+
      (p?'<div class="sm">Post ID: '+esc(p.full)+'</div>':'')+
      '<div class="lk">'+(cr.preview?'<a href="'+esc(cr.preview)+'">View ad ↗</a>':'')+(cr.post?'<a href="'+esc(cr.post)+'">FB post ↗</a>':'')+(cr.ig?'<a href="'+esc(cr.ig)+'">IG ↗</a>':'')+'</div>'+
    '</div></div>'; }).join("");
  return page(d,"Top winning creatives",'<div class="note">Ranked by gross sales on Monday matched to each ad by its AD ID. Links open the ad preview or post.</div><div class="rwins">'+cards+'</div>');
}

function campaignPage(d, X, roasOk){
  if(d.client.branchLock) return "";
  var g={}; X.rows.forEach(function(r){ if(!r.found) return; var k=r.campaign||"(no campaign name)";
    var c=g[k]||(g[k]={name:k,spend:0,g:0,bk:0,ar:0,ads:0}); c.spend+=r.spend; c.g+=r.g; c.bk+=r.bk; c.ar+=r.ar; if(r.spend>0) c.ads++; });
  var list=Object.keys(g).map(function(k){return g[k];}).filter(function(c){ return c.spend>0||c.g>0; }).sort(function(a,b){ return b.g-a.g||b.spend-a.spend; });
  if(!list.length) return "";
  var top=list.slice(0,14), rest=list.slice(14), mx=Math.max.apply(null,top.map(function(c){return c.g;}))||1;
  if(rest.length) top.push(rest.reduce(function(o,c){ o.spend+=c.spend; o.g+=c.g; o.bk+=c.bk; o.ar+=c.ar; o.ads+=c.ads; return o; },{name:"Other "+rest.length+" campaigns",spend:0,g:0,bk:0,ar:0,ads:0,other:true}));
  var T=list.reduce(function(o,c){ o.spend+=c.spend; o.g+=c.g; o.bk+=c.bk; o.ar+=c.ar; o.ads+=c.ads; return o; },{spend:0,g:0,bk:0,ar:0,ads:0});
  function row(c,cls){ return '<tr'+(cls?' class="'+cls+'"':'')+'><td class="l"><span class="ell">'+esc(c.name)+'</span></td><td class="n">'+int(c.ads)+'</td><td class="n">'+(roasOk?peso(c.spend):"—")+'</td>'+
    '<td class="n">'+(cls||c.other?'':'<span class="sbar" style="width:'+Math.max(2,Math.round(c.g/mx*60))+'px"></span>')+peso(c.g)+'</td><td class="n">'+(roasOk?x2(ratio(c.g,c.spend)):"—")+'</td><td class="n">'+int(c.bk)+'</td><td class="n">'+int(c.ar)+'</td><td class="n">'+(roasOk&&c.bk&&c.spend?peso(c.spend/c.bk):"—")+'</td></tr>'; }
  return page(d,"Campaign summary",
    '<table><thead><tr><th>Campaign</th><th>Ads</th><th>Ad spend</th><th>Gross</th><th>ROAS</th><th>Bookings</th><th>Arrived</th><th>Cost / booking</th></tr></thead><tbody>'+
    top.map(function(c){ return row(c); }).join("")+row({name:"All campaigns",spend:T.spend,g:T.g,bk:T.bk,ar:T.ar,ads:T.ads},"tot")+'</tbody></table>'+
    '<div class="note">Gross and bookings here are only the ones with an AD ID on Monday. Ads = ads with spend in these dates.'+(roasOk?'':' Ad spend is per brand, so it shows only when all branches are picked.')+(A.mixedView&&A.mixedView()?' Meta-only brands (no Monday sales) are not in this table.':'')+'</div>');
}

function healthPage(d, C, X){
  var c=d.checks; if(!c||d.client.role!=="admin") return "";
  var T=X.T, tagged=T.allg?(T.allg-T.ng)/T.allg:NaN, other=c.otherPage.reduce(function(s,o){return s+o.g;},0), otherN=c.otherPage.reduce(function(s,o){return s+o.rows;},0);
  var moved=(c.byAd||[]).reduce(function(s,o){return s+o.g;},0), movedN=(c.byAd||[]).reduce(function(s,o){return s+o.rows;},0);
  var tiles='<div class="rtiles">'+
    '<div class="rtile"><span>Gross with AD ID</span><b>'+pctTxt(tagged)+'</b><i>'+peso(T.allg-T.ng)+' of '+peso(T.allg)+'</i></div>'+
    '<div class="rtile"><span>Bookings with no AD ID</span><b>'+int(T.ni)+'</b><i>'+peso(T.ng)+' gross can’t be matched to an ad</i></div>'+
    '<div class="rtile"><span>Rows not counted</span><b>'+int(otherN)+'</b><i>'+peso(other)+' with no brand Page'+(c.noDate?' · '+int(c.noDate)+' with no date':'')+'</i></div>'+
    '<div class="rtile"><span>Counted by AD ID</span><b>'+int(movedN)+'</b><i>'+peso(moved)+' had no Page, matched by the ad account</i></div></div>';
  var br=X.branches.filter(function(b){ return b.ni>0; }).sort(function(a,b){ return b.ng-a.ng; }).slice(0,10);
  var t=br.length?'<h4>Branches to tag on Monday</h4><table><thead><tr><th>Branch</th><th>Bookings with no AD ID</th><th>Gross with no AD ID</th><th>Share of branch gross</th></tr></thead><tbody>'+
    br.map(function(b){ return '<tr><td class="l">'+esc(b.name)+'</td><td class="n">'+int(b.ni)+'</td><td class="n">'+peso(b.ng)+'</td><td class="n">'+pctTxt(ratio(b.ng,b.g))+'</td></tr>'; }).join("")+'</tbody></table>':'<div class="note">Every booking has an AD ID. Nice work.</div>';
  var op=c.otherPage.length?'<div class="note">Page not set on Monday: '+c.otherPage.map(function(o){ return esc(o.page)+" ("+o.rows+" rows, "+peso(o.g)+")"; }).join(", ")+'.</div>':'';
  return page(d,"Data health · team only",tiles+t+op+'<div class="note">This page is only in reports made from the admin view.</div>');
}

function nextSteps(d, C, X, M, P, roasOk){
  var out=[], rows=X.rows.filter(function(r){ return r.found; });
  var I=A.targetInfo?A.targetInfo(C):null;
  if(I&&!I.off){ var tg=I.rows.filter(function(r){ return r.k==="g"; })[0], mn=new Date(Date.UTC(+I.m.slice(0,4),+I.m.slice(5,7)-1,1)).toLocaleDateString("en-PH",{month:"long",timeZone:"UTC"});
    if(tg&&I.done<I.dim){
      if(tg.actual<tg.target&&tg.proj<tg.target) out.push(["fix","Target",mn+" gross is "+(tg.proj>=tg.target*0.9?"close to":"behind")+" the target", "At this pace the month ends near "+A.pesoK(tg.proj)+" of "+peso(tg.target)+". It needs "+peso(Math.round(tg.need))+" a day for the last "+tg.left+" days: push the top winners and follow up every open booking."]);
      else out.push(["scale","Target",mn+" gross is on track", "Heading for about "+A.pesoK(tg.proj)+" against a "+peso(tg.target)+" target. Keep the winners running and watch the cost per booking."]);
    } else if(tg) out.push([tg.actual>=tg.target?"scale":"fix","Target",mn+" target "+(tg.actual>=tg.target?"hit":"missed")+": "+Math.round(tg.actual/tg.target*100)+"%", peso(Math.round(tg.actual))+" of "+peso(tg.target)+". Use this month’s result to set next month’s target."]);
  }
  if(roasOk){
    var base=Math.max(3, isFinite(M.roas)?M.roas:0);
    rows.filter(function(r){ return r.spend>0&&r.bk>=2&&r.g/r.spend>=base; }).sort(function(a,b){ return b.g-a.g; }).slice(0,3).forEach(function(r){
      out.push(["scale","Scale","Give more budget to “"+r.name+"”", "ROAS "+(r.g/r.spend).toFixed(1)+"× from "+peso(r.spend)+" spend, "+int(r.bk)+" bookings. Raise its budget 20–30% and make 2 fresh versions of this creative."]); });
    var cpb=isFinite(M.cpb)?M.cpb:0, floor=Math.max(1000,cpb);
    rows.filter(function(r){ return r.spend>=floor&&r.bk===0; }).sort(function(a,b){ return b.spend-a.spend; }).slice(0,3).forEach(function(r){
      out.push(["fix","Fix","Check “"+r.name+"”", peso(r.spend)+" spent with no booking tagged on Monday. Make sure its bookings carry the AD ID; if not, pause it or swap the creative."]); });
  }
  if(P){
    var cg=P.g?(M.g-P.g)/P.g:0;
    if(cg<=-0.1) out.push(["watch","Watch","Sales are down "+Math.round(-cg*100)+"% vs last period","Look at which branches and ads dropped first. Refresh the top creative’s hook and check if any winning ad was paused."]);
    else if(cg>=0.1) out.push(["scale","Keep","Sales are up "+Math.round(cg*100)+"% vs last period","Keep the winning creatives running and scale slowly (20–30% every 3 days) so cost per booking stays steady."]);
    if(M.spendOk&&isFinite(M.cpm)&&isFinite(P.cpm)&&P.cpm>0&&(M.cpm-P.cpm)/P.cpm>=0.2) out.push(["watch","Watch","Cost per message is up "+Math.round((M.cpm-P.cpm)/P.cpm*100)+"%","Usually creative fatigue. Test 2–3 new hooks based on the top winner."]);
  }
  if(isFinite(M.show)&&M.bk>=10&&M.show<0.7) out.push(["fix","Fix","Only "+pctTxt(M.show)+" of bookings arrived","Send a reminder a day before and on the morning of the appointment, and offer an easy re-book."]);
  var lowB=C.branches.filter(function(b){ return b.bk>=5&&ratio(b.ar,b.bk)<0.6; }).sort(function(a,b){ return a.ar/a.bk-b.ar/b.bk; })[0];
  if(lowB) out.push(["fix","Fix","Low show-up at "+lowB.name, pctTxt(ratio(lowB.ar,lowB.bk))+" arrived ("+int(lowB.ar)+" of "+int(lowB.bk)+"). Call to confirm bookings for this branch."]);
  var T=X.T, tagged=T.allg?(T.allg-T.ng)/T.allg:1;
  if(T.allg&&tagged<0.8) out.push(["fix","Fix","Only "+pctTxt(tagged)+" of sales have an AD ID","Fill the AD ID on Monday for every booking, so each sale is matched to the ad that brought it."]);
  var w=rows.filter(function(r){ return r.g>0; }).sort(function(a,b){ return b.g-a.g; });
  if(w.length>1&&T.g>0&&w[0].g/T.g>=0.4) out.push(["watch","Watch","One ad brings "+pctTxt(w[0].g/T.g)+" of matched sales","Make 2–3 variations of “"+w[0].name+"” now, so results don’t drop when it gets tired."]);
  var days=C.days, dow=[0,0,0,0,0,0,0], dn=[0,0,0,0,0,0,0]; days.forEach(function(x){ var k=A.parse(x.d).getUTCDay(); dow[k]+=x.g; dn[k]++; });
  var bd=0; for(var i=1;i<7;i++) if(dn[i]&&dow[i]/dn[i]>dow[bd]/(dn[bd]||1)) bd=i;
  if(days.length>=14&&M.g>0) out.push(["scale","Plan",DOW[bd]+"s bring the most sales","Average "+peso(dow[bd]/(dn[bd]||1))+" gross. Keep ads strong the day before and make sure the branch is fully staffed."]);
  if(!out.length) out.push(["watch","Note","Not enough data yet","Pick a longer date range (at least 14 days) for clearer next steps."]);
  return page(d,"Next steps",'<div class="note">Made from the numbers in this report. Our team uses these as the plan for the next period.</div><div class="rrec">'+
    out.slice(0,10).map(function(o){ return '<div class="it '+o[0]+'"><em>'+o[1]+'</em><b>'+esc(o[2])+'</b><span>'+esc(o[3])+'</span></div>'; }).join("")+'</div>');
}

// ---------- Meta-only pages (brands with no Monday sales) ----------
function p2(v){ return isFinite(v)?peso(v,2):"—"; }
function hasL(M,P){ return M.leads>0||!!(P&&P.leads>0); }
function hasM(M,P){ return M.msgs>0||!!(P&&P.msgs>0)||!hasL(M,P); }
function metaCover(d, M, P){
  function st(label, v, c){ return '<div class="stat"><span>'+label+'</span><b>'+v+'</b><i class="'+(c?c.cls:"flat")+'">'+(c&&c.txt!=="—"?c.txt+" vs last period":"&nbsp;")+'</i></div>'; }
  var L=hasL(M,P), Ms=hasM(M,P);
  var s=st("Ad spend", peso(M.spend), P&&change(M.spend,P.spend,"num","none"));
  if(Ms) s+=st("Messages", int(M.msgs), P&&change(M.msgs,P.msgs,"num","up"))+st("Cost per message", p2(M.cpm), P&&change(M.cpm,P.cpm,"num","down"));
  if(L) s+=st("Leads", int(M.leads), P&&change(M.leads,P.leads,"num","up"))+(Ms?"":st("Cost per lead", p2(M.cpl), P&&change(M.cpl,P.cpl,"num","down")));
  if(!L) s+=st("Messages per day", (Math.round(M.msgsDay*10)/10).toLocaleString("en-PH"), P&&change(M.msgsDay,P.msgsDay,"num","up"));
  if(!Ms) s+=st("Leads per day", (Math.round(M.leadsDay*10)/10).toLocaleString("en-PH"), P&&change(M.leadsDay,P.leadsDay,"num","up"));
  var logo = d.client.logo ? '<img class="clogo" src="'+esc(d.client.logo)+'" alt="">' : '<img class="clogo" src="adgenius-logo.png" alt="">';
  return page(d,"",
    logo+'<div class="kick">Ads report</div><h1>'+esc(d.client.name)+'</h1>'+
    '<div class="per">'+esc(rangeTxt)+(scopeTxt!==d.client.name?' · '+esc(scopeTxt.replace(d.client.name+" · ","")):'')+'</div>'+
    '<div class="stats">'+s+'</div>'+
    '<div class="src">Prepared by AdGenius on '+esc(new Date().toLocaleDateString("en-PH",{month:"long",day:"numeric",year:"numeric"}))+' · '+esc(srcTxt)+'</div>',"cover");
}
function metaCompare(d, M, P, prevRange){
  var L=hasL(M,P), Ms=hasM(M,P), one=function(v){ return isFinite(v)?(Math.round(v*10)/10).toLocaleString("en-PH"):"—"; };
  var rows=[["Ad spend","spend",peso,"num","none"],["Ad spend per day","spendDay",peso,"num","none"]];
  if(Ms) rows.push(["Messages","msgs",int,"num","up"],["Messages per day","msgsDay",one,"num","up"],["Cost per message","cpm",p2,"num","down"]);
  if(L) rows.push(["Leads","leads",int,"num","up"],["Cost per lead","cpl",p2,"num","down"]);
  if(L&&Ms) rows.push(["Messages & leads","res",int,"num","up"],["Cost per message or lead","cpr",p2,"num","down"]);
  var t='<table><thead><tr><th>Metric</th><th>This period</th><th>Last period</th><th>Change</th></tr></thead><tbody>'+
    rows.map(function(r){ var c=P?change(M[r[1]],P[r[1]],r[3],r[4]):{txt:"—",cls:"flat"};
      return '<tr><td class="l">'+r[0]+'</td><td class="n">'+r[2](M[r[1]])+'</td><td class="n">'+(P?r[2](P[r[1]]):"—")+'</td><td class="n '+c.cls+'">'+c.txt+'</td></tr>'; }).join("")+'</tbody></table>';
  var hl=[];
  if(P){
    if(Ms){ var cm=change(M.msgs,P.msgs,"num","up");
      hl.push(['Messages '+(M.msgs>=P.msgs?"up":"down")+(cm.txt!=="—"&&cm.txt!=="new"?' '+cm.txt.replace(/[▲▼] /,""):""), int(Math.abs(M.msgs-P.msgs))+(M.msgs>=P.msgs?" more":" fewer")+" conversations than "+prevRange+" ("+int(P.msgs)+")."]);
      if(isFinite(M.cpm)&&isFinite(P.cpm)) hl.push(['Cost per message '+p2(P.cpm)+' → '+p2(M.cpm), M.cpm<=P.cpm?"Each conversation cost less than last period.":"Each conversation cost more than last period."]); }
    if(L){ hl.push(['Leads '+int(P.leads)+' → '+int(M.leads), M.leads>=P.leads?"More lead forms than last period.":"Fewer lead forms than last period."]);
      if(isFinite(M.cpl)&&isFinite(P.cpl)) hl.push(['Cost per lead '+p2(M.cpl), M.cpl<=P.cpl?"Cheaper than last period ("+p2(P.cpl)+").":"Higher than last period ("+p2(P.cpl)+")."]); }
    hl.push(['Ad spend '+peso(M.spend), (M.spend>=P.spend?"Up from ":"Down from ")+peso(P.spend)+" last period."]);
  } else hl.push(["No comparison","The period before these dates could not be loaded."]);
  return page(d,"This period vs last period",
    '<div class="note">Last period = the same number of days just before: '+esc(prevRange)+'. Messages = conversations started; leads = lead forms sent. Both come from Meta.</div>'+
    '<div class="rcmp"><div>'+t+'</div><div class="rhl"><h4>Highlights</h4>'+hl.map(function(h){ return '<div class="it"><b>'+esc(h[0])+'</b><span>'+esc(h[1])+'</span></div>'; }).join("")+'</div></div>');
}
// daily spend (bars, ₱ on the left) and messages (line, count on the right)
function metaTrend(d, C, M){
  var days=C.days, L=M.leads>0, useL=L&&!M.msgs, lk=useL?"leads":"msgs", ll=useL?"Leads":"Messages";
  var W=1043, H=470, pl=70, pr=46, pt=12, pb=34, iw=W-pl-pr, ih=H-pt-pb;
  var smax=A.niceMax(days.reduce(function(m,x){ return Math.max(m,x.spend); },0)||1), mmax=A.niceMax(days.reduce(function(m,x){ return Math.max(m,x[lk]); },0)||1);
  var n=days.length, bw=iw/n, svg='';
  for(var k=0;k<=4;k++){ var y=pt+ih-ih*k/4;
    svg+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'" style="stroke:var(--line2)" stroke-width="1"/><text x="'+(pl-8)+'" y="'+(y+4)+'" text-anchor="end" font-size="11" style="fill:var(--ink3)">'+A.pesoK(smax*k/4)+'</text><text x="'+(W-pr+8)+'" y="'+(y+4)+'" text-anchor="start" font-size="11" style="fill:var(--ink3)">'+int(mmax*k/4)+'</text>'; }
  var step=Math.ceil(n/16);
  days.forEach(function(x,i){ var h=x.spend/smax*ih, X=pl+i*bw+bw*0.18, w=Math.max(2,bw*0.64);
    if(h>0) svg+='<rect x="'+X.toFixed(1)+'" y="'+(pt+ih-h).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="'+Math.min(4,w/2)+'" style="fill:var(--spend)"/>';
    if(i%step===0) svg+='<text x="'+(pl+i*bw+bw/2).toFixed(1)+'" y="'+(H-12)+'" text-anchor="middle" font-size="11" style="fill:var(--ink3)">'+A.short(x.d)+'</text>'; });
  svg+='<polyline points="'+days.map(function(x,i){ return (pl+i*bw+bw/2).toFixed(1)+","+(pt+ih-x[lk]/mmax*ih).toFixed(1); }).join(" ")+'" fill="none" style="stroke:var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>';
  var most=days.slice().sort(function(a,b){ return b[lk]-a[lk]; })[0]||{d:d.range.from};
  var cheap=days.filter(function(x){ return x[lk]>0&&x.spend>0; }).sort(function(a,b){ return a.spend/a[lk]-b.spend/b[lk]; })[0];
  var dow=[0,0,0,0,0,0,0], dn=[0,0,0,0,0,0,0]; days.forEach(function(x){ var w=A.parse(x.d).getUTCDay(); dow[w]+=x[lk]; dn[w]++; });
  var bw2=0; for(var i=1;i<7;i++) if(dn[i]&&dow[i]/dn[i]>dow[bw2]/(dn[bw2]||1)) bw2=i;
  var tiles='<div class="rtiles">'+
    '<div class="rtile"><span>Most '+ll.toLowerCase()+'</span><b>'+int(most[lk]||0)+'</b><i>'+esc(A.nice(most.d))+'</i></div>'+
    '<div class="rtile"><span>Ad spend per day</span><b>'+peso(M.spendDay)+'</b><i>'+int(days.length)+' days</i></div>'+
    '<div class="rtile"><span>Cheapest day</span><b>'+(cheap?p2(cheap.spend/cheap[lk]):"—")+'</b><i>'+(cheap?esc(A.nice(cheap.d))+' · per '+(useL?"lead":"message"):"&nbsp;")+'</i></div>'+
    '<div class="rtile"><span>Strongest weekday</span><b>'+(M[lk]?DOW[bw2]:"—")+'</b><i>'+(M[lk]&&dn[bw2]?(Math.round(dow[bw2]/dn[bw2]*10)/10)+" "+ll.toLowerCase()+" a day on average":"&nbsp;")+'</i></div></div>';
  return page(d,"Daily ad spend and "+ll.toLowerCase(),
    '<div class="rlegend"><span><i style="background:var(--spend)"></i>Ad spend (left)</span><span><i style="background:var(--accent);height:3px;vertical-align:3px"></i>'+ll+' (right)</span></div>'+
    '<div class="rchart"><svg viewBox="0 0 '+W+' '+H+'" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Ad spend and '+ll.toLowerCase()+' per day">'+svg+'</svg></div>'+tiles);
}
function metaWinners(d, MR){
  var w=MR.filter(function(r){ return r.res>0; }).slice(0,6);
  if(!w.length) return "";
  var cards=w.map(function(r,i){ var cr=A.crOf(r.id)||{}, p=A.postId(cr), useL=r.leads>0&&!r.msgs;
    return '<div class="rwin"><div class="im">'+(cr.thumb?'<img src="'+esc(cr.thumb)+'" alt="">':'No preview')+'<b>#'+(i+1)+'</b></div><div class="bd">'+
      '<div class="nm">'+esc(r.name)+'</div><div class="sm">'+esc(r.campaign)+'</div><div class="sm">'+esc(r.adset)+'</div>'+
      '<div class="st"><div><span>'+(useL?"Leads":"Messages")+'</span><b>'+int(useL?r.leads:r.msgs)+'</b></div><div><span>Cost each</span><b>'+p2(ratio(r.spend,useL?r.leads:r.msgs))+'</b></div><div><span>Spend</span><b>'+A.pesoK(r.spend)+'</b></div><div><span>'+(useL?"Messages":"Leads")+'</span><b>'+int(useL?r.msgs:r.leads)+'</b></div></div>'+
      (p?'<div class="sm">Post ID: '+esc(p.full)+'</div>':'')+
      '<div class="lk">'+(cr.preview?'<a href="'+esc(cr.preview)+'">View ad ↗</a>':'')+(cr.post?'<a href="'+esc(cr.post)+'">FB post ↗</a>':'')+(cr.ig?'<a href="'+esc(cr.ig)+'">IG ↗</a>':'')+'</div>'+
    '</div></div>'; }).join("");
  return page(d,"Top creatives by messages",'<div class="note">Ranked by messages + leads from Meta, then ad spend. Links open the ad preview or post.</div><div class="rwins">'+cards+'</div>');
}
function metaCampaigns(d, MR){
  var list=(A.metaCamps?A.metaCamps(MR):[]).filter(function(c){ return c.spend>0||c.res>0; });
  if(!list.length) return "";
  var L=list.some(function(c){ return c.leads>0; }), Ms=list.some(function(c){ return c.msgs>0; })||!L;
  var top=list.slice(0,14), rest=list.slice(14), mx=Math.max.apply(null,top.map(function(c){ return c.res; }))||1;
  function add(o,c){ o.spend+=c.spend; o.msgs+=c.msgs; o.leads+=c.leads; o.res+=c.res; o.n+=c.n; return o; }
  if(rest.length) top.push(rest.reduce(add,{name:"Other "+rest.length+" campaigns",spend:0,msgs:0,leads:0,res:0,n:0,other:true}));
  var T=list.reduce(add,{spend:0,msgs:0,leads:0,res:0,n:0});
  function row(c,cls){ return '<tr'+(cls?' class="'+cls+'"':'')+'><td class="l"><span class="ell">'+esc(c.name)+'</span></td><td class="n">'+int(c.n)+'</td><td class="n">'+peso(c.spend)+'</td>'+
    (Ms?'<td class="n">'+(cls||c.other?'':'<span class="sbar" style="width:'+Math.max(2,Math.round(c.res/mx*60))+'px"></span>')+int(c.msgs)+'</td><td class="n">'+p2(ratio(c.spend,c.msgs))+'</td>':'')+
    (L?'<td class="n">'+int(c.leads)+'</td><td class="n">'+p2(ratio(c.spend,c.leads))+'</td>':'')+'</tr>'; }
  return page(d,"Campaign summary",
    '<table><thead><tr><th>Campaign</th><th>Ads</th><th>Ad spend</th>'+(Ms?'<th>Messages</th><th>Cost / message</th>':'')+(L?'<th>Leads</th><th>Cost / lead</th>':'')+'</tr></thead><tbody>'+
    top.map(function(c){ return row(c); }).join("")+row({name:"All campaigns",spend:T.spend,msgs:T.msgs,leads:T.leads,res:T.res,n:T.n},"tot")+'</tbody></table>'+
    '<div class="note">From Meta ads in these dates. Ads = ads with spend or results.</div>');
}
function metaNext(d, C, MR, M, P){
  var out=[], run=MR.filter(function(r){ return r.spend>0; }), useL=M.leads>0&&!M.msgs, unit=useL?"lead":"message";
  var cpr=isFinite(M.cpr)?M.cpr:NaN;
  if(P){
    if(isFinite(M.cpm)&&isFinite(P.cpm)&&P.cpm>0&&(M.cpm-P.cpm)/P.cpm>=0.2) out.push(["watch","Watch","Cost per message is up "+Math.round((M.cpm-P.cpm)/P.cpm*100)+"%",p2(P.cpm)+" → "+p2(M.cpm)+". Usually creative fatigue: test 2–3 new hooks based on the top ad."]);
    else if(isFinite(M.cpm)&&isFinite(P.cpm)&&P.cpm>0&&(P.cpm-M.cpm)/P.cpm>=0.15) out.push(["scale","Keep","Cost per message is down "+Math.round((P.cpm-M.cpm)/P.cpm*100)+"%",p2(P.cpm)+" → "+p2(M.cpm)+". Keep the top ads running and scale slowly (20–30% every 3 days)."]);
    if(isFinite(M.cpl)&&isFinite(P.cpl)&&P.cpl>0&&(M.cpl-P.cpl)/P.cpl>=0.2) out.push(["watch","Watch","Cost per lead is up "+Math.round((M.cpl-P.cpl)/P.cpl*100)+"%",p2(P.cpl)+" → "+p2(M.cpl)+". Check the lead form and refresh the creative."]);
    var cm=P.msgs?(M.msgs-P.msgs)/P.msgs:0;
    if(!useL&&cm<=-0.1&&P.msgs>=10) out.push(["watch","Watch","Messages are down "+Math.round(-cm*100)+"% vs last period","Look at which ads dropped first and check if a top ad was paused or ran out of budget."]);
    else if(!useL&&cm>=0.1&&M.msgs>=10) out.push(["scale","Keep","Messages are up "+Math.round(cm*100)+"% vs last period","Reply fast: answer every new message within 5 minutes so more of them turn into bookings."]);
  }
  run.filter(function(r){ return r.res>=5&&isFinite(cpr)&&r.spend/r.res<=cpr*0.8; }).sort(function(a,b){ return b.res-a.res; }).slice(0,3).forEach(function(r){
    out.push(["scale","Scale","Give more budget to “"+r.name+"”", int(r.res)+" "+(r.leads&&r.msgs?"messages and leads":r.leads?"leads":"messages")+" at "+p2(r.spend/r.res)+" each (average "+p2(cpr)+"). Raise its budget 20–30% and make 2 fresh versions of this creative."]); });
  run.filter(function(r){ return r.spend>=1000&&r.res===0; }).sort(function(a,b){ return b.spend-a.spend; }).slice(0,3).forEach(function(r){
    out.push(["fix","Fix","Check “"+r.name+"”", peso(r.spend)+" spent with 0 messages and 0 leads. Pause it or swap the creative and hook."]); });
  var tot=M.res, w=MR.filter(function(r){ return r.res>0; });
  if(w.length>1&&tot>0&&w[0].res/tot>=0.4) out.push(["watch","Watch","One ad brings "+pctTxt(w[0].res/tot)+" of all "+unit+"s","Make 2–3 variations of “"+w[0].name+"” now, so results don’t drop when it gets tired."]);
  var days=C.days, lk=useL?"leads":"msgs", dow=[0,0,0,0,0,0,0], dn=[0,0,0,0,0,0,0]; days.forEach(function(x){ var k=A.parse(x.d).getUTCDay(); dow[k]+=x[lk]; dn[k]++; });
  var bd=0; for(var i=1;i<7;i++) if(dn[i]&&dow[i]/dn[i]>dow[bd]/(dn[bd]||1)) bd=i;
  if(days.length>=14&&M[lk]>0) out.push(["scale","Plan",DOW[bd]+"s bring the most "+unit+"s","About "+(Math.round(dow[bd]/(dn[bd]||1)*10)/10)+" a day. Keep the page staffed to reply fast on that day."]);
  if(!out.length) out.push(["watch","Note","Not enough data yet","Pick a longer date range (at least 14 days) for clearer next steps."]);
  return page(d,"Next steps",'<div class="note">Made from the Meta numbers in this report. Our team uses these as the plan for the next period.</div><div class="rrec">'+
    out.slice(0,10).map(function(o){ return '<div class="it '+o[0]+'"><em>'+o[1]+'</em><b>'+esc(o[2])+'</b><span>'+esc(o[3])+'</span></div>'; }).join("")+'</div>');
}

// ---------- build + show ----------
function ensureBox(){
  var box=$("rpt"); if(box) return box;
  box=document.createElement("div"); box.id="rpt"; box.setAttribute("role","dialog"); box.setAttribute("aria-label","Report preview");
  box.innerHTML='<div class="rbar"><b>Report preview</b><span class="hint" id="rptHint">In the print window, pick “Save as PDF”.</span><button class="pri" id="rptSave" disabled>⬇ Save as PDF</button><button id="rptClose">Close</button></div><div class="rwait" id="rptWait">Building your report…</div><div class="rpages" id="rptPages"></div>';
  document.body.appendChild(box);
  $("rptClose").onclick=closeReport;
  $("rptSave").onclick=savePdf;
  document.addEventListener("keydown",function(e){ if(e.key==="Escape"&&box.classList.contains("on")) closeReport(); });
  return box;
}
function fit(){ var w=Math.min(1,(window.innerWidth-24)/1123); [].forEach.call(document.querySelectorAll("#rptPages .rpage"),function(p){ p.style.zoom=w; }); }
function closeReport(){ var b=$("rpt"); if(b) b.classList.remove("on"); document.body.style.overflow=""; }
var oldTitle="";
function savePdf(){
  var imgs=[].slice.call(document.querySelectorAll("#rptPages img"));
  Promise.all(imgs.map(function(im){ return im.complete?0:new Promise(function(res){ im.onload=im.onerror=res; setTimeout(res,6000); }); })).then(function(){
    oldTitle=document.title; document.title=fileName; document.body.classList.add("printing");
    setTimeout(function(){ window.print(); },60);
  });
}
window.addEventListener("afterprint",function(){ document.body.classList.remove("printing"); if(oldTitle) document.title=oldTitle; oldTitle=""; });
window.addEventListener("resize",function(){ if($("rpt")&&$("rpt").classList.contains("on")) fit(); });
var fileName="AdGenius report";

function openReport(){
  var d=A.state.data; if(!d||busy) return;
  busy=true;
  var box=ensureBox(); box.classList.add("on"); document.body.style.overflow="hidden";
  $("rptPages").innerHTML=""; $("rptWait").style.display=""; $("rptWait").textContent="Building your report…"; $("rptSave").disabled=true;
  fetchPrev(d).then(function(prev){
    try{
      var s=A.state, B=s.brand, R=s.branch;
      rangeTxt=niceRange(d.range.from,d.range.to);
      scopeTxt=d.client.name+(B>=0&&d.client.brands.length>1?" · "+A.bname(d.client.brands[B]):"")+(R>=0?" · "+d.branches[R]:"");
      var cur=snap(d,R), M=metrics(cur.C), P=null, prevRange="";
      srcTxt=M.meta?"Ad spend, messages and leads from Meta Ads":"Sales from Monday.com · Ad spend from Meta Ads";
      if(prev){ var pr=R>=0?prev.branches.indexOf(d.branches[R]):-1; if(R>=0&&pr<0) pr=prev.branches.length; P=metrics(snap(prev,pr).C); prevRange=niceRange(prev.range.from,prev.range.to); }
      else { var len=Math.round((A.parse(d.range.to)-A.parse(d.range.from))/864e5)+1, pt=A.addDays(d.range.from,-1); prevRange=niceRange(A.addDays(pt,-(len-1)),pt); }
      var roasOk=!d.client.branchLock&&R<0;
      var pages=M.meta
        // Meta-only: no sales, target, funnel, branch or data-health pages
        ? [metaCover(d,M,P), metaCompare(d,M,P,prevRange), metaTrend(d,cur.C,M), metaWinners(d,cur.MR), metaCampaigns(d,cur.MR), metaNext(d,cur.C,cur.MR,M,P)].filter(Boolean)
        : [coverPage(d,M,P), comparePage(d,M,P,prevRange), targetFunnelPage(d,cur.C), trendPage(d,cur.C,M)]
        .concat(branchPages(d,cur.C,cur.BB))
        .concat([winnersPage(d,cur.X,roasOk), campaignPage(d,cur.X,roasOk), healthPage(d,cur.C,cur.X), nextSteps(d,cur.C,cur.X,M,P,roasOk)])
        .filter(Boolean);
      $("rptPages").innerHTML=pages.join("");
      var all=document.querySelectorAll("#rptPages .rpage .pg"); [].forEach.call(all,function(el,i){ el.textContent="Page "+(i+1)+" of "+all.length; });
      fileName=("AdGenius Report - "+scopeTxt.replace(/ · /g," - ")+" - "+d.range.from+" to "+d.range.to).replace(/[\\/:*?"<>|]/g,"");
      $("rptWait").style.display="none"; $("rptSave").disabled=false; fit();
    }catch(e){ $("rptWait").textContent="Sorry, the report could not be built: "+e.message; }
    busy=false;
  });
}
A.openReport=openReport;
var btn=$("reportBtn"); if(btn) btn.onclick=openReport;
})();
