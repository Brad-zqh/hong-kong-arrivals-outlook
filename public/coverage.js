"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const t = siteLanguage.text;
  const archive = window.IKUN_COVERAGE;
  const order = [1,6,2,3,7,4,5,9,10,8];
  const places = [
    ["全港合并","Hong Kong overall"], ["香港国际机场","Hong Kong Airport"],
    ["高铁西九龙","West Kowloon HSR"], ["罗湖","Lo Wu"],
    ["落马洲支线","Lok Ma Chau Spur Line"], ["香园围","Heung Yuen Wai"],
    ["港珠澳大桥香港口岸","HZMB Hong Kong Port"], ["深圳湾","Shenzhen Bay"],
    ["中国客运码头","China Ferry Terminal"], ["港澳客轮码头","Macau Ferry Terminal"], ["文锦渡","Man Kam To"]
  ];
  const pct = (a,n) => !n ? "—" : !a ? "0%" : a === n ? "100%" : (100*a/n).toFixed(2)+"%";
  const fmt = n => n.toLocaleString("en-US");
  const colors = ["#eceff3","#dce9f7","#b3d2ec","#81afda","#487fb7","#24588e","#153354"];
  const labels = ["0%",">0–5%","5–15%","15–30%","30–60%","60–90%","≥90%"];
  const band = q => q === 0 ? 0 : q < .05 ? 1 : q < .15 ? 2 : q < .30 ? 3 : q < .60 ? 4 : q < .90 ? 5 : 6;
  $("scale").innerHTML = labels.map((l,i) => '<span><i style="background:'+colors[i]+'"></i>'+l+'</span>').join("");
  const sum = rows => rows.reduce((acc,r) => acc.map((v,i) => v+r[i]), [0,0,0,0,0]);
  const params = new URLSearchParams(location.search);
  const types = ["text","photo","video","all"];
  const sourceKeys = ["x","xiaohongshu","douyin","weibo","instagram","tiktok","flickr","mastodon","all"];
  const years = [...new Set(archive[1].map(r => r.first.slice(0,4)))];
  let mode = types.indexOf(params.get("type"));
  if (mode < 0) mode = 3;
  let sources, modes, download;
  function options(id, pairs, initial) {
    const select = $(id), val = select.value || initial;
    select.replaceChildren(...pairs.map(([key,label]) => new Option(label,key)));
    if (pairs.some(([k]) => k === val)) select.value = val;
  }
  function init() {
    sources = ["X",t("小红书","Xiaohongshu"),t("抖音","Douyin"),t("微博","Weibo"),"Instagram","TikTok","Flickr","Mastodon",t("跨平台合并","All platforms")];
    modes = t(["文本","照片","真实视频","三类齐备"],["Text","Photos","Video","All three"]);
    options("period",[["all",t("全部年份","All years")],...years.map(y => [y,y]),["latest",t("最近 30 天","Last 30 days")]],params.get("period"));
    options("platform",[["all",t("八个平台合并","All 8 platforms")],...sources.slice(0,8).map((s,i) => [sourceKeys[i],s])],params.get("source"));
    options("wind",[["1",t("单日","1 day")],["7",t("过去 7 天","7 days")],["28",t("过去 28 天","28 days")]],params.get("window"));
    $("modes").replaceChildren(...modes.map((s,i) => {
      const b = document.createElement("button");
      b.textContent = s;
      b.onclick = () => { mode = i; render(); };
      return b;
    }));
    render();
  }
  function syncLink() {
    const link = new URL(location.href);
    for (const [k,v,def] of [["period",$("period").value,"all"],["window",$("wind").value,"1"],
                            ["source",$("platform").value,"all"],["type",types[mode],"all"]]) {
      if (v === def) link.searchParams.delete(k);
      else link.searchParams.set(k,v);
    }
    if (link.href !== location.href) history.replaceState(history.state,"",link);
  }
  function render() {
    const period = $("period").value, w = Number($("wind").value);
    const g = sourceKeys.indexOf($("platform").value), kind = modes[mode], source = sources[g];
    const ports = places.map(pair => t(...pair));
    const day = w === 1;
    const unit = day ? t("天","days") : t("个窗口","windows");
    const unitPort = day ? t("个口岸日","checkpoint-days") : t("个口岸窗口","checkpoint windows");
    [...$("modes").children].forEach((b,i) => b.setAttribute("aria-pressed",String(mode === i)));
    syncLink();
    // Each period holds counts by source and checkpoint. The union is calculated before aggregation.
    const slices = archive[w].filter(r => period === "all" || (period === "latest" ? r.recent : r.first.startsWith(period)));
    const count = rows => rows.reduce((acc,r) => acc+r.n,0);
    const n = count(slices), months = [...new Set(slices.map(r => r.first.slice(0,7)))];
    const groups = months.map(m => slices.filter(r => r.first.startsWith(m)));
    const calc = (s,p,rows) => sum(rows.map(r => r.counts[s][p]));
    const totals = sources.map((_,s) => {
      const byPort = ports.map((_,p) => calc(s,p,slices));
      return { city:byPort[0], byPort, local:sum(byPort.slice(1)) };
    });
    const {city,byPort,local} = totals[g];
    const rank = order.filter(p => byPort[p][mode]).sort((a,b) => byPort[b][mode]-byPort[a][mode]);
    const first = rank[0], high = rank.length ? ports[first]+" · "+fmt(byPort[first][mode])+" "+unit : t("当前条件无覆盖","No matches");
    const full = pct(city[mode],n), point = pct(local[mode],n*10);
    const what = ["Text","Photos","Video","All three media types"][mode];
    $("headline").textContent = t(
      source+" · "+(day?"按日":"按 "+w+" 天窗口")+"统计，"+kind+"的全港覆盖率为 "+full+"，细到单个口岸后为 "+point+"。",
      source+" · "+what+" "+(mode===0||mode===2?"appears":"appear")+(day?" on ":" in ")+full+" of "+(day?"days":"rolling "+w+"-day windows")+" across Hong Kong and "+point+" of "+unitPort+"."
    );
    const cards = [
      [t("全港","Hong Kong")+" · "+kind,full,fmt(city[mode])+" / "+fmt(n)+" "+unit],
      [t("十个口岸","Checkpoints")+" · "+kind,point,fmt(local[mode])+" / "+fmt(n*10)+" "+unitPort],
      [t("记录可归至单一口岸","Posts linked to one checkpoint"),pct(local[4],city[4]),fmt(local[4])+" / "+fmt(city[4])+t(" 条文本记录"," posts")],
      [t("有覆盖的口岸","Checkpoints covered"),rank.length+" / 10",high]
    ];
    $("stats").innerHTML = cards.map(([title,v,help]) => '<div class="total">'+title+'<strong>'+v+'</strong><small>'+help+'</small></div>').join("");
    $("heatTitle").textContent = t(source+" · "+kind+"月度覆盖率","Monthly coverage · "+source+" · "+kind);
    $("periodNote").textContent = slices[0].first+" – "+slices.at(-1).last+"　·　"+fmt(n)+" "+unit;
    $("rule").textContent = t(
      "每格按当月"+(day?"所选天数":"完整窗口的结束日数")+"计算。"+(mode===3?"同一口岸的三类记录须落在同一"+(day?"天":"窗口")+"内。":"")+"最后一行按全港合并，含未明确指向口岸的记录。",
      "Each cell uses the "+(day?"selected days in that month. ":"complete windows ending in that month. ")+(mode===3?"Each checkpoint needs all three media types "+(day?"on the same day. ":"in the same window. "):"")+"The final row includes posts without a unique checkpoint."
    );
    const map = $("map");
    map.replaceChildren();
    map.className = months.length<=2 ? "recent" : months.length<=12 ? "short" : "";
    function row(name,end,style="") {
      const d = document.createElement("div");
      d.className = "track "+style;
      d.innerHTML = "<div>"+name+'</div><div class="values" style="grid-template-columns:repeat('+months.length+',minmax(0,1fr))"></div><div class="end">'+end+"</div>";
      map.append(d);
      return d.children[1];
    }
    const yearRow = row(t("口岸","Checkpoint"),t("合计","Overall"),"head");
    yearRow.classList.add("years");
    for (const y of years) {
      const span = months.filter(m => m.startsWith(y)).length;
      if (!span) continue;
      const cell = document.createElement("span");
      cell.style.gridColumn = "span "+span;
      cell.textContent = y;
      yearRow.append(cell);
    }
    row("","","head").innerHTML = months.map(m => "<span>"+Number(m.slice(5))+"</span>").join("");
    download = [t(["平台","地点","月份","窗口长度（天）","有效结束日数","文本覆盖数","照片覆盖数","视频覆盖数","三类齐备数","有效结束日发布的帖子数","首个结束日","末个结束日"],
      ["Source","Area","Month","Window days","Eligible end dates","Text","Photos","Video","All three","Posts on end dates","First end date","Last end date"])];
    for (const p of [...order,0]) {
      const grid = row(ports[p],pct(byPort[p][mode],n),p?"":"footrow");
      groups.forEach((group,k) => {
        const values = calc(g,p,group), a = values[mode], b = count(group), c = band(a/b);
        const caption = months[k]+"　"+ports[p]+" · "+kind+"　"+a+" / "+b+" "+unit+"　"+pct(a,b);
        const btn = document.createElement("button");
        btn.className = "cell"+(k && months[k].endsWith("-01")?" bound":"");
        btn.style.background = colors[c];
        btn.style.color = c>3?"white":"#173654";
        btn.title = caption;
        if (months.length<=12) btn.textContent = Math.round(a/b*100)+"%";
        btn.setAttribute("aria-label",caption);
        btn.onmouseover = btn.onfocus = btn.onclick = () => {
          $("detail").textContent = caption+"　　"+modes.map((m,i) => m+" "+values[i]).join("　");
        };
        grid.append(btn);
        download.push([source,ports[p],months[k],w,b,...values,group[0].first,group.at(-1).last]);
      });
    }
    $("detail").textContent = t("指向或点击色块查看当月明细。每个口岸的统计分母为 "+fmt(n)+" "+unit+"。",
      "Hover over or select a cell for monthly counts. Each checkpoint has "+fmt(n)+" eligible "+unit+".");
    $("portHead").textContent = t("口岸","Checkpoints")+" · "+kind;
    function line(i) {
      const {city:c,local:l} = totals[i];
      const meter = (a,b) => '<td><span class="meter"><i style="width:'+100*a/b+'%"></i></span><span class="value">'+pct(a,b)+'</span></td>';
      return '<tr class="'+(g===i?"selected":"")+'"><td><button data-id="'+i+'">'+sources[i]+'</button></td><td>'+fmt(c[4])+'</td>'+
        [0,1,2,3].map(j => meter(c[j],n)).join("")+"<td>"+fmt(l[4])+"</td>"+meter(l[mode],n*10)+"</tr>";
    }
    $("pt").innerHTML = sources.slice(0,8).map((_,i) => line(i)).join("");
    $("tf").innerHTML = line(8);
    for (const b of document.querySelectorAll("table button")) b.onclick = () => {
      $("platform").value = sourceKeys[b.dataset.id];
      render();
      $("heatTitle").scrollIntoView({block:"center"});
    };
  }
  for (const id of ["period","platform","wind"]) $(id).onchange = render;
  $("clear").onclick = () => {
    $("period").value = $("platform").value = "all";
    $("wind").value = "1";
    mode = 3;
    render();
  };
  $("export").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff"+download.map(x => x.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
    a.download = "IKUN_coverage_"+$("platform").value+"_"+$("period").value+"_"+$("wind").value+"d.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),1000);
  };
  document.addEventListener("site-language-change",init);
  init();
})();
