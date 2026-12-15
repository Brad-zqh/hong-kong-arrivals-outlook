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
    const ranks=zh.map((_,i)=>[i,sum([0,1].filter(g=>market<0||market===g).map(g=>sum(f.map((_,j)=>data(i*2+g,j)[1]))))]).sort((a,b)=>b[1]-a[1]);
    $("list").replaceChildren(...ranks.map(([i,n])=>{
      const btn=document.createElement("button");
      btn.type="button";btn.setAttribute("aria-pressed",String(i===port));btn.title=name(i);
      btn.innerHTML="<span>"+name(i)+"</span><b>"+number(n)+"</b><i style='width:"+100*n/ranks[0][1]+"%'></i>";
      btn.onclick=()=>{port=i;$("port").value=i;refresh();$("list").querySelector('[aria-pressed=true]').focus({preventScroll:true})};
      return btn;
    }));
    $("note").textContent=single?t("阴影为该序列的 70% 预测区间。拖动下方滑块可查看每天的上下限。","The shaded band is the 70% prediction interval for this series. Move the slider to read each day’s bounds."):t("点预测按所选序列相加。选择一个口岸和一类客源，即可查看对应的 70% 预测区间。","Totals sum the selected point forecasts. Select one checkpoint and one visitor group to see its 70% prediction interval.");
    $("provenance").textContent=observed?t("当前显示历史回测。打开已发出的 IKUN 首轮原始 Excel 可查看 12 月 14–28 日的 300 个点预测与 300 组区间。","Showing historical data. Open the original IKUN Round 1 workbook for the 300 point forecasts and 300 intervals for 14–28 December."):t("已核对首轮原表 900 个数值。单元格位置依次对应点预测表与区间表，Σ 表示汇总序列数。第 1 天填报，第 2–15 天计分。","All 900 workbook values verified. Cell references list the point sheet followed by the interval sheet. Σ counts summed series. Scoring covers days 2–15.");
    $("table").innerHTML=columns([t("日期","Date"),t("点预测","Point"),...(single?[t("下限","Lower"),t("上限","Upper")]:[]),observed?t("实际入境","Actual"):t("Excel 位置","Excel cells")],rows.map(([l,x,h,y],j)=>[date(current.start,j),number(x),...(single?[number(l),number(h)]:[]),observed?number(y):cell(series[0],j)]));
    plot();
  }
  function plot(){
    const W=Math.floor($("chart").clientWidth),H=W<500?216:240;
    if(W<130)return;
    const pad=48,dx=(W-pad-14)/14,y0=H-29,hi=Math.max(...rows.flat().filter(x=>x!==null)),step=Math.max(1,10**(Math.floor(Math.log10(hi))-1));
    const top=Math.ceil(hi/step/4)*step*4,x=i=>pad+i*dx,y=n=>y0-(y0-9)*n/top;
    const line=k=>rows.map((a,i)=>[x(i),y(a[k])].join(","));
    const sel=+range.value, r=rows[sel], label=date(current.start,sel);
    let svg="";
    for(let i=0;i<5;i++){
      const val=top*i/4,h=y(val);
      svg+='<path d="M'+pad+' '+h+'H'+(W-10)+'" stroke="#dde6ed"/><text x="'+(pad-7)+'" y="'+(h+4)+'" text-anchor="end">'+(val>=1000?+(val/1000).toFixed(2)+'k':number(val))+'</text>';
    }
    if(single)svg+='<polygon points="'+line(0).concat(line(2).reverse()).join(" ")+'" fill="#c6e0fc"/>';
    svg+='<path d="M'+x(sel)+' 8V'+y0+'" stroke="#8095ad" stroke-dasharray="3 4"/>';
    for(const k of (observed?[3,1]:[1])){
      const c=k===3?"#b65322":"#075bb2";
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
    const vals=[label,t("预测 ","Forecast ")+number(r[1])];
    if(observed)vals.push(t("实绩 ","Actual ")+number(r[3]));
    if(single)vals.push("70%  "+number(r[0])+" – "+number(r[2]));
    $("readout").innerHTML=vals.map(v=>"<span>"+v+"</span>").join("");
    range.setAttribute("aria-valuetext",vals.join(" · "));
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
  $("port").onchange=e=>{port=+e.target.value;refresh()};
  $("market").onchange=e=>{market=+e.target.value;refresh()};
  $("reset").onclick=()=>{port=market=-1;$("port").value=$("market").value=-1;refresh()};
  range.oninput=plot;
  setup();
  document.addEventListener("site-language-change",setup);
  new ResizeObserver(plot).observe($("chart"));
})();
