/* مجتمع نافس — عرض حيّ بهوية «يحدث في لبيد». يقرأ سجلات الخطط الذكية العامة ويتحدّث تلقائيًا. */
(function(){
'use strict';
var CFG=window.SMART_PLANS_CONFIG,$=function(s){return document.querySelector(s)};
var REFRESH=120000,SECONDS=14;
/* مؤشرات الانطلاق كما وردت في وصف احتياج برامج نافس (1448هـ) */
var NEED=[['القراءة',38.71],['الرياضيات',53.3],['العلوم',65.06]];
var GOALS=['رفع التحصيل ونتائج المدرسة في اختبارات نافس','تحليل النتائج وتشخيص الفجوات وتحديد الأولويات','تبادل الخبرات وتطوير استراتيجيات التعليم','تصميم التدخلات وتنفيذها ومتابعة أثرها'];
var TEAM=[['خالد بن عبدالرحمن الباش','قائد المدرسة',/الباش/],['عبدالعزيز بن يوسف المديني','قائد المجتمع',/المديني/],['منير بن محمد العمير','وكيل المدرسة',/العمير/],['عبدالله فهد الهقيش','الرياضيات',/الهقيش/],['عبدالعزيز محمد الحمدان','العلوم',/الحمدان/],['نايف بن عبدالرحمن العرفج','اللغة العربية',/العرفج/],['فهد بن صالح الصرعاوي','اللغة العربية',/الصرعاوي/]];
/* الدعم التعليمي المكثف — الصف الثالث المتوسط. عدّل الأرقام أو المهارات هنا، والنسب والإجمالي تُحسب تلقائيًا.
   مهارات الرياضيات: أضفها داخل skills:[] كنصوص، وتظهر مكان العبارة المؤقتة. */
var ARABIC_SKILLS=['الفهم القرائي','تحليل النصوص','تحديد الفكرة الرئيسية والأفكار الفرعية','التضاد والترادف'];
var SUPPORT=[
  {subject:'اللغة العربية',name:'نايف العرفج',done:12,target:14,color:'#5fd0d4',skills:ARABIC_SKILLS},
  {subject:'اللغة العربية',name:'فهد الصرعاوي',done:12,target:14,color:'#8fb1ee',skills:ARABIC_SKILLS},
  {subject:'الرياضيات',name:'عبدالله الهقيش',done:24,target:40,note:'10 حصص لكل فصل من الفصول الأربعة',color:'#f0b34a',skills:[]},
  {subject:'العلوم',name:'عبدالعزيز الحمدان',done:8,target:14,note:'7 حصص لكل فصل',color:'#c3a2ec',skills:['تنظيم المخلوقات الحية وتصنيفها','تركيب الخلية ووظائفها','الوراثة','DNA وRNA','الزلازل: أسبابها وأنواعها','البراكين: أسبابها وأنواعها','الصفائح الأرضية: تركيبها وعددها']}
];
function pc1(d,t){return t?Math.round(1000*d/t)/10:0}
function ltr(x){return '<bdi dir="ltr">'+x+'</bdi>'}
function supportSlide(team){
  var D=SUPPORT.reduce(function(a,x){return a+x.done},0),T=SUPPORT.reduce(function(a,x){return a+x.target},0),all=pc1(D,T),subs=[];
  SUPPORT.forEach(function(x){var g=subs.filter(function(y){return y.n===x.subject})[0];if(!g)subs.push(g={n:x.subject,d:0,t:0,c:x.color});g.d+=x.done;g.t+=x.target});
  return '<header class="sp-top"><div class="sp-title"><div class="sec r">مدرسة البيانات الذكية • لوحة المنجزات</div><h2 class="r" style="--d:.1">منجزات برنامج الدعم التعليمي المكثف<span>الصف الثالث المتوسط</span></h2>'+
    '<div class="sp-subs r" style="--d:.25">'+subs.map(function(g){return '<div><span>'+g.n+'</span><b>'+ltr(pc1(g.d,g.t)+'%')+'</b><i><u style="--w:'+pc1(g.d,g.t)+'%;background:'+g.c+'"></u></i></div>'}).join('')+'</div></div>'+
    '<div class="sp-total r" style="--d:.2">'+ring(all,ltr(all+'%'),'tot')+'<div><h3>نسبة التنفيذ الإجمالية</h3><p><b data-n="'+D+'">0</b> حصة منفذة</p><p><b data-n="'+T+'">0</b> حصة مستهدفة</p><p class="rest"><b data-n="'+Math.max(0,T-D)+'">0</b> حصة متبقية</p></div></div></header>'+
    '<div class="sp-grid">'+SUPPORT.map(function(x,i){
      var p=pc1(x.done,x.target),m=team.filter(function(t){return t[0].indexOf(x.name.split(' ').pop())>=0})[0],cells='';
      for(var k=0;k<x.target;k++)cells+='<i class="'+(k<x.done?'on':'')+'" style="--k:'+k+'"></i>';
      return '<article class="sp-card r" style="--c:'+x.color+';--d:'+(.4+i*.15)+'"><div class="sp-who">'+av(x.name,m&&m[2])+'<div><small>'+x.subject+'</small><b>'+x.name+'</b></div></div>'+
        '<div class="sp-kpi">'+ring(p,ltr(p+'%'),'sm')+'<div><p><b>'+x.done+'</b> منفذة</p><p><b>'+x.target+'</b> مستهدفة</p></div></div>'+
        '<div class="sp-cells'+(x.target>20?' many':'')+'">'+cells+'</div><div class="sp-note">'+(x.note||'كل مربع يمثل حصة')+'</div>'+
        '<h4>المهارات</h4>'+(x.skills.length?'<ul class="'+(x.skills.length>7?'two':'')+'">'+x.skills.map(function(k){return '<li>'+esc(k)+'</li>'}).join('')+'</ul>':'<div class="sp-empty">تُضاف المهارات لاحقًا</div>')+'</article>'}).join('')+'</div>';
}
var NAFS=/(^|[^\u0621-\u064A])[وبل]?نافس($|[^\u0621-\u064A])/;
var STL={done:'منفّذ',soon:'مجدول',wt:'قيد الاستكمال'};

function esc(t){return String(t==null?'':t).replace(/[&<>"'`]/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
function okImg(u){return typeof u==='string'&&u.indexOf(CFG.supabaseUrl+'/storage/v1/object/public/')===0&&!/["'()\\\s<>]/.test(u)}
function date(s){var d=new Date(String(s).slice(0,10)+'T12:00:00');return isNaN(d)?'':d.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'long'})}
function api(path,from){
  var h={apikey:CFG.supabaseAnonKey};if(from!=null)h.Range=from+'-'+(from+999);
  return fetch(CFG.supabaseUrl+'/rest/v1/'+path,{headers:h,cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()});
}
function allRecords(from,acc){return api('sp_records?select=id,data&col=eq.executions&order=created_at.asc,id.asc',from).then(function(x){acc=acc.concat(x);return x.length===1000?allRecords(from+1000,acc):acc})}
var BASE=null;
function baseData(){
  if(BASE)return Promise.resolve(BASE);
  return fetch('index.html',{cache:'no-cache'}).then(function(r){return r.text()}).then(function(t){
    var i=t.indexOf('const DATA = ');var line=t.slice(i+13,t.indexOf('\n',i)).trim().replace(/;$/,'');BASE=JSON.parse(line);return BASE});
}

/* نفس منطق دمج الخطط الذكية: الأصل ثم الإضافة والتعديل والحذف */
function merge(base,rows,people){
  var docs=rows.map(function(r){var d=Object.assign({},r.data);d._id=r.id;return d}).sort(function(a,b){return String(a.at||'').localeCompare(String(b.at||''))});
  var P=base.progs.map(function(p){return Object.assign({},p)}),PL=base.plans.map(function(p){return Object.assign({},p)}),gone={},n=0;
  docs.forEach(function(d){
    if(d.type==='plan-add'&&d.plan)PL.push(Object.assign({},d.plan));
    else if(d.type==='plan-edit')PL.forEach(function(x){if(String(x.id)===String(d.planId))Object.assign(x,d.fields||{})});
    else if(d.type==='plan-remove')PL=PL.filter(function(x){return String(x.id)!==String(d.planId)});
    else if(d.type==='remove')gone[d.progId]=1;else if(d.type==='restore')delete gone[d.progId];
  });
  docs.forEach(function(d){if(d.type==='add'&&d.data){n++;P.push(Object.assign({id:'c-'+d._id},d.data))}});
  docs.forEach(function(d){if(d.type==='edit'&&d.fields)P.forEach(function(p){if(String(p.id)===String(d.progId))Object.assign(p,d.fields)})});
  var comm=PL.filter(function(x){return /نافس/.test(x.name||'')}).map(function(x){return String(x.id)});
  var today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
  var list=P.filter(function(p){return !gone[p.id]&&(comm.indexOf(String(p.plan_id))>=0||NAFS.test([p.name,p.goal,p.indicator].join(' ')))}).map(function(p){
    var ex=docs.filter(function(d){return d.date&&d.approved_at&&String(d.programId)===String(p.id)}).sort(function(a,b){return a.date.localeCompare(b.date)});
    var last=ex[ex.length-1],plan=PL.filter(function(x){return String(x.id)===String(p.plan_id)})[0];
    var st=last?'done':(p.planned_date&&p.planned_date>=today?'soon':'wt');
    var who=(last&&last.executor)||p.owner_name||'';
    var person=people.filter(function(m){return m.full_name===who})[0];
    var imgs=[];ex.slice().reverse().forEach(function(e){(e.images||[]).forEach(function(i){if(okImg(i.url))imgs.push(i.url)})});
    return {name:p.name||'',goal:p.goal||'',ind:p.indicator||'',st:st,date:last?last.date:(p.planned_date||''),ex:last,who:who,photo:person&&person.photo_path,imgs:imgs,plan:plan?plan.name:'',pid:String(p.plan_id)};
  }).sort(function(a,b){return String(a.date||'9').localeCompare(String(b.date||'9'))});
  return list;
}

/* ---------- أدوات العرض ---------- */
function pub(path){return path?CFG.supabaseUrl+'/storage/v1/object/public/public-photos/'+String(path).split('/').map(encodeURIComponent).join('/'):''}
function av(name,path){var u=pub(path);return '<span class="av"'+(okImg(u)?' style="background-image:url('+u+')">':'>'+esc(String(name).trim().charAt(0)))+'</span>'}
function ring(p,label,cls){return '<div class="ring '+(cls||'')+'"><svg viewBox="0 0 120 120"><circle class="rb" cx="60" cy="60" r="52"/><circle class="rf" cx="60" cy="60" r="52" pathLength="100" data-p="'+p+'"/></svg><b>'+label+'</b></div>'}
function head(sec,title){return '<div class="sec r">'+sec+'</div><h2 class="r" style="--d:.1">'+title+'</h2>'}
function lines(t){return String(t||'').split('\n').map(function(x){return x.replace(/^[\s•\-\d.]+/,'').trim()}).filter(Boolean)}

function build(list,team){
  var S=[],done=list.filter(function(p){return p.st==='done'}),open=list.filter(function(p){return p.st!=='done'});
  var pct=list.length?Math.round(100*done.length/list.length):0,photos=list.reduce(function(a,p){return a+p.imgs.length},0);
  var plans=[];list.forEach(function(p){var g=plans.filter(function(x){return x.id===p.pid})[0];if(!g)plans.push(g={id:p.pid,name:p.plan,items:[]});g.items.push(p)});
  function add(bg,html,cls,sec){S.push({bg:bg,cls:cls||'',html:html,sec:sec||SECONDS})}

  add('a','<div class="cv"><div><span class="chip r">عرض حيّ لفريق الإشراف على المدرسة — مشروع نافس</span><h1 class="r" style="--d:.2">مجتمع <em>نافس</em></h1><p class="lead r" style="--d:.4">حكاية عمل جماعي: من قراءة النتائج، إلى دعم المهارات، إلى محاكاة الاختبار… وكل خطوة موثّقة بشواهدها.</p></div><div class="art r" style="--d:.3"><div class="halo"></div><div class="orbit">'+
    ['القراءة','الرياضيات','العلوم','المحاكاة'].map(function(t,i){var a=i*Math.PI/2;return '<span style="left:'+(50+50*Math.cos(a))+'%;top:'+(50+50*Math.sin(a))+'%">'+t+'</span>'}).join('')+
    '</div><div class="emblem"><b>نافس</b><small>لبيد 1448هـ</small></div></div></div>');

  add('b',head('الحصاد حتى اليوم','أرقام تتحدّث مع كل توثيق جديد')+'<div class="hv"><div class="r" style="--d:.2">'+ring(pct,'<span><span data-n="'+pct+'">0</span>٪<small>من البرامج منفّذة</small></span>','xl')+'</div><div class="k4">'+
    [[list.length,'برنامجًا لنافس'],[done.length,'منفّذة وموثّقة'],[plans.length,'خطط تعمل معًا'],[photos,'صورة توثيق']].map(function(k,i){return '<div class="card r" style="--d:'+(.4+i*.15)+'"><b class="num" data-n="'+k[0]+'">0</b><span>'+k[1]+'</span></div>'}).join('')+'</div></div>');

  add('c',head('نقطة الانطلاق','من أين بدأنا؟ نتائج الاختبارات الوطنية')+'<div class="g3" style="margin:auto 0">'+NEED.map(function(x,i){return '<div class="gauge r" style="--d:'+(.2+i*.2)+'">'+ring(x[1],x[1]+'٪')+'<h3>'+x[0]+'</h3></div>'}).join('')+'</div><p class="note r" style="--d:.9">مجال نواتج التعلم <b>61٪</b> • معيار التحصيل التعليمي <b>52.25٪</b> وهو الأولوية التطويرية للمدرسة</p>');

  add('a',head('لماذا يجتمعون؟','أربعة أهداف يعمل عليها المجتمع')+'<div class="goals">'+GOALS.map(function(g,i){return '<div class="card r" style="--d:'+(.2+i*.2)+'"><b>'+(i+1)+'</b><span>'+g+'</span></div>'}).join('')+'</div>');

  var pos=[[860,380],[1540,120],[1540,400],[1540,660],[180,120],[180,400],[180,660]];
  add('d',head('فريق المجتمع','قيادة ومعلمون حول هدف واحد')+'<div class="web"><svg viewBox="0 0 1720 760" preserveAspectRatio="none">'+pos.slice(1).map(function(p){return '<line x1="860" y1="380" x2="'+p[0]+'" y2="'+p[1]+'"/>'}).join('')+'</svg>'+team.map(function(m,i){return '<div class="node '+(i?'':'core')+'" style="left:'+pos[i][0]+'px;top:'+pos[i][1]+'px"><div class="r" style="--d:'+(.2+i*.12)+';display:contents"></div>'+av(m[0],m[2])+'<b>'+m[0]+'</b><small>'+m[1]+'</small></div>'}).join('')+'</div>');

  add('e',supportSlide(team),'support',30);

  var per=12;
  for(var k=0;k<list.length;k+=per){
    var part=list.slice(k,k+per),cols=4,pts=part.map(function(p,i){var row=Math.floor(i/cols),c=i%cols;if(row%2)c=cols-1-c;return [1500-c*426,70+row*240]});
    var path=pts.map(function(q,i){if(!i)return 'M'+q;var a=pts[i-1];if(a[1]===q[1])return 'L'+q;var bend=a[0]<860?-190:190;return 'C'+(a[0]+bend)+','+a[1]+' '+(q[0]+bend)+','+q[1]+' '+q}).join(' ');
    add('d',head('المسار','رحلة نافس… محطة بعد محطة')+'<div class="road"><svg viewBox="0 0 1720 760"><path class="trk" d="'+path+'"/><path class="trk2" d="'+path+'" pathLength="1"/></svg>'+part.map(function(p,i){return '<div class="stn '+p.st+'" style="left:'+pts[i][0]+'px;top:'+pts[i][1]+'px"><div class="r" style="--d:'+(.3+i*.42)+'"><i>'+(p.st==='done'?'✓':(k+i+1))+'</i><b>'+esc(p.name)+'</b><small>'+(p.st==='done'?date(p.date):STL[p.st]+(p.date?' • '+date(p.date):''))+'</small></div></div>'}).join('')+'</div>','',20);
  }

  add('b',head('الخطط','ثلاث مسارات عمل ودرجة تنفيذ كل منها').replace('ثلاث مسارات',plans.length===3?'ثلاثة مسارات':'مسارات')+'<div class="plans">'+plans.map(function(g,i){var d=g.items.filter(function(p){return p.st==='done'}).length,pc=Math.round(100*d/g.items.length);return '<div class="card plc r" style="--d:'+(.2+i*.2)+'">'+ring(pc,pc+'٪')+'<h3>'+esc(g.name)+'</h3><div class="seg">'+g.items.map(function(p){return '<i class="'+p.st+'"></i>'}).join('')+'</div><p>'+d+' منفّذة من '+g.items.length+'</p></div>'}).join('')+'</div>');

  plans.forEach(function(g){for(var k=0;k<g.items.length;k+=5){
    add('a',head('تفاصيل الخطة',esc(g.name))+'<div class="pg">'+g.items.slice(k,k+5).map(function(p,i){return '<div class="row r '+p.st+'" style="--d:'+(.2+i*.14)+'">'+av(p.who,p.photo)+'<div><b>'+esc(p.name)+'</b><small>'+esc(p.goal)+'</small><small>'+esc(p.who)+'</small></div><div class="kpi"><small>مؤشر النجاح</small>'+esc(p.ind||'—')+'</div><div class="end"><span class="pill '+p.st+'">'+STL[p.st]+'</span><small>'+date(p.date)+'</small></div></div>'}).join('')+'</div>')}});

  done.forEach(function(p){
    var e=p.ex,ben=parseInt(e.beneficiaries,10),outs=lines(e.outputs).slice(0,3);
    add('d','<div class="pbg"'+(p.imgs[0]?' style="background-image:url('+p.imgs[0]+')"':'')+'></div><div class="veil"></div><div class="sg"><div class="tx"><div class="sec r">من الميدان • '+esc(p.plan)+'</div><h2 class="r" style="--d:.15">'+esc(p.name)+'</h2><div class="stats r" style="--d:.25"><span class="chip">'+date(p.date)+'</span>'+(e.location?'<span class="chip">'+esc(e.location)+'</span>':'')+(ben>0?'<span class="chip">'+ben+' مستفيدًا</span>':'')+'</div><p class="lead r" style="--d:.4">'+esc(e.description)+'</p>'+(outs.length?'<ul class="outs r" style="--d:.6">'+outs.map(function(o){return '<li>'+esc(o)+'</li>'}).join('')+'</ul>':'')+'<div class="who r" style="--d:.75">'+av(p.who,p.photo)+'<div><small>المنفّذ</small><b>'+esc(p.who)+'</b></div></div></div><div class="pols">'+p.imgs.slice(0,3).map(function(u,i){return '<div class="pol" style="--k:'+i+'"><i style="background-image:url('+u+')"></i></div>'}).join('')+'</div></div>','scene',13);
  });

  var seen={},ch=[];done.forEach(function(p){var a=String(p.ex.challenges||'').trim(),b=String(p.ex.corrective||'').trim();if(a&&b&&!/^لا ?يوجد/.test(a)&&!seen[a]){seen[a]=1;ch.push([a,b])}});
  for(var c=0;c<Math.min(ch.length,8);c+=4)add('c',head('التحسين المستمر','تحدٍّ واجهنا… وإجراء عالجه')+'<div class="ch">'+ch.slice(c,c+4).map(function(x,i){return '<div class="r" style="--d:'+(.2+i*.25)+'"><p>'+esc(x[0])+'</p><span>←</span><p>'+esc(x[1])+'</p></div>'}).join('')+'</div>');

  if(open.length)add('a',head('المحطات القادمة','ما بقي لاستكمال الرحلة')+'<div class="pg">'+open.slice(0,5).map(function(p,i){return '<div class="row r '+p.st+'" style="--d:'+(.2+i*.15)+'">'+av(p.who,p.photo)+'<div><b>'+esc(p.name)+'</b><small>'+esc(p.who)+'</small></div><div class="kpi"><small>المستهدف</small>'+esc(p.ind||'—')+'</div><div class="end"><span class="pill '+p.st+'">'+STL[p.st]+'</span><small>'+date(p.date)+'</small></div></div>'}).join('')+'</div>');

  add('a','<div class="msg"><div class="sec r">فريق نافس</div><h2 class="r" style="--d:.1">ماذا <em>نريد؟</em></h2><div class="faces">'+team.map(function(m,i){return '<figure class="r" style="--d:'+(.3+i*.18)+'">'+av(m[0],m[2])+'<figcaption><b>'+m[0]+'</b><small>'+m[1]+'</small></figcaption></figure>'}).join('')+'</div>'+
    '<p class="pledge r" style="--d:1.6">نعمل جاهدين للرقيّ بمستوى مدرستنا في <em>تحصيل طلابنا</em></p><div class="wants r" style="--d:1.9"><span>تحصيلٌ أعلى لكل طالب</span><span>مهاراتٌ متقنة بلا فجوات</span><span>تقدّمٌ مستمر في نتائج نافس</span></div><p class="lead r" style="--d:2.2">كل حصة دعم خطوة، وكل طالب يتقدّم إنجازٌ لنا جميعًا… ومعًا نصل.</p></div>','end',20);

  add('b','<div class="thanks"><h1 class="r">شكرًا <em>لكم</em></h1><p class="lead r" style="--d:.3">المرحلة التالية: قياس الأثر — تحليل المحاكي مهارةً مهارة، ومقارنة القياس القبلي بالبعدي.<br>نرحّب بملاحظات فريق الإشراف وتوصياته.</p><div class="duo">'+
    [[team[0],'مدير المدرسة'],[team[1],'قائد المجتمع']].map(function(x,i){return '<figure class="r" style="--d:'+(.6+i*.25)+'">'+av(x[0][0],x[0][2])+'<figcaption><small>'+x[1]+'</small><b>أ. '+x[0][0]+'</b></figcaption></figure>'}).join('')+'</div></div>','end',30);
  return S;
}

/* ---------- المحرك ---------- */
var S=[],els=[],cur=0,playing=true,T=null,sig='';
function paint(){
  els.forEach(function(e,i){e.classList.toggle('on',i===cur)});
  var bg=S[cur].bg;document.querySelectorAll('.bg').forEach(function(b){b.classList.toggle('on',b.classList.contains(bg))});
  $('#cnt').textContent=(cur+1)+' / '+S.length;
  [].forEach.call($('#dots').children,function(d,i){d.className=i===cur?'cur':''});
  var e=els[cur];
  e.querySelectorAll('.rf').forEach(function(c){c.style.transition='none';c.style.strokeDashoffset=100;void c.getBoundingClientRect();c.style.transition='';c.style.strokeDashoffset=100-c.dataset.p});
  e.querySelectorAll('[data-n]').forEach(function(x){var to=+x.dataset.n,t0=performance.now();(function f(t){var p=Math.min(1,Math.max(0,(t-t0)/2200));x.textContent=Math.round(to*(1-Math.pow(1-p,3)));if(p<1)requestAnimationFrame(f)})(t0)});
  var bar=$('#prog'),ms=S[cur].sec*1000;bar.style.transition='none';bar.style.width='0';void bar.offsetWidth;
  clearTimeout(T);if(playing){bar.style.transition='width '+ms+'ms linear';bar.style.width='100%';T=setTimeout(function(){go(cur+1)},ms)}
}
function go(i){if(!S.length)return;cur=(i+S.length)%S.length;try{history.replaceState(null,'','#s'+(cur+1))}catch(_){}paint()}
function mount(slides){
  S=slides;$('#slides').innerHTML=S.map(function(s){return '<section class="slide '+s.cls+'">'+s.html+'</section>'}).join('');
  els=[].slice.call($('#slides').children);
  $('#dots').innerHTML=S.map(function(){return '<i></i>'}).join('');
  go(Math.min(cur,S.length-1));
}
function load(){
  return Promise.all([baseData(),allRecords(0,[]),api('sp_executors_public?select=full_name,photo_path').catch(function(){return []})]).then(function(r){
    var list=merge(r[0],r[1],r[2]),team=TEAM.map(function(m){var p=r[2].filter(function(x){return m[2].test(x.full_name)&&x.full_name.split(' ')[0]===m[0].split(' ')[0]})[0];return [m[0],m[1],p&&p.photo_path]});
    var now=JSON.stringify([list,team]);
    $('#live').className='live';$('#live span').textContent='مباشر من الخطط الذكية • آخر تحديث '+new Date().toLocaleTimeString('ar-SA-u-nu-latn',{hour:'numeric',minute:'2-digit'});
    if(now!==sig){sig=now;mount(build(list,team))}
  }).catch(function(e){
    console.error(e);$('#live').className='live bad';$('#live span').textContent='تعذّر التحديث، تُعرض آخر نسخة';
    if(!S.length){$('#slides .wait').textContent='تعذّر الاتصال بقاعدة البيانات، نعيد المحاولة تلقائيًا…';setTimeout(load,10000)}
  });
}
function fit(){var s=Math.min(innerWidth/1920,innerHeight/1080);$('#stage').style.transform='translate(-50%,-50%) scale('+s+')'}
function toggle(){playing=!playing;$('#bPlay').textContent=playing?'❚❚':'▶';if(S.length)paint()}
$('#bNext').onclick=function(){go(cur+1)};$('#bPrev').onclick=function(){go(cur-1)};$('#bPlay').onclick=toggle;
$('#bFs').onclick=function(){var d=document;try{d.fullscreenElement?d.exitFullscreen():d.documentElement.requestFullscreen()}catch(_){}};
$('#dots').onclick=function(e){var i=[].indexOf.call(this.children,e.target);if(i>=0)go(i)};
addEventListener('keydown',function(e){if(e.key==='ArrowLeft'||e.key==='PageDown')go(cur+1);else if(e.key==='ArrowRight'||e.key==='PageUp')go(cur-1);else if(e.key===' '){e.preventDefault();toggle()}});
var tx=null;addEventListener('touchstart',function(e){tx=e.touches[0].clientX},{passive:true});
addEventListener('touchend',function(e){if(tx==null)return;var d=e.changedTouches[0].clientX-tx;if(Math.abs(d)>50)go(cur+(d>0?1:-1));tx=null},{passive:true});
addEventListener('resize',fit);fit();
var m=/^#s(\d+)$/.exec(location.hash);cur=m?+m[1]-1:0;
var first=cur;load().then(function(){if(S.length&&first)go(first)});
setInterval(load,REFRESH);
/* خيوط متحركة خفيفة */
var cv=$('#net'),g=cv.getContext('2d'),N=[];for(var i=0;i<46;i++)N.push([Math.random()*1920,Math.random()*1080,(Math.random()-.5)*.35,(Math.random()-.5)*.35]);
if(!matchMedia('(prefers-reduced-motion:reduce)').matches)(function draw(){g.clearRect(0,0,1920,1080);g.fillStyle='rgba(230,207,143,.45)';
  N.forEach(function(a,i){a[0]=(a[0]+a[2]+1920)%1920;a[1]=(a[1]+a[3]+1080)%1080;g.beginPath();g.arc(a[0],a[1],2.4,0,7);g.fill();for(var j=i+1;j<N.length;j++){var b=N[j],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(d<190){g.strokeStyle='rgba(230,207,143,'+(.16*(1-d/190))+')';g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}}});
  requestAnimationFrame(draw)})();
})();
