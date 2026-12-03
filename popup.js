const tabSelect=document.querySelector("#tabSelect");
const frameInfo=document.querySelector("#frameInfo");
const statusEl=document.querySelector("#status");
const button=document.querySelector("#download");
let tabs=[];
async function loadTabs(){
  tabs=(await chrome.tabs.query({})).filter(t=>t.id!=null && /^https?:/.test(t.url||""));
  tabSelect.replaceChildren(...tabs.map(t=>{const o=document.createElement("option");o.value=t.id;o.textContent=(t.title||t.url||"Tab").slice(0,70);return o;}));
  const active=tabs.find(t=>t.active);if(active)tabSelect.value=String(active.id);
  await inspectFrames();
}
async function inspectFrames(){
  const tab=tabs.find(t=>String(t.id)===tabSelect.value);if(!tab){frameInfo.textContent="No supported tab selected.";return;}
  try{
    const frames=await chrome.webNavigation?.getAllFrames?.({tabId:tab.id});
    const children=(frames||[]).filter(f=>f.frameId!==0);
    frameInfo.textContent=children.length?children.length+" iframe frame(s) detected. The nearest visible iframe is selected automatically.":"No iframe frame list available; the page will be checked when downloading.";
  }catch{frameInfo.textContent="Frame details will be checked when downloading.";}
}
tabSelect.addEventListener("change",inspectFrames);
document.querySelectorAll('input[name="target"]').forEach(x=>x.addEventListener("change",()=>{}));
async function getVisibleFrame(tabId){
  const results=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},func:()=>{
    const frames=[...document.querySelectorAll("iframe")].map((el,index)=>{
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      return {index,visible:r.width>8&&r.height>8&&s.display!=="none"&&s.visibility!=="hidden"&&Number(s.opacity)!==0,area:Math.max(0,r.width)*Math.max(0,r.height),src:el.src||""};
    }).filter(x=>x.visible).sort((a,b)=>b.area-a.area);
    return frames[0]?.index ?? -1;
  }});
  const index=results?.[0]?.result??-1;
  if(index<0)throw new Error("No visible iframe was found in the selected tab.");
  const found=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},func:(i)=>{
    const el=[...document.querySelectorAll("iframe")][i];
    return el?{src:el.src||"",title:el.title||""}:null;
  },args:[index]});
  const meta=found?.[0]?.result;
  const frames=await chrome.webNavigation.getAllFrames({tabId});
  const frame=frames.find(f=>f.frameId!==0 && meta && (f.url===meta.src || (meta.src.startsWith("blob:")&&f.url===meta.src)));
  if(!frame)throw new Error("The visible iframe could not be resolved. It may be sandboxed or cross-origin.");
  return frame.frameId;
}
async function capture(tabId,frameId){
  const [result]=await chrome.scripting.executeScript({target:{tabId,frameIds:[frameId]},func:async()=>{
    const doc=document;
    const html="<!doctype html>\n"+doc.documentElement.outerHTML;
    const base=doc.baseURI;
    const urls=new Set();
    doc.querySelectorAll('link[rel~="stylesheet"][href],script[src],link[rel~="preload"][href],link[rel~="modulepreload"][href]').forEach(el=>{try{urls.add(new URL(el.getAttribute("href")||el.getAttribute("src"),base).href)}catch{}});
    doc.querySelectorAll('a[href$=".json"],link[href$=".json"]').forEach(el=>{try{urls.add(new URL(el.href,base).href)}catch{}});
    performance.getEntriesByType("resource").forEach(e=>{if(/\.json(?:[?#]|$)/i.test(e.name))urls.add(e.name)});
    const assets=[];
    for(const url of [...urls].slice(0,250)){
      try{
        const response=await fetch(url,{credentials:"include"});
        if(!response.ok)continue;
        const blob=await response.blob();
        if(blob.size>15*1024*1024)continue;
        const bytes=new Uint8Array(await blob.arrayBuffer());
        let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
        const path=new URL(url).pathname.split("/").filter(Boolean).pop()||"asset";
        const safe=path.replace(/[^a-z0-9._-]/gi,"_");
        assets.push({url,name:safe,data:btoa(binary),type:blob.type});
      }catch{}
    }
    return {html,title:doc.title||"page",url:location.href,assets};
  }});
  if(!result?.result)throw new Error("Could not read the selected document.");
  return result.result;
}
function dataUrl(text,type="text/html;charset=utf-8"){return "data:"+type+";base64,"+btoa(unescape(encodeURIComponent(text)));}
async function downloadFile(url,filename){
  await chrome.downloads.download({url,filename,conflictAction:"uniquify",saveAs:false});
}
button.addEventListener("click",async()=>{
  button.disabled=true;statusEl.textContent="Preparing capture…";
  try{
    const tabId=Number(tabSelect.value),tab=tabs.find(t=>t.id===tabId);
    if(!tab)throw new Error("Select a browser tab first.");
    const target=document.querySelector('input[name="target"]:checked').value;
    const frameId=target==="iframe"?await getVisibleFrame(tabId):0;
    const data=await capture(tabId,frameId);
    const folder="HTML Downloader/"+(new URL(data.url).hostname||"page")+"-"+Date.now();
    const htmlName=(data.title||"index").replace(/[^a-z0-9_-]/gi,"_").slice(0,60)||"index";
    await downloadFile(dataUrl(data.html),"HTML Downloader/"+(new URL(data.url).hostname||"page")+"-"+Date.now()+"/"+htmlName+".html");
    let count=0;
    for(const asset of data.assets){
      const ext=(asset.name.match(/\.[a-z0-9]{1,8}$/i)||[""])[0];
      const filename=folder+"/assets/"+(count+1).toString().padStart(3,"0")+"-"+asset.name;
      await downloadFile("data:"+(asset.type||"application/octet-stream")+";base64,"+asset.data,filename);count++;
    }
    statusEl.textContent="Saved HTML and "+count+" accessible asset(s).";
  }catch(error){statusEl.textContent=error.message||"Download failed.";}
  finally{button.disabled=false;}
});
loadTabs().catch(e=>{frameInfo.textContent=e.message;});