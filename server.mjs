import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {timingSafeEqual} from 'node:crypto';
const channel='tiqerstyler.live';
const pass=process.env.BATTLE_PASSWORD;
const mock=process.env.BATTLE_MOCK==='1';
if(!pass&&!mock) throw Error('BATTLE_PASSWORD muss gesetzt sein.');
const page=await readFile(new URL('./public/index.html',import.meta.url));
const clients=new Set(); let current=null, connecting=false, state={state:'connecting',text:'TikTok-Verbindung wird aufgebaut …'};
function emit(res,event,data){res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);}
function broadcast(event,data){for(const r of clients) emit(r,event,data);}
function status(s,text){state={state:s,text};broadcast('status',state);}
function command(data){const name=String(data.user?.uniqueId??data.uniqueId??'').trim().slice(0,40);const message=String(data.comment??'').trim().toLowerCase();if(name&&/^(?:!rot|!blau|[abcd])$/.test(message))broadcast('chat',{name,message});}
async function start(){if(connecting||current)return;connecting=true;status('connecting','TikTok-Verbindung wird aufgebaut …');let c;
try{if(mock){current={disconnect(){}};status('connected','TEST: simulierte Verbindung');setTimeout(()=>{if(clients.size)command({user:{uniqueId:'TestLisa'},comment:'!rot'});},300);return;}
const {TikTokLiveConnection,WebcastEvent,ControlEvent}=await import('tiktok-live-connector');
c=new TikTokLiveConnection(channel,{processInitialData:false,...(process.env.EULER_API_KEY?{signApiKey:process.env.EULER_API_KEY}:{})});current=c;c.on(WebcastEvent.CHAT,d=>{if(current===c)command(d);});c.on(ControlEvent.DISCONNECTED,()=>{if(current!==c)return;current=null;status('failed','TikTok-Verbindung beendet. Erneut verbinden.');});c.on(ControlEvent.ERROR,()=>{});await c.connect();if(current!==c||!clients.size){await c.disconnect();if(current===c)current=null;return;}status('connected','LIVE verbunden · @'+channel);
}catch(e){if(c)try{await c.disconnect();}catch{}if(current===c)current=null;status('failed','Verbindung nicht möglich. Ist dein TikTok-LIVE öffentlich und gestartet? Eventuell ist ein Anbieter-API-Schlüssel nötig.');console.error(e?.name??'Connect error');}finally{connecting=false;}}
function authorized(req){if(!pass&&mock)return true;const a=Buffer.from(req.headers.authorization??'');const b=Buffer.from('Basic '+Buffer.from('battle:'+pass).toString('base64'));return a.length===b.length&&timingSafeEqual(a,b);}
const server=http.createServer((req,res)=>{if(!authorized(req)){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Chat Battle", charset="UTF-8"','Cache-Control':'no-store'});return res.end('Anmeldung erforderlich');}if(req.method!=='GET'){res.writeHead(405);return res.end();}const path=new URL(req.url,'http://localhost').pathname;if(path==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(page);}if(path==='/events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no','Connection':'keep-alive'});res.flushHeaders();clients.add(res);if(current||connecting)emit(res,'status',state);else void start();const heartbeat=setInterval(()=>res.write(': heartbeat\n\n'),15000);res.on('close',()=>{clearInterval(heartbeat);clients.delete(res);if(!clients.size&&current){const c=current;current=null;Promise.resolve(c.disconnect()).catch(()=>{});}});return;}res.writeHead(404);res.end('Nicht gefunden');});server.listen(Number(process.env.PORT||3000),'0.0.0.0');
