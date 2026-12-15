/* Scores on historical observations only. Never inspect a participant's uploaded file. */
(()=>{
 "use strict";
 const host=document.getElementById('track-study'), data=window.IKUN_STUDY, scales=window.IKUN_WEEKLY_SCALE;
 const t=siteLanguage.text, $=id=>host.querySelector('#ts-'+id);
 const pcts=x=>(x*100).toFixed(1)+'%', fmt=x=>x.toFixed(4);
 const settings={port:-1,market:-1,lead:0,window:-1,track:0};
 const zh=['香港国际机场','高铁西九龙','罗湖','落马洲支线','香园围','港珠澳大桥香港口岸','深圳湾','中国客运码头','港澳客轮码头','文锦渡'];
 const dates=data.history.map(x=>x.start.slice(5).replace('-','/'));
 const ranges=[[2,15],[2,4],[5,8],[9,15]];
 function stats(list){
   let n=0,abs=0,width=0,cost=0,below=0,above=0;
   const [a,b]=ranges[settings.lead];
   for(const w of list){
     for(let i=0;i<20;++i){
       if(settings.port>=0 && Math.floor(i/2)!==settings.port)continue;
       if(settings.market>=0 && i%2!==settings.market)continue;
       const scale=scales[w][i];
       for(let day=a;day<=b;day++){
         const [l,p,h,y]=data.history[w].values[i*15+day-1];
         abs+=Math.abs(y-p)/scale;
         width+=h-l;
         cost+=(h-l+2/.30*Math.max(0,l-y,y-h))/scale;
         below+=Number(y<l); above+=Number(y>h); n++;
       }
     }
   }
   return {n,values:[abs/n,cost/n],width:width/n,counts:[below,n-below-above,above]};
 }
 function field(key,label,opts){
   const el=$(key);
   el.parentElement.firstElementChild.textContent=label;
   el.replaceChildren(...opts.map(([i,s])=>new Option(s,i)));
   el.value=String(settings[key]);
   el.onchange=()=>{settings[key]=Number(el.value);render()};
 }
 function build(){
   host.innerHTML='<div class="ts-controls">'+['port','market','lead'].map(id=>'<label><span></span><select id="ts-'+id+'"></select></label>').join('')+
      '<button type="button" id="ts-reset">'+t('重置','Reset')+' ↺</button></div>'+
      '<div class="ts-main"><div class="ts-measures"><button type="button" id="ts-point"></button><button type="button" id="ts-interval"></button></div>'+
      '<div class="ts-plot"><div class="ts-head"><h3 id="ts-chart-title"></h3><button type="button" id="ts-all">'+t('合并 8 个窗口','All 8 windows')+'</button></div>'+
      '<div id="ts-windows"></div></div></div>'+
      '<div id="ts-summary" aria-live="polite"></div>'+
      '<div class="ts-foot">'+t('历史回测，非赛事得分。提交 15 天，第 2–15 天计分。两项分数越低越好。','Historical backtests only. Submit 15 days. Score days 2–15. Lower is better on both tracks.')+
      ' <a href="https://tourismforecasting.net/tfc/rules.html">'+t('赛事规则','Competition rules')+' ↗</a></div>'+
      '<details class="ts-method"><summary>'+t('如何读懂两项分数？','How are the two tracks scored?')+'</summary><p>'+
      t('点预测用平均绝对缩放误差（MASE）。区间用平均缩放 Winkler 分数（MSWS）。每一格的区间得分先算上限减下限，再加上实际值超出区间的距离乘以 2/0.30。区间过宽或漏掉客流都会加分。','For points, MASE averages absolute errors after scaling. For the 70% interval, the Mean Scaled Winkler Score (MSWS) combines interval width with a penalty of 2/0.30 times the distance beyond the nearest bound. Wider intervals and larger misses both increase the score.')+
      '</p><p>'+t('每个口岸、客源组和窗口分别用历史相隔 7 天客流的平均绝对变化作分母，逐格缩放后取平均。7 天为本项目回测设置，最终口径以组委会公布为准。图中日期是窗口首日。筛选时只计算选中的序列和天数。','Within each window we divide each error or interval score by that series’ mean absolute historical change over seven days, then average the selected cells. The seven-day scale is our backtest choice, subject to final competition guidance. Dates mark the start of each forecast.')+'</p></details>';
   field('port',t('口岸','Checkpoint'),[[-1,t('全部口岸','All checkpoints')],...zh.map((s,i)=>[i,t(s,data.ports[i])])]);
   field('market',t('客源','Visitor group'),[[-1,t('全部客源','Both groups')],[0,t('中国内地','Mainland China')],[1,t('其他客源','Other markets')]]);
   field('lead',t('预测提前期','Forecast days'),ranges.map(([a,b],i)=>[i,t('第 '+a+'–'+b+' 天','Days '+a+'–'+b)]));
   $('reset').onclick=()=>{Object.assign(settings,{port:-1,market:-1,lead:0,window:-1,track:0});build();$('reset').focus({preventScroll:true})};
   $('all').onclick=()=>{settings.window=-1;render()};
   for(const [k,id] of ['point','interval'].entries())$(id).onclick=()=>{settings.track=k;render()};
   render();
 }
 function render(){
   const k=settings.track, win=settings.window;
   const single=dates.map((d,i)=>stats([i]));
   const x=win<0?stats(dates.map((_,i)=>i)):single[win];
   const metric=['MASE₇','MSWS₇'];
   const cap=[t('点预测','Point forecast'),t('70% 预测区间','70% interval')];
   host.dataset.track=k;
   const values=single.map(v=>v.values[k]), mx=Math.max(...values,1e-12);
   $('chart-title').textContent=metric[k]+' · '+t('逐窗口得分','Score by window');
   $('all').setAttribute('aria-pressed',win===-1);
   for (const [j,id] of ['point','interval'].entries()){
     const el=$(id);
     el.setAttribute('aria-pressed',k===j);
     el.innerHTML='<span>'+cap[j]+'</span><strong>'+fmt(x.values[j])+'</strong><small>'+metric[j]+' ↓</small>';
   }
   $('windows').replaceChildren(...dates.map((d,i)=>{
     const btn=document.createElement('button');
     btn.type='button';btn.setAttribute('aria-pressed',win===i);
     btn.setAttribute('aria-label',data.history[i].start+' '+metric[k]+' '+fmt(values[i]));
     btn.innerHTML='<span>'+values[i].toFixed(2)+'</span><i style="--size:'+100*values[i]/mx+'%"></i><b>'+d+'</b>';
     btn.onclick=()=>{settings.window=win===i?-1:i;render();$('windows').children[i].focus({preventScroll:true})};
     return btn;
   }));
   const labels=[t('低于下界','Below'),t('区间内','Inside'),t('高于上界','Above')];
   $('summary').innerHTML='<div class="ts-sample"><b>'+(win<0?t('8 个窗口','8 windows'):data.history[win].start)+'</b><span>'+x.n.toLocaleString('en-US')+t(' 个评分值',' values')+'</span></div>'+
     '<div><div class="ts-stack" aria-hidden="true">'+x.counts.map(n=>'<i style="width:'+n/x.n*100+'%"></i>').join('')+'</div><div class="ts-legend">'+x.counts.map((n,i)=>'<span><i></i>'+labels[i]+' <b>'+pcts(n/x.n)+'</b></span>').join('')+'</div></div>'+
     '<div class="ts-width"><b>'+x.width.toLocaleString('en-US',{maximumFractionDigits:1})+'</b><span>'+t('平均区间宽度（人次）','Mean width (arrivals)')+'</span></div>';
 }
 build();
 document.addEventListener('site-language-change',build);
})();
