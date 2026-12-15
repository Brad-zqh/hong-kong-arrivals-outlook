/* Local-only workbook viewer and historical MM-PortFlow explorer. */
(() => {
  "use strict";
  const $ = k => document.getElementById("rf-" + k);
  const t = siteLanguage.text, study = window.IKUN_STUDY;
  const fmt = new Intl.NumberFormat("en-US",{maximumFractionDigits:0});
  const number = x => fmt.format(x);
  const zh = ["香港国际机场","高铁西九龙","罗湖","落马洲支线","香园围","港珠澳大桥香港口岸","深圳湾","中国客运码头","港澳客轮码头","文锦渡"];
  const name = i => t(zh[i],study.ports[i]);
  const day = (s,i) => new Date(Date.parse(s+"T00:00Z")+86400000*i);
  const date = (s,i) => day(s,i).toLocaleDateString(t("zh-Hans","en-GB"),{timeZone:"UTC",month:"short",day:"numeric"});
  const span = s => date(s,0)+" – "+date(s,14)+t(""," 2026");
  const sum = a => a.reduce((x,y)=>x+y,0);
  const columns = (keys,values) => "<thead><tr>"+keys.map(x=>"<th scope='col'>"+x+"</th>").join("")+"</tr></thead><tbody>"+values.map(row=>"<tr>"+row.map((x,i)=>i?"<td>"+x+"</td>":"<th scope='row'>"+x+"</th>").join("")+"</tr>").join("")+"</tbody>";
  const col = n => n>26?"A"+String.fromCharCode(n+38):String.fromCharCode(n+64);
  const range = $("range");
  let book = window.IKUN_LOCAL_BOOK || null;
  let start = book?"book":"7", port=-1, market=-1, current, rows, observed, single, series;
  let byDay=false, mode=0, tiles=[], base=2, metric=0, origin=7, media=1, cue=0, source=0;
  const selectedData=(i,j)=>current.values[i*15+j];
  const shortDate=(s,i)=>{const d=day(s,i);return (d.getUTCMonth()+1)+"/"+d.getUTCDate()};
  const percent=x=>x.toFixed(1)+"%";
  const signed=x=>(x>0?"+":x<0?"−":"")+Math.abs(x).toFixed(1)+"%";
  const digit=(v,k)=>k===0?v.toFixed(5):v.toFixed(1);
  function switcher(id, labels, active, handle){
    const el=$(id);
    el.replaceChildren(...labels.map((label,i)=>{
      const b=document.createElement("button");
      b.type="button";b.textContent=label;
      b.setAttribute("aria-pressed",i===active);
      b.onclick=()=>{
        if(b.getAttribute("aria-pressed")==="true")return;
        handle(i);
        el.children[i]?.focus({preventScroll:true});
      };
      return b;
    }));
  }
  const cell = (i,j) => single ? col(2+i)+(3+j)+" · "+col(2+2*i)+(4+j)+"–"+col(3+2*i)+(4+j) : "Σ "+series.length;
  function options(el,pairs,v) {
    el.replaceChildren(...pairs.map(([val,label])=>new Option(label,val)));
    el.value=String(v);
  }
  function scope(){
    return (port<0?t("全港十口岸","All ten checkpoints"):name(port))+" · "+[t("全部客源","Both markets"),t("中国内地","Mainland China"),t("其他客源","Other markets")][market+1];
  }
  function setup(){
    const opts=study.history.map(({start:s},i)=>[i,t("历史回测 ","Backtest ")+span(s)]).reverse();
    if(book) opts.unshift(["book",t("首轮提交 ","Round 1 ")+span(book.start)]);
    options($("period"),opts,start);
    options($("port"),[[-1,t("全港十口岸","All ten checkpoints")],...zh.map((_,i)=>[i,name(i)])],port);
    options($("market"),[[-1,t("全部客源","Both markets")],[0,t("中国内地","Mainland China")],[1,t("其他客源","Other markets")]],market);
    const names={grounded_graph_025:"MM-PortFlow",Sparse_comparison:t("纯时序修正","Time-series correction"),Chronos2_prior:"Chronos-2", "Seasonal naive (7d)":t("上周同日","Same weekday last week")};
    $("scores").innerHTML=columns([t("模型","Model"),"MASE₇",t("平均绝对误差（人次）","MAE (arrivals)"),t("区间覆盖率","Coverage")],study.score.map(([k,x,y,z])=>[names[k],x.toFixed(5),y.toFixed(1),(100*z).toFixed(1)+"%"]));
    const cues = [
      ["交通接驳","Route connections","换乘、联程或跨境交通","Transfers and onward travel"],
      ["活动参与","Event attendance","提及到场或参加活动","Reports of attending an event"],
      ["排队信息","Queues","提及排队或轮候情况","References to a queue"],
      ["交通中断","Service disruptions","停驶、延误或服务变化","Interruptions or delays"],
      ["未来日期","Future dates","提及具体的未来日期","An explicit date in the future"],
      ["赴港计划","Travel plans","明确表达到访香港的意向","An expressed intention to visit Hong Kong"]
    ];
    $("signals").innerHTML=columns([t("特征","Signal"),t("提取依据","Evidence in the text"),t("匹配记录数","Matching posts")],cues.map(([a,b,c,d],i)=>[t(a,b),t(c,d),study.cues[i]]));
    const labels={xiaohongshu:t("小红书","Xiaohongshu"),weibo:t("微博","Weibo"),douyin:t("抖音","Douyin"),flickr:"Flickr",instagram:"Instagram",mastodon:"Mastodon",tiktok:"TikTok"};
    mediaGraphs(cues,labels);
    options($("competitor"),[[2,"Chronos-2"],[1,names.Sparse_comparison]],base);
    $("competitor").onchange=e=>{base=+e.target.value;compare()};
    compare();
    $("platforms").innerHTML=columns([t("来源","Source"),t("文本","Text"),t("照片","Photos"),t("视频封面","Covers"),t("真实视频","Video")],[...study.platforms.map(([k,...n])=>[labels[k],...n]),[t("合计","Total"),...[1,2,3,4].map(j=>sum(study.platforms.map(p=>p[j])))]]);
    $("methods").innerHTML=columns([t("来源","Source"),t("提取与整理","Extraction"),t("预测中的用途","Use in the forecast")],[
      [t("赛事 Excel · 香港入境事务处","Competition Excel · Immigration Department"),t("按天对齐十口岸两类客源入境量、离境量和居民出入境记录。","Align daily visitor arrivals, departures and resident movements by checkpoint."),t("学习各口岸的客流基线、星期规律与近期变化。","Capture levels, weekly patterns and recent changes.")],
      [t("香港政府 · 国务院","GovHK · State Council"),t("将已公布的假期与调休工作日映射到预测日期。","Align announced holidays and make-up workdays to forecast dates."),t("区分普通周末、长假与调休。","Separate normal weekends from holiday schedules.")],
      [t("七个平台 · 文本","Seven platforms · Text"),t("Qwen3 提取语义，规则标记出行计划、活动、排队和交通接驳等线索。","Qwen3 encodes meaning. Rules flag plans, events, queues and transport connections."),t("在 2、7、28 天窗口中分别汇总全港与明确指向口岸的内容。","Pool city and checkpoint evidence over 2, 7 and 28 days.")],
      [t("照片与视频封面","Photos and covers"),t("用 CLIP 分别编码照片和封面，每条向量 512 维。","CLIP encodes photos and covers separately into 512 features."),t("补充地点和场景信息，封面单独计数。","Add visual context while keeping covers separate from footage.")],
      [t("视频 · 844 帧","Video · 844 frames"),t("逐帧编码后取均值。215 条多帧视频还提取首尾变化。","Average CLIP frame features. For 215 multi-frame clips, also compare the first and last sampled frames."),t("描述场景及其变化，与客流历史一起校正点预测。","Combine scene and change cues with historical flows to refine point forecasts.")]
    ]);
    refresh(false);
  }
  function refresh(selectPeak=true){
    observed=start!=="book"; current=observed?study.history[+start]:book;
    series=Array.from({length:20},(_,i)=>i).filter(i=>(port===-1||Math.floor(i/2)===port)&&(market===-1||i%2===market));
    single=series.length===1;
    const data=(i,j)=>current.values[15*i+j];
    rows=Array.from({length:15},(_,j)=>[0,1,2,3].map(k=>(k===0||k===2)&&!single?null:k===3&&!observed?null:sum(series.map(i=>data(i,j)[k]))));
    const f=rows.map(r=>r[1]),peak=f.indexOf(Math.max(...f)),tot=sum(f);
    if(selectPeak||!range.dataset.ready){range.value=peak;range.dataset.ready=1;}
    $("badge").textContent=observed?t("历史回测 · 2026 年 · ","Historical backtest · ")+span(current.start):t("首轮正式提交表 · 2026 年 · ","Round 1 submission · ")+span(current.start);
    $("title").textContent=scope();
    const stats=[[t("15 天预测总人次","15-day forecast"),number(tot)],[t("日均预测","Daily average"),number(tot/15)],[t("预测峰值","Peak forecast")+" · "+date(current.start,peak),number(f[peak])]];
    if(observed) stats.push([t("15 天实际总人次","15-day actual"),number(sum(rows.map(r=>r[3])))]);
    else stats.push([t("预测峰值日期","Peak date"),date(current.start,peak)]);
    if(!observed) stats[2][0]=t("预测峰值","Peak forecast");
    $("stats").innerHTML=stats.map(([k,v])=>"<div><dt>"+k+"</dt><dd>"+v+"</dd></div>").join("");
    $("key").innerHTML="<span>"+t("点预测","Forecast")+"</span>"+(observed?"<span class='rf-obs'>"+t("实绩","Actual")+"</span>":"")+(single?"<span class='rf-band'>"+t("70% 区间","70% interval")+"</span>":"");
    switcher("rankby",[t("15 天","15 days"),t("单日","Daily")],+byDay,i=>{byDay=!!i;refresh(false)});
    if(!byDay)ranking();
    $("note").textContent=single?t("阴影表示 70% 预测区间。","Shading shows the 70% prediction interval."):t("点选一个口岸和一类客源，查看 70% 预测区间。","Pick one checkpoint and visitor group to see its 70% interval.");
    $("provenance").textContent=observed?t("当前显示历史回测。打开已发出的 IKUN 首轮原始 Excel 可查看 12 月 14–28 日的 300 个点预测与 300 组区间。","Showing historical data. Open the original IKUN Round 1 workbook for the 300 point forecasts and 300 intervals for 14–28 December."):t("已核对首轮原表 900 个数值。单元格位置依次对应点预测表与区间表，Σ 表示汇总序列数。第 1 天填报，第 2–15 天计分。","All 900 workbook values verified. Cell references list the point sheet followed by the interval sheet. Σ counts summed series. Scoring covers days 2–15.");
    $("table").innerHTML=columns([t("日期","Date"),t("点预测","Point"),...(single?[t("下限","Lower"),t("上限","Upper")]:[]),observed?t("实际入境","Actual"):t("Excel 位置","Excel cells")],rows.map(([l,x,h,y],j)=>[date(current.start,j),number(x),...(single?[number(l),number(h)]:[]),observed?number(y):cell(series[0],j)]));
    heatmap();
    plot();
  }
  function plot(){
    const W=Math.floor($("chart").clientWidth),H=W<500?210:254;
    if(W<130)return;
    const pad=48,dx=(W-pad-14)/14,y0=H-29,hi=Math.max(...rows.flat().filter(x=>x!==null)),step=Math.max(1,10**(Math.floor(Math.log10(hi))-1));
    const top=Math.max(4,Math.ceil(hi/step/4)*step*4),x=i=>pad+i*dx,y=n=>y0-(y0-9)*n/top;
    const line=k=>rows.map((a,i)=>[x(i),y(a[k])].join(","));
    const sel=+range.value, r=rows[sel], label=date(current.start,sel);
    let svg='<defs><linearGradient id="ocean" x2="0" y2="1"><stop stop-color="#2892de" stop-opacity=".29"/><stop offset="1" stop-color="#8cd3fb" stop-opacity=".025"/></linearGradient></defs>';
    for(let i=0;i<15;i++)if([0,6].includes(day(current.start,i).getUTCDay())){
      const lo=Math.max(x(0),x(i)-dx/2),hi=Math.min(x(14),x(i)+dx/2);
      svg+='<rect x="'+lo+'" width="'+(hi-lo)+'" y="8" height="'+(y0-8)+'" fill="#f4f7fc"/>';
    }
    for(let i=0;i<5;i++){
      const val=top*i/4,h=y(val);
      svg+='<path d="M'+pad+' '+h+'H'+(W-10)+'" stroke="#dde6ed"/><text x="'+(pad-7)+'" y="'+(h+4)+'" text-anchor="end">'+(val>=1000?+(val/1000).toFixed(2)+'k':number(val))+'</text>';
    }
    if(single)svg+='<polygon points="'+line(0).concat(line(2).reverse()).join(" ")+'" fill="#c6e0fc"/>';
    else svg+='<path d="M'+x(0)+' '+y0+' L'+line(1).join(' L')+' L'+x(14)+' '+y0+'Z" fill="url(#ocean)"/>';
    svg+='<path d="M'+x(sel)+' 8V'+y0+'" stroke="#8095ad" stroke-dasharray="3 4"/>';
    for(const k of (observed?[3,1]:[1])){
      const c=k===3?"#b65322":"#075bb2";
      svg+='<circle cx="'+x(sel)+'" cy="'+y(r[k])+'" r="10" fill="'+c+'" fill-opacity=".15"/>';
      svg+='<polyline points="'+line(k).join(" ")+'" fill="none" stroke="'+c+'" stroke-width="2.5" stroke-linejoin="round" '+(k===3?'stroke-dasharray="6 4"':'')+'/>';
      rows.forEach((u,i)=>{svg+='<circle cx="'+x(i)+'" cy="'+y(u[k])+'" r="'+(i===sel?5:2.8)+'" fill="'+c+'" stroke="white" stroke-width="1.1"/>'});
    }
    (W<500?[0,4,8,12,14]:[0,2,4,6,8,10,12,14]).forEach(i=>{
      const d=day(current.start,i);
      svg+='<text text-anchor="'+(i===14?'end':'middle')+'" x="'+x(i)+'" y="'+(H-7)+'">'+(d.getUTCMonth()+1)+'/'+d.getUTCDate()+'</text>';
    });
    $("chart").innerHTML='<svg viewBox="0 0 '+W+' '+H+'" aria-hidden="true">'+svg+'</svg>';
    $("chart").onpointermove=e=>{
      if(e.pointerType!=="mouse")return;
      setDay(e);
    };
    const setDay=e=>{
      const k=Math.min(14,Math.max(0,Math.round((e.clientX-$("chart").getBoundingClientRect().left-pad)/dx)));
      if(k!==+range.value){range.value=k;plot()}
    };
    $("chart").onclick=setDay;
    const weekday=day(current.start,sel).toLocaleDateString(t("zh-Hans","en-GB"),{timeZone:"UTC",weekday:"short"});
    const vals=[label+" "+weekday,t("预测 ","Forecast ")+number(r[1])];
    if(observed)vals.push(t("实绩 ","Actual ")+number(r[3]));
    if(single)vals.push("70%  "+number(r[0])+" – "+number(r[2]));
    $("readout").innerHTML=vals.map(v=>"<span>"+v+"</span>").join("");
    range.setAttribute("aria-valuetext",vals.join(" · "));
    if(byDay) ranking();
    showSelected();
  }
  function ranking(){
    const totals=zh.map((_,i)=>{
      const parts=[0,1].map(g=>market>=0&&market!==g?0:byDay?selectedData(i*2+g,+range.value)[1]:sum(rows.map((_,j)=>selectedData(i*2+g,j)[1])));
      return {i,n:sum(parts),parts};
    }).sort((a,b)=>b.n-a.n);
    const markets=[t("中国内地","Mainland China"),t("其他客源","Other markets")];
    $("markets").innerHTML=markets.map((s,i)=>market<0||i===market?'<span class="rf-g'+i+'">'+s+'</span>':'').join("")+
      (byDay?'<b>'+date(current.start,+range.value)+'</b>':'');
    $("list").replaceChildren(...totals.map(({i,n,parts})=>{
      const b=document.createElement('button');
      b.type='button'; b.setAttribute("aria-pressed",i===port);
      b.title=[name(i), ...parts.map((v,j)=>markets[j]+" "+number(v)).filter((_,j)=>market<0||market===j)].join(" · ");
      b.setAttribute("aria-label",b.title+" · "+t("合计 ","Total ")+number(n));
      b.innerHTML="<span>"+name(i)+"</span><b>"+number(n)+'</b><span class="rf-stack">'+parts.map((v,j)=>'<i class="rf-g'+j+'" style="width:'+100*v/Math.max(1,totals[0].n)+'%"></i>').join('')+'</span>';
      b.dataset.port=i;
      b.onclick=()=>{
        port=port===i?-1:i;$("port").value=port;refresh(false);
        $("list").querySelector('[data-port="'+i+'"]').focus({preventScroll:true});
      };
      return b;
    }));
  }

  // Colour is global across ports. The relative view compares each port to its own mean.
  const ocean=["#ecf4fc","#d4e9fb","#add6f3","#78b9e5","#418fcc","#1b65ac","#0d3e77"];
  const delta=["#a44819","#d97837","#f7bf89","#f3eee4","#a6d3ed","#438dca","#104c8d"];
  function heatmap(){
    if(!observed&&mode===2)mode=0;
    const s=current.start, months=t("日期","Date");
    const groups=market<0?[0,1]:[market];
    const labels=[t("较日均","vs. average"),t("预测量","Arrivals")];
    if(observed)labels.push(t("预测偏差","Forecast error"));
    switcher("heatmode",labels,mode,k=>{mode=k;heatmap();showSelected()});
    const data=zh.map((_,i)=>{
      const daily=rows.map((_,j)=>{
        const v=groups.map(g=>selectedData(i*2+g,j));
        return {i,j,n:sum(v.map(r=>r[1])),actual:observed?sum(v.map(r=>r[3])):null};
      });
      const total=sum(daily.map(d=>d.n));
      daily.forEach(d=>{d.rel=total?1500*d.n/total-100:null;d.err=observed?d.n-d.actual:null});
      return {i,total,daily};
    }).sort((a,b)=>b.total-a.total);
    const peak=Math.max(1,...data.flatMap(r=>r.daily.map(d=>d.n)));
    const err=Math.max(1,...data.flatMap(r=>r.daily.map(d=>Math.abs(d.err))));
    const bound=mode===0?45:mode===1?peak:err;
    const color=d=>{
      if(mode===1)return ocean[Math.min(6,Math.floor(d.n*7/bound))];
      const val=mode===0?d.rel:d.err;
      return val===null?"#d8dfe9":delta[3+Math.max(-3,Math.min(3,Math.round(val/bound*3)))];
    };
    const extent=mode===0?"45%":number(bound);
    const bounds=[["−"+extent,"+"+extent],["0",extent],[t("低估 ","Under ")+extent,t("高估 ","Over ")+extent]][mode];
    $("heatkey").innerHTML='<span>'+bounds[0]+'</span><div>'+(mode===1?ocean:delta).map(c=>'<i style="background:'+c+'"></i>').join("")+'</div><span>'+bounds[1]+'</span>';
    $("zoom").textContent=$("gridwrap").classList.contains("rf-wide")?t("全览","Fit"):t("放大","Zoom");
    $("heatlabel").textContent=span(s)+" · "+$("market").selectedOptions[0].textContent+" · "+[
      t("各口岸相对自身 15 天日均的变化，超过 ±45% 用最深色","Relative to each checkpoint’s mean, colours capped at ±45%"),
      t("日入境预测人次","Forecast arrivals per day"),
      t("预测减实绩（人次）","Forecast minus actual arrivals")
    ][mode];
    const desc=d=>name(d.i)+" · "+date(s,d.j)+" · "+t("预测 ","Forecast ")+number(d.n)
      +(d.rel===null?"":" · "+t("较日均 ","vs. mean ")+signed(d.rel))+(observed?" · "+t("实绩 ","Actual ")+number(d.actual)+" · "+diffLabel(d.err):"");
    const grid=$("grid");
    const headers=rows.map((_,j)=>{
      const dow=day(s,j).getUTCDay();
      return '<span class="rf-day'+([0,6].includes(dow)?' weekend':'')+'"><span class="rf-month">'+(day(s,j).getUTCMonth()+1)+'/</span>'+day(s,j).getUTCDate()+'</span>';
    });
    const abbr=[t("机场","Airport"),t("西九龙","West Kowloon"),t("罗湖","Lo Wu"),t("落马洲支线","LMC Spur"),t("香园围","Heung Yuen Wai"),t("港珠澳大桥","HZMB"),t("深圳湾","Shenzhen Bay"),t("中国客运码头","China Ferry"),t("港澳码头","Macao Ferry"),t("文锦渡","Man Kam To")];
    grid.innerHTML='<div class="rf-heatrow"><span class="rf-place">'+months+'</span>'+headers.join("")+'</div>'+data.map(({i,daily})=>
      '<div class="rf-heatrow" data-port="'+i+'"><span class="rf-place" data-short="'+abbr[i]+'" title="'+name(i)+'">'+name(i)+'</span>'+
      daily.map(d=>'<button type="button" tabindex="-1" data-j="'+d.j+'" style="background:'+color(d)+'" aria-label="'+desc(d)+'"></button>').join("")+'</div>').join("");
    tiles=data.map(r=>r.daily);
    const el=[...grid.children].slice(1);
    const restore=()=>showSelected();
    el.forEach((row,a)=>[...row.querySelectorAll("button")].forEach((b,j)=>{
      const item=tiles[a][j];
      const peek=()=>showTile(item);
      b.onpointerenter=e=>{if(e.pointerType==="mouse")peek()};
      b.onfocus=peek;
      b.onclick=()=>{
        port=item.i;$("port").value=port;range.value=j;
        const left=$("gridwrap").scrollLeft;refresh(false);
        $("gridwrap").scrollLeft=left;
        $("grid").querySelector('[tabindex="0"]').focus({preventScroll:true});
      };
      b.onkeydown=e=>{
        const shift={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];
        if(!shift)return;
        e.preventDefault();
        el[a+shift[0]]?.querySelector('[data-j="'+(j+shift[1])+'"]')?.focus();
      };
    }));
    grid.onpointerleave=restore;
    grid.onfocusout=e=>{if(!grid.contains(e.relatedTarget))restore()};
  }
  function diffLabel(v){
    return Math.round(Math.abs(v))===0?t("相差不足 1 人","Within 1 arrival"):
      (v<0?t("低估 ","Under by "):t("高估 ","Over by "))+number(Math.abs(v));
  }
  function showTile(d){
    $("peek").innerHTML="<strong>"+name(d.i)+" · "+date(current.start,d.j)+"</strong><span>"+t("预测 ","Forecast ")+number(d.n)+"</span>"+
       (d.rel===null?"":"<span>"+t("较日均 ","vs. mean ")+signed(d.rel)+"</span>")+
       (observed?"<span>"+t("实绩 ","Actual ")+number(d.actual)+"</span><span>"+diffLabel(d.err)+"</span>":"");
  }
  function showSelected(){
    const j=+range.value, grid=$("grid");
    grid.querySelectorAll(".rf-current").forEach(e=>e.classList.remove("rf-current"));
    grid.querySelectorAll('[tabindex="0"]').forEach(e=>e.tabIndex=-1);
    const idx=port===-1?0:tiles.findIndex(row=>row[0].i===port);
    const cell=grid.children[idx+1].children[j+1];
    grid.firstElementChild.children[j+1].classList.add("rf-current");
    cell.classList.add("rf-current");cell.tabIndex=0;
    cell.parentNode.firstElementChild.classList.add("rf-current");
    showTile(tiles[idx][j]);
  }
  function compare(){
    const runs=window.IKUN_RUNS;
    const vs=$("competitor").selectedOptions[0].textContent;
    const scores=runs.map(v=>(1-v[0][metric]/v[base][metric])*100);
    const gain=(1-study.score[0][metric+1]/study.score[base][metric+1])*100;
    const pct=n=>Math.abs(n).toFixed(Math.abs(n)<.001?5:Math.abs(n)<.1?3:2)+"%";
    const improve=n=>n>0?t("降低 ","Lower by "):n<0?t("升高 ","Higher by "):t("持平","Unchanged");
    const key=metric?"MAE":"MASE₇";
    $("wins").textContent=scores.filter(v=>v>0).length+" / 8";
    $("beats").textContent=t("误差更低的窗口","Windows with lower error");
    $("gain").textContent=t("与 "+vs+" 相比，MM-PortFlow 的 "+key+" "+improve(gain)+pct(gain)+"。","MM-PortFlow’s "+key+" was "+pct(gain)+(gain>0?" lower":" higher")+" than "+vs+"’s.");
    switcher("metric",["MASE₇","MAE"],metric,k=>{metric=k;compare()});
    const height=Math.max(.001,...scores.map(Math.abs));
    const maxUp=Math.max(0,...scores), maxDown=-Math.min(0,...scores);
    const factor=116/(maxUp+maxDown||height);
    const level=26+maxUp*factor;
    const bars=$("bars");
    bars.style.setProperty("--baseline",level+"px");
    bars.replaceChildren(...scores.map((v,i)=>{
      const b=document.createElement("button"),h=Math.abs(v)*factor;
      b.type="button"; b.style.setProperty("--size",h+"px");
      b.className=(v>0?"rf-plus":v<0?"rf-minus":"rf-tie")+(h<3?" rf-small":"");
      const s=study.history[i].start;
      b.setAttribute("aria-label",date(s,0)+" · "+key+" "+improve(v)+pct(v));
      b.innerHTML="<i></i><b>"+(v>0?"+":v<0?"−":"")+pct(v)+"</b><span>"+shortDate(s,0)+"</span>";
      b.onclick=()=>detail(i);b.onfocus=()=>detail(i);
      return b;
    }));
    $("scorekey").innerHTML='<span class="rf-plus">'+t("误差降低","Lower error")+'</span><span class="rf-minus">'+t("误差升高","Higher error")+'</span><b>'+t("预测窗口起始日","Window start date")+'</b>';
    function detail(i){
      origin=i;
      [...bars.children].forEach((b,j)=>b.setAttribute("aria-pressed",j===i));
      const stats=runs[i], s=study.history[i].start;
      $("pair").innerHTML='<b>'+date(s,0)+'</b><span>MM-PortFlow <strong>'+digit(stats[0][metric],metric)+'</strong></span><span>'+vs+' '+digit(stats[base][metric],metric)+'</span><span>'+improve(scores[i])+pct(scores[i]).replace("<","&lt;")+'</span><a href="#outlook">'+t("查看这 15 天 ↑","See these 15 days ↑")+'</a>';
      $("pair").lastElementChild.onclick=()=>{
        start=String(i);port=market=-1;$("period").value=start;$("port").value=$("market").value="-1";
        refresh();
      };
    }
    detail(origin);
  }

  function mediaGraphs(cues,labels){
    const types=[t("文本","Text"),t("照片","Photos"),t("封面","Covers"),t("视频","Video")];
    const messages=[
      t("换乘、联程或跨境交通，提示可能的入境路线。","Transfers and onward travel suggest possible entry routes."),
      t("到场或参加活动的记录，反映当地活动热度。","Attendance reports signal interest in local events."),
      t("排队与轮候描述提供拥挤线索，未必包含等候时长。","Queue reports suggest congestion but may omit wait times."),
      t("停驶、延误或改线，可能改变过关路线。","Suspensions and delays may change a visitor’s route."),
      t("明示的出行日期可与预测日期对齐。","An explicit future date links the post to a forecast day."),
      t("明确表达到访香港的意向，实际出行仍有变数。","A stated plan to visit Hong Kong may still change.")
    ];
    function tracks(id,items,active,onPick){
      const root=$(id);
      const max=Math.max(...items.map(v=>v.n),1);
      root.replaceChildren(...items.map(({k,n,label})=>{
        const b=document.createElement("button");b.type="button";
        b.innerHTML="<span>"+label+"</span><i><u style='width:"+100*n/max+"%'></u></i><b>"+number(n)+"</b>";
        b.dataset.k=k;
        b.setAttribute("aria-pressed",active===k);
        const pick=()=>{
          [...root.children].forEach(child=>child.setAttribute("aria-pressed",b===child));
          onPick(k,n,label);
        };
        b.onclick=pick;b.onfocus=pick;
        b.onpointerenter=e=>{if(e.pointerType==="mouse")pick()};
        if(active===k)onPick(k,n,label);
        return b;
      }));
    }
    function platforms(first){
      switcher("type",types,media-1,k=>{media=k+1;platforms(true)});
      const items=study.platforms.map((v,k)=>({k,n:v[media],label:labels[v[0]]})).sort((a,b)=>b.n-a.n);
      const total=sum(items.map(x=>x.n));
      tracks("sources",items,first?items[0].k:source,(k,n,label)=>{
        source=k;
        $("share").textContent=label+" · "+types[media-1]+" "+number(n)+" / "+number(total)+" · "+percent(100*n/total);
      });
    }
    platforms(false);
    tracks("mentions",cues.map(([a,b],k)=>({k,n:study.cues[k],label:t(a,b)})),cue,(k,n,label)=>{
      cue=k;
      $("excerpt").textContent=label+" · "+messages[k];
    });
  }
  // Only the exact sent file can be opened. No macros, external links or formulas are executed.
  async function openSheet(file) {
    if(file.size>1000000)throw Error();
    const buf=await file.arrayBuffer(), hash=await crypto.subtle.digest("SHA-256",buf);
    if([...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,"0")).join("")!==study.digest)throw Error();
    const v=new DataView(buf),u=i=>v.getUint16(i,true),long=i=>v.getUint32(i,true),dec=new TextDecoder();
    let end=v.byteLength-22;
    while(end>0&&long(end)!==0x06054b50)end--;
    let pos=long(end+16);const xml=[];
    while(long(pos)===0x02014b50){
      const n=u(pos+28),label=dec.decode(buf.slice(pos+46,pos+46+n)),found=label.match(/^xl\/worksheets\/sheet([12])\.xml$/);
      if(found){
        const offset=long(pos+42),a=offset+30+u(offset+26)+u(offset+28);
        const blob=new Blob([buf.slice(a,a+long(pos+20))]);
        const s=u(pos+10)===8?await new Response(blob.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text():await blob.text();
        const doc=new DOMParser().parseFromString(s,"application/xml");
        xml[+found[1]]=new Map([...doc.getElementsByTagNameNS("*","c")].map(k=>[k.getAttribute("r"),Number(k.getElementsByTagNameNS("*","v")[0]?.textContent)]));
      }
      pos+=46+n+u(pos+30)+u(pos+32);
    }
    const values=Array.from({length:300},(_,k)=>{
      const i=Math.floor(k/15),j=k%15;
      const row=[xml[2].get(col(2+2*i)+(j+4)),xml[1].get(col(2+i)+(j+3)),xml[2].get(col(3+2*i)+(j+4))];
      if(!row.every(Number.isFinite)||row[0]<0||row[0]>row[1]||row[1]>row[2])throw Error();
      return row;
    });
    return {start:"2026-12-14",values};
  }
  $("open").onclick=()=>$("file").click();
  $("file").onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    $("alert").hidden=true;
    try{book=await openSheet(file);start="book";port=market=-1;range.dataset.ready="";setup()}
    catch{$("alert").textContent=t("请使用 IKUN 发出的首轮原始 Excel 和新版浏览器。当前视图未变。","Use the original IKUN Round 1 Excel attachment in a current browser. The current view is unchanged.");$("alert").hidden=false}
    e.target.value="";
  };
  $("period").onchange=e=>{start=e.target.value;refresh()};
  $("zoom").onclick=()=>{
    const wrap=$("gridwrap"),wide=wrap.classList.toggle("rf-wide");
    $("zoom").setAttribute("aria-pressed",wide);
    $("zoom").textContent=wide?t("全览","Fit"):t("放大","Zoom");
    if(wide){
      const target=$("grid").querySelector(".rf-day.rf-current");
      wrap.scrollLeft+=target.getBoundingClientRect().left-wrap.getBoundingClientRect().left-wrap.clientWidth*.6;
    }
  };
  $("port").onchange=e=>{port=+e.target.value;refresh()};
  $("market").onchange=e=>{market=+e.target.value;refresh()};
  $("reset").onclick=()=>{port=market=-1;$("port").value=$("market").value=-1;refresh()};
  range.oninput=plot;
  setup();
  const sections=[...document.querySelectorAll('.masthead nav a[href^="#"]')].map(a=>[a,document.querySelector(a.hash)]);
  const markSection=()=>{
    const y=document.querySelector(".masthead").offsetHeight+80;
    const active=sections.filter(([,el])=>el&&el.getBoundingClientRect().top<=y).pop()||sections[0];
    for(const row of sections){
      if(row===active)row[0].setAttribute("aria-current","location");
      else row[0].removeAttribute("aria-current");
    }
  };
  markSection();
  addEventListener('scroll',markSection,{passive:true});
  document.addEventListener("site-language-change",setup);
  new ResizeObserver(plot).observe($("chart"));
})();
