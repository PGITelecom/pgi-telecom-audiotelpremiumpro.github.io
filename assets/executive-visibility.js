// Staff cockpit only. Source periods are independent of telecom date filters.
const spec=[['ga4','Google Analytics','Audience et parcours','https://analytics.google.com/analytics/web/#/a409520461p556033345/reports/intelligenthome'],['robots','Robots · Vercel','Exploration et intelligences artificielles','https://vercel.com/pgi-telecom/pgi-telecom-audiotelpremiumpro-github-io/observability'],['gsc','Google Search Console','Référencement naturel et indexation','https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Aaudiotel-premium-pro.com'],['vercel','Vercel','Crédit et consommation technique','https://vercel.com/pgi-telecom/~/usage']];
const fmt=v=>typeof v==='number'&&Number.isFinite(v)?new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(v):'N/D';
const usd=v=>typeof v==='number'&&Number.isFinite(v)?new Intl.NumberFormat('fr-FR',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol'}).format(v):'N/D';
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split('-').reverse().join('/'):'N/D';
const time=v=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'}).format(new Date(v)):'N/D';
const labels={'chatgpt-user':'ChatGPT (accès utilisateur)','stripe-webhooks':'Stripe (service automatique)',facebookexternalhit:'Meta (aperçu de lien)',yandexbot:'Yandex',bingbot:'Bing',amazonbot:'Amazonbot',gptbot:'GPTBot (OpenAI)','oai-searchbot':'OAI SearchBot (OpenAI)',googlebot:'Googlebot','claude-searchbot':'Claude SearchBot',claudebot:'ClaudeBot',perplexitybot:'PerplexityBot'};
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;}
function metricGrid(rows){const w=el('dl',null,'pgi-vis-grid');for(const [k,v] of rows){const item=el('div');item.append(el('dt',k),el('dd',v));w.append(item);}return w;}
function subtitle(v){return el('p',v,'pgi-vis-period');}
function queryTable(v){
 const section=el('section',null,'pgi-vis-queries');section.append(el('h4','Recherches effectuées sur Google'));
 if(!Array.isArray(v.queries)){section.append(subtitle('Requêtes non disponibles dans ce relevé.'));return section;}
 if(!v.queries.length){section.append(subtitle('Aucune requête affichable pour cette période.'));return section;}
 section.append(subtitle(fmt(v.queries.length)+' requête(s) affichée(s) sur '+fmt(v.query_total)+' recensée(s) par Google. Clics en priorité, puis impressions.'));
 const table=el('table');table.setAttribute('aria-label','Requêtes Google, clics et impressions');
 const head=el('thead'),tr=el('tr');for(const label of ['Requête','Clics','Impressions']){const th=el('th',label);th.scope='col';tr.append(th);}head.append(tr);table.append(head);
 const body=el('tbody');for(const q of v.queries){const row=el('tr');const name=el('th',q.query);name.scope='row';row.append(name,el('td',fmt(q.clicks),q.clicks?'pgi-vis-clicked':''),el('td',fmt(q.impressions)));body.append(row);}table.append(body);section.append(table,subtitle('Google masque certaines requêtes : les totaux de cette liste peuvent être inférieurs aux totaux du site.'));return section;
}
function aiReport(o){
 const box=el('div',null,'pgi-vis-ai'),v=o?.data;
 if(!v){box.append(subtitle('IA générative Google · Aucun relevé vérifié disponible.'));return box;}
 const details=el('details',null,'pgi-vis-history');
 details.append(el('summary','IA générative Google : '+(v.impressions?'Présence confirmée':'Aucune impression relevée')+' · '+fmt(v.impressions)+' impr. · '+fmt(v.clicks)+' clic(s)'));
 details.append(subtitle('CTR : '+fmt(v.ctr)+' %. Requêtes et positions non fournies dans ce rapport Google.'));
 for(const [key,label,field] of [['countries','Pays','name'],['pages','Pages','path'],['devices','Appareils','name']]){
  if(!Array.isArray(v[key]))continue;
  details.append(el('strong',label+' ('+fmt(v[key].length)+')'));
  for(const r of v[key])details.append(el('p',r[field]+' · '+fmt(r.impressions)+' impr. · '+fmt(r.clicks)+' clic(s)'));
 }
 box.append(details,subtitle('Google Search Console · IA générative (texte Web) · '+day(v.from)+' au '+day(v.to)+' · Relevé '+time(o.observed_at)+(o.stale?' · À actualiser':'')));
 return box;
}
function sectionContent(key,o,ai){const box=el('div',null,'pgi-vis-body');const v=o?.data;if(!v){box.append(subtitle('Aucun relevé vérifié disponible.'));if(key==='gsc')box.append(aiReport(ai));return box;}
 box.append(subtitle('Relevé le '+time(o.observed_at)+(o.stale?' · À actualiser':'')+' (heure de Paris)'));
 if(key==='ga4'){
  box.append(subtitle('Aujourd’hui · '+day(v.today_date)),metricGrid([['Utilisateurs actifs',fmt(v.today.active)],['Pages vues',fmt(v.today.views)],['Événements',fmt(v.today.events)],['Événements clés',fmt(v.today.key_events)]]),subtitle('30 dernières minutes à l’heure du relevé : '+fmt(v.realtime_30min)+' utilisateur(s) actif(s).'),subtitle('7 derniers jours terminés · '+day(v.week_from)+' au '+day(v.week_to)),metricGrid([['Utilisateurs actifs',fmt(v.week.active)],['Pages vues',fmt(v.week.views)]]),subtitle('Données GA4 collectées selon le consentement, susceptibles de mise à jour.'));
 }else if(key==='robots'){
  box.append(subtitle('Du '+time(v.from)+' au '+time(v.to)),metricGrid([['Requêtes automatisées vérifiées',fmt(v.verified_requests)],['Requêtes sans robot identifié',fmt(v.unclassified_requests)]]));
  const list=el('dl',null,'pgi-vis-list');for(const b of v.bots){const item=el('div');const name=el('dt',labels[b.name]||b.name),dd=el('dd',fmt(b.requests));const hits=v.passages?.filter(p=>p.name===b.name);if(hits?.length){const history=el('details',null,'pgi-vis-history');const slot=p=>time(p.from)+' – '+time(new Date(Date.parse(p.from)+300000).toISOString()).split(' ').at(-1);history.append(el('summary',slot(hits[0])));for(const p of hits)history.append(el('p',slot(p)+' · '+fmt(p.requests)+' req.'));dd.append(history);}item.append(name,dd);list.append(item);}box.append(list,subtitle(v.passages?'Dernier passage et historique par créneau réel de 5 min, heure de Paris.':'Horaires non disponibles dans ce relevé.'),subtitle('Requêtes du projet Vercel, et non visiteurs uniques. Les accès utilisateurs IA et services automatiques sont distingués des robots d’indexation.'));
 }else if(key==='gsc'){
  box.append(subtitle('Recherche Web · '+day(v.from)+' au '+day(v.to)),metricGrid([['Clics',fmt(v.clicks)],['Impressions',fmt(v.impressions)],['CTR moyen',fmt(v.ctr)+' %'],['Position moyenne',fmt(v.position)]]));
  box.append(aiReport(ai),queryTable(v));
  if(v.index_date)box.append(subtitle('Indexation au '+day(v.index_date)),metricGrid([['Pages indexées',fmt(v.indexed)],['Pages non indexées',fmt(v.not_indexed)]]));
 }else if(key==='vercel'){
  box.append(subtitle('Cycle '+day(v.cycle_from)+' au '+day(v.cycle_to)+' (fin exclusive)'+(v.data_through?' · Données disponibles jusqu’au '+time(v.data_through):'')),metricGrid([['Crédit mensuel',usd(v.included_credit_usd)],['Usage valorisé',usd(v.usage_usd)],['Crédit restant estimé',usd(Math.max(0,v.included_credit_usd-v.usage_usd))],['Usage supplémentaire facturé',usd(v.billed_usage_usd)]]),metricGrid([['Mémoire',usd(v.costs.memory)],['Déploiements',usd(v.costs.build)],['Calcul CPU',usd(v.costs.cpu)],['Surveillance',usd(v.costs.observability)],['Autres usages',usd(v.costs.other)]]),subtitle('Le crédit IA Gateway est distinct. Les chiffres de facturation peuvent être consolidés avec retard.'));
 }return box;
}
export function clearWebsiteVisibility(root){root?.querySelector('#pgi-website-visibility')?.remove();}
export function renderWebsiteVisibility(root,observations){
 if(!root)return;
 let panel=root.querySelector('#pgi-website-visibility');
 if(!panel){
  if(!document.getElementById('pgi-website-visibility-css')){const css=el('link');css.id='pgi-website-visibility-css';css.rel='stylesheet';const path=new URL('./executive-visibility.css',import.meta.url);path.search=new URL(import.meta.url).search;css.href=path.href;document.head.append(css);}
  panel=el('section',null,'pgi-vis');panel.id='pgi-website-visibility';panel.setAttribute('aria-label','Audience et visibilité du site');panel.append(el('h3','Audience et visibilité du site'),subtitle('Audiotel Premium Pro · Relevés périodiques vérifiés, indépendants du filtre télécom.'));
  for(const [key,title,desc,url] of spec){const d=el('details',null,'pgi-vis-details pgi-vis-'+key);d.dataset.source=key;const s=el('summary');const titleGroup=el('span');titleGroup.append(el('strong',title),el('small',desc));s.append(titleGroup,el('span','N/D','pgi-vis-status'));const link=el('a','Ouvrir la source officielle','pgi-vis-link');link.href=url;link.target='_blank';link.rel='noopener noreferrer';d.append(s,el('div',null,'pgi-vis-content'),link);panel.append(d);}
  root.querySelector('.pgi-exec-links')?.before(panel);if(!panel.isConnected)root.append(panel);
 }
 for(const [key] of spec){const d=panel.querySelector('[data-source="'+key+'"]'),o=observations?.[key],ai=key==='gsc'?observations?.gsc_ai:null,stamp=(o?o.observed_at+'|'+o.stale:'none')+(ai?'|'+ai.observed_at+'|'+ai.stale:'');if(d.dataset.version===stamp)continue;d.dataset.version=stamp;d.querySelector('.pgi-vis-status').textContent=o?(o.stale?'À actualiser':'Relevé vérifié'):'N/D';d.querySelector('.pgi-vis-content').replaceChildren(sectionContent(key,o,ai));}
}
