const randomID=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
const utf8=new TextEncoder()
const decodeText=new TextDecoder()
const hexBytes=hex=>Uint8Array.from(hex.match(/../g),pair=>parseInt(pair,16))
const asKey=hex=>crypto.subtle.importKey('raw',hexBytes(hex),'AES-GCM',false,['encrypt','decrypt'])

// Only the hashed room name reaches the brokers. The full invitation stays in the QR fragment.
async function channel(secret,screen,receive,onReady){
 const key=await asKey(secret)
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',hexBytes(secret)))
 const prefix='mayplu/v3/'+Array.from(hash.slice(0,16),n=>n.toString(16).padStart(2,'0')).join('')+'/'
 const incoming=prefix+(screen?'control':'state'),outgoing=prefix+(screen?'state':'control')
 const recent=new Set()
 const client=PluMQTT.createClient({
  onConnect:()=>onReady(),
  async onMessage(topic,raw){
   if(topic!==incoming||raw.length>2048||recent.has(raw))return
   try{
    const data=Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
    const content=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12),additionalData:utf8.encode(topic)},key,data.slice(12))
    if(recent.has(raw))return
    recent.add(raw)
    if(recent.size>160)recent.delete(recent.values().next().value)
    receive(JSON.parse(decodeText.decode(content)))
   }catch(e){return}
  }
 })
 client.subscribe(incoming)
 client.connect()
 window.addEventListener('pagehide',e=>{if(!e.persisted)client.close()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){client.reconnectNow();onReady()}})
 return async payload=>{
  if(!client.isConnected())return
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(outgoing)},key,utf8.encode(JSON.stringify(payload)))
  if(client.isConnected())client.publish(outgoing,btoa(String.fromCharCode(...iv,...new Uint8Array(data))))
 }
}
