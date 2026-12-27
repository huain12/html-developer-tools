/* TagScope tools — pure functions + DOM wiring. Exported for Node tests. */
(function(global){
"use strict";
function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
/* ---------- 1. Comment generator ---------- */
function sanitizeComment(text){
  // "--" inside an HTML comment is invalid; also strip trailing "-"
  return String(text||"").replace(/--+/g,"-").replace(/-+$/,"").trim();
}
function wrapText(text,width){
  var words=String(text).split(/\s+/).filter(Boolean),lines=[],cur="";
  words.forEach(function(w){
    if(cur && (cur+" "+w).length>width){lines.push(cur);cur=w;}
    else cur=cur?cur+" "+w:w;
  });
  if(cur)lines.push(cur);
  return lines.length?lines:[""];
}
function generateComment(opts){
  opts=opts||{};
  var text=sanitizeComment(opts.text||"Your comment here");
  var style=opts.style||"single";
  var width=Math.max(20,Math.min(120,parseInt(opts.width,10)||60));
  var ch=(opts.separatorChar||"=").slice(0,1)||"=";
  var author=sanitizeComment(opts.author||"");
  var date=opts.includeDate?new Date().toISOString().slice(0,10):"";
  var meta=[author?("Author: "+author):"",date?("Date: "+date):""].filter(Boolean);
  var out="";
  if(style==="single"){
    var one=text.replace(/\s*\n\s*/g," ");
    out="<!-- "+one+(meta.length?" | "+meta.join(" | "):"")+" -->";
  }else if(style==="multi"){
    var lines=[];
    text.split(/\n/).forEach(function(p){wrapText(p,width-6).forEach(function(l){lines.push(l);});});
    meta.forEach(function(m){lines.push(m);});
    out="<!--\n"+lines.map(function(l){return "  "+l;}).join("\n")+"\n-->";
  }else if(style==="section"){
    var bar=ch.repeat(width);
    var title=text.replace(/\s*\n\s*/g," ").toUpperCase();
    out="<!-- "+bar+" -->\n<!-- "+title+" -->\n<!-- "+bar+" -->";
    if(meta.length)out+="\n<!-- "+meta.join(" | ")+" -->";
  }else if(style==="banner"){
    var bar2=ch.repeat(width);
    var inner=wrapText(text.replace(/\s*\n\s*/g," "),width-4);
    var pad=function(s){var total=width-2-s.length;var l=Math.floor(total/2);return ch+" ".repeat(Math.max(0,l))+s+" ".repeat(Math.max(0,total-l))+ch;};
    out="<!--\n"+bar2+"\n"+inner.map(pad).join("\n")+"\n"+bar2+"\n-->";
  }else if(style==="todo"){
    out="<!-- TODO: "+text.replace(/\s*\n\s*/g," ")+(meta.length?" ("+meta.join(", ")+")":"")+" -->";
  }else if(style==="template"){
    var tpl=opts.template||"header";
    if(tpl==="header")out="<!--\n  ============================================\n  "+text.replace(/\s*\n\s*/g," ")+"\n  ============================================\n"+(meta.length?meta.map(function(m){return "  "+m;}).join("\n")+"\n":"")+"-->";
    else if(tpl==="footer")out="<!-- /"+text.replace(/\s*\n\s*/g," ")+" -->";
    else if(tpl==="license")out="<!--\n  "+text.replace(/\n/g,"\n  ")+"\n  Licensed under the MIT License.\n-->";
    else out="<!-- "+text.replace(/\s*\n\s*/g," ")+" -->";
  }
  var snippet=String(opts.snippet||"").trim();
  if(snippet){
    var pos=opts.position||"above";
    if(pos==="above")out=out+"\n"+snippet;
    else if(pos==="below")out=snippet+"\n"+out;
    else if(pos==="wrap")out=out+"\n"+snippet+"\n<!-- /"+sanitizeComment(text.split(/\n/)[0]).slice(0,40)+" -->";
  }
  return out;
}
/* ---------- 2. Code statistics ---------- */
var VOID_TAGS={area:1,base:1,br:1,col:1,embed:1,hr:1,img:1,input:1,link:1,meta:1,param:1,source:1,track:1,wbr:1};
function analyzeHTML(code){
  code=String(code||"");
  var bytes=new TextEncoder().encode(code).length;
  var noComments=code.replace(/<!--[\s\S]*?-->/g,"");
  var comments=(code.match(/<!--[\s\S]*?-->/g)||[]).length;
  var tagRe=/<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^<>]*?)?)(\/?)>/g;
  var m,opening=0,closing=0,selfClosing=0,voidCount=0,attributes=0;
  var tagCounts={},ids=[],classes=[];
  var inlineStyleAttrs=0,eventHandlers=0;
  while((m=tagRe.exec(noComments))!==null){
    var full=m[0],name=m[1].toLowerCase(),attrs=m[2]||"",slash=m[3]==="/";
    var isClosing=full.charAt(1)==="/";
    if(isClosing){closing++;continue;}
    opening++;
    tagCounts[name]=(tagCounts[name]||0)+1;
    if(slash)selfClosing++;
    if(VOID_TAGS[name])voidCount++;
    var attrRe=/([a-zA-Z_:][a-zA-Z0-9_:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g,am;
    while((am=attrRe.exec(attrs))!==null){
      if(!am[1])continue;
      attributes++;
      var an=am[1].toLowerCase(),av=am[2]!=null?am[2]:(am[3]!=null?am[3]:(am[4]!=null?am[4]:""));
      if(an==="id"&&av)ids.push(av);
      if(an==="class"&&av)av.split(/\s+/).filter(Boolean).forEach(function(c){classes.push(c);});
      if(an==="style")inlineStyleAttrs++;
      if(/^on/.test(an))eventHandlers++;
    }
  }
  var styleBlocks=noComments.match(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi)||[];
  var scriptBlocks=noComments.match(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi)||[];
  var inlineScripts=scriptBlocks.filter(function(b){return !/<script\b[^>]*\bsrc\s*=/i.test(b);});
  var externalScripts=scriptBlocks.length-inlineScripts.length;
  var cssBytes=styleBlocks.reduce(function(a,b){return a+new TextEncoder().encode(b.replace(/<\/?style\b[^>]*>/gi,"")).length;},0);
  var jsBytes=inlineScripts.reduce(function(a,b){return a+new TextEncoder().encode(b.replace(/<\/?script\b[^>]*>/gi,"")).length;},0);
  var textOnly=noComments.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi," ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi," ")
    .replace(/<[^>]+>/g," ").replace(/&[a-z#0-9]+;/gi," ").replace(/\s+/g," ").trim();
  var words=textOnly?textOnly.split(/\s+/).length:0;
  var uniqueTags=Object.keys(tagCounts).sort(function(a,b){return tagCounts[b]-tagCounts[a];});
  var dupIds=ids.filter(function(v,i){return ids.indexOf(v)!==i;});
  return{
    characters:code.length,bytes:bytes,kilobytes:+(bytes/1024).toFixed(2),
    lines:code?code.split(/\n/).length:0,
    totalTags:opening+closing,openingTags:opening,closingTags:closing,
    selfClosingTags:selfClosing,voidTags:voidCount,uniqueTagTypes:uniqueTags.length,
    attributes:attributes,ids:ids.length,uniqueIds:new Set(ids).size,duplicateIds:[...new Set(dupIds)],
    classes:classes.length,uniqueClasses:new Set(classes).size,
    comments:comments,words:words,textCharacters:textOnly.length,
    styleBlocks:styleBlocks.length,inlineCssBytes:cssBytes,inlineStyleAttributes:inlineStyleAttrs,
    scriptBlocks:scriptBlocks.length,inlineScripts:inlineScripts.length,externalScripts:externalScripts,
    inlineJsBytes:jsBytes,eventHandlers:eventHandlers,
    topTags:uniqueTags.slice(0,10).map(function(t){return{tag:t,count:tagCounts[t]};}),
    tagCounts:tagCounts,
    balanceNote:(opening-voidCount-selfClosing)===closing?"Opening and closing tags balance (void/self-closing excluded).":
      "Tag counts do not balance: "+(opening-voidCount-selfClosing)+" non-void opening vs "+closing+" closing — check for unclosed or stray tags (optional-close tags like <p>/<li> can cause this legitimately)."
  };
}
function statsReport(s){
  var lines=["HTML Code Statistics Report","Generated: "+new Date().toISOString(),"",
  "Characters: "+s.characters,"Size: "+s.bytes+" bytes ("+s.kilobytes+" KB)","Lines: "+s.lines,
  "Total tags: "+s.totalTags+" (opening "+s.openingTags+", closing "+s.closingTags+", void "+s.voidTags+", self-closing "+s.selfClosingTags+")",
  "Unique tag types: "+s.uniqueTagTypes,"Attributes: "+s.attributes,
  "IDs: "+s.ids+" ("+s.uniqueIds+" unique)"+(s.duplicateIds.length?" — duplicates: "+s.duplicateIds.join(", "):""),
  "Classes: "+s.classes+" ("+s.uniqueClasses+" unique)","Comments: "+s.comments,
  "Visible words: "+s.words,"Visible text characters: "+s.textCharacters,
  "Style blocks: "+s.styleBlocks+" ("+s.inlineCssBytes+" bytes inline CSS), style attributes: "+s.inlineStyleAttributes,
  "Script blocks: "+s.scriptBlocks+" (inline "+s.inlineScripts+", external "+s.externalScripts+", "+s.inlineJsBytes+" bytes inline JS)",
  "Inline event handlers: "+s.eventHandlers,"","Top tags:"];
  s.topTags.forEach(function(t){lines.push("  <"+t.tag+"> × "+t.count);});
  lines.push("","Note: "+s.balanceNote);
  return lines.join("\n");
}
/* ---------- 3. CSS / JS extractor ---------- */
function extractAssets(code){
  code=String(code||"");
  var cssParts=[],jsParts=[],extCss=[],extJs=[];
  var cleaned=code.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi,function(_,inner){
    if(inner.trim())cssParts.push(inner.trim());return "";});
  cleaned=cleaned.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,function(_,attrs,inner){
    var src=/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    if(src){extJs.push(src[1]||src[2]||src[3]);}
    else if(inner.trim())jsParts.push(inner.trim());
    return "";});
  cleaned=cleaned.replace(/<link\b[^>]*>/gi,function(tag){
    if(/rel\s*=\s*["'][^"']*stylesheet/i.test(tag)){
      var href=/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
      if(href){extCss.push(href[1]||href[2]||href[3]);return "";}
    }
    return tag;});
  cleaned=cleaned.replace(/\n{3,}/g,"\n\n").trim();
  var css=cssParts.join("\n\n"),js=jsParts.join("\n\n");
  return{
    html:cleaned,css:css,js:js,externalCss:extCss,externalJs:extJs,
    stats:{styleBlocks:cssParts.length,scriptBlocks:jsParts.length,
      externalCssCount:extCss.length,externalJsCount:extJs.length,
      cssBytes:new TextEncoder().encode(css).length,jsBytes:new TextEncoder().encode(js).length,
      htmlBytes:new TextEncoder().encode(cleaned).length}
  };
}
/* Minimal ZIP (store, no compression) with CRC32 */
var CRC_TABLE=null;
function crc32(bytes){
  if(!CRC_TABLE){CRC_TABLE=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRC_TABLE[n]=c>>>0;}}
  var crc=0xFFFFFFFF;
  for(var i=0;i<bytes.length;i++)crc=CRC_TABLE[(crc^bytes[i])&0xFF]^(crc>>>8);
  return (crc^0xFFFFFFFF)>>>0;
}
function makeZip(files){ // files: [{name, content(string)}] -> Uint8Array
  var enc=new TextEncoder(),chunks=[],central=[],offset=0;
  function u16(v){return new Uint8Array([v&255,(v>>8)&255]);}
  function u32(v){return new Uint8Array([v&255,(v>>8)&255,(v>>16)&255,(v>>24)&255]);}
  function push(b){chunks.push(b);offset+=b.length;}
  files.forEach(function(f){
    var name=enc.encode(f.name),data=enc.encode(f.content),crc=crc32(data),start=offset;
    push(u32(0x04034b50));push(u16(20));push(u16(0x0800));push(u16(0));push(u16(0));push(u16(0x21));
    push(u32(crc));push(u32(data.length));push(u32(data.length));push(u16(name.length));push(u16(0));
    push(name);push(data);
    var c=[];function cp(b){c.push(b);}
    cp(u32(0x02014b50));cp(u16(20));cp(u16(20));cp(u16(0x0800));cp(u16(0));cp(u16(0));cp(u16(0x21));
    cp(u32(crc));cp(u32(data.length));cp(u32(data.length));cp(u16(name.length));
    cp(u16(0));cp(u16(0));cp(u16(0));cp(u16(0));cp(u32(0));cp(u32(start));cp(name);
    central.push(c);
  });
  var centralStart=offset;
  central.forEach(function(c){c.forEach(push);});
  var centralSize=offset-centralStart;
  push(u32(0x06054b50));push(u16(0));push(u16(0));push(u16(files.length));push(u16(files.length));
  push(u32(centralSize));push(u32(centralStart));push(u16(0));
  var total=chunks.reduce(function(a,b){return a+b.length;},0),out=new Uint8Array(total),p=0;
  chunks.forEach(function(b){out.set(b,p);p+=b.length;});
  return out;
}
var api={esc:esc,generateComment:generateComment,sanitizeComment:sanitizeComment,analyzeHTML:analyzeHTML,
  statsReport:statsReport,extractAssets:extractAssets,makeZip:makeZip,crc32:crc32};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
global.TagScopeTools=api;
/* ---------- DOM wiring ---------- */
if(typeof document==="undefined")return;
function $(id){return document.getElementById(id);}
function toast(msg){var t=$("toast");if(!t)return;t.textContent=msg;t.classList.add("show");setTimeout(function(){t.classList.remove("show");},2200);}
function copyText(text){
  if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(text).then(function(){toast("Copied to clipboard");});
  var ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);ta.select();
  try{document.execCommand("copy");toast("Copied to clipboard");}catch(e){toast("Copy failed — select and copy manually");}
  ta.remove();return Promise.resolve();
}
function download(name,content,type){
  var blob=content instanceof Blob?content:new Blob([content],{type:type||"text/plain;charset=utf-8"});
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},400);
  toast("Downloaded "+name);
}
document.addEventListener("DOMContentLoaded",function(){
  /* Comment tool */
  if($("c-text")){
    var upd=function(){
      var out=generateComment({text:$("c-text").value,style:$("c-style").value,template:$("c-template").value,
        width:$("c-width").value,separatorChar:$("c-sep").value,author:$("c-author").value,
        includeDate:$("c-date").checked,snippet:$("c-snippet").value,position:$("c-position").value});
      $("c-output").value=out;
      $("c-preview").textContent=out;
      $("c-width-val").textContent=$("c-width").value;
    };
    ["c-text","c-style","c-template","c-width","c-sep","c-author","c-date","c-snippet","c-position"].forEach(function(id){
      $(id).addEventListener("input",upd);$(id).addEventListener("change",upd);});
    $("c-copy").addEventListener("click",function(){copyText($("c-output").value);});
    $("c-download").addEventListener("click",function(){download("html-comment.html",$("c-output").value,"text/html");});
    $("c-reset").addEventListener("click",function(){$("c-text").value="Header section starts here";$("c-snippet").value="";upd();});
    upd();
  }
  /* Stats tool */
  if($("s-input")){
    var last=null;
    var render=function(){
      last=analyzeHTML($("s-input").value);
      var cards=[["Total tags",last.totalTags],["Opening",last.openingTags],["Closing",last.closingTags],
        ["Unique tags",last.uniqueTagTypes],["Attributes",last.attributes],["IDs",last.ids],
        ["Classes",last.classes],["Words",last.words],["Characters",last.characters],
        ["Size",last.bytes+" B"],["Lines",last.lines],["Comments",last.comments],
        ["Style blocks",last.styleBlocks],["Inline CSS",last.inlineCssBytes+" B"],
        ["Scripts",last.scriptBlocks],["Inline JS",last.inlineJsBytes+" B"]];
      $("s-cards").innerHTML=cards.map(function(c){return '<div class="stat-card"><strong>'+c[1]+'</strong><span>'+c[0]+"</span></div>";}).join("");
      $("s-top").innerHTML=last.topTags.map(function(t){return "<li><code>&lt;"+esc(t.tag)+"&gt;</code> × "+t.count+"</li>";}).join("")||"<li>No tags found</li>";
      $("s-note").textContent=last.balanceNote+(last.duplicateIds.length?" Duplicate IDs: "+last.duplicateIds.join(", ")+".":"");
      $("s-report").value=statsReport(last);
    };
    $("s-input").addEventListener("input",render);
    $("s-sample").addEventListener("click",function(){$("s-input").value='<!DOCTYPE html>\n<html lang="en">\n<head><title>Demo</title><style>body{color:#111}</style></head>\n<body><header id="top" class="hero main"><h1 class="title">Hello world</h1></header>\n<p class="intro">Some sample text here.</p><img src="x.png" alt="Demo">\n<script>console.log("hi");<\/script></body></html>';render();});
    $("s-clear").addEventListener("click",function(){$("s-input").value="";render();});
    $("s-copy").addEventListener("click",function(){copyText($("s-report").value);});
    $("s-download").addEventListener("click",function(){download("html-statistics-report.txt",$("s-report").value);});
    $("s-json").addEventListener("click",function(){download("html-statistics.json",JSON.stringify(last,null,2),"application/json");});
    render();
  }
  /* Extractor tool */
  if($("x-input")){
    var res=null;
    var renderX=function(){
      res=extractAssets($("x-input").value);
      $("x-html").value=res.html;$("x-css").value=res.css;$("x-js").value=res.js;
      $("x-ext").value=(res.externalCss.map(function(u){return "CSS: "+u;}).concat(res.externalJs.map(function(u){return "JS: "+u;}))).join("\n")||"No external CSS/JS references found.";
      var s=res.stats;
      $("x-stats").textContent=s.styleBlocks+" style block(s) · "+s.scriptBlocks+" inline script(s) · "+
        s.externalCssCount+" external CSS · "+s.externalJsCount+" external JS · CSS "+s.cssBytes+" B · JS "+s.jsBytes+" B · cleaned HTML "+s.htmlBytes+" B";
      $("x-empty-css").style.display=res.css?"none":"block";
      $("x-empty-js").style.display=res.js?"none":"block";
    };
    $("x-input").addEventListener("input",renderX);
    $("x-sample").addEventListener("click",function(){$("x-input").value='<!DOCTYPE html>\n<html><head><title>Demo</title>\n<link rel="stylesheet" href="https://example.com/site.css">\n<style>body{margin:0}.hero{color:teal}</style></head>\n<body><h1 class="hero">Hello</h1>\n<script src="https://example.com/app.js"><\/script>\n<script>document.querySelector("h1").textContent="Hi";<\/script>\n</body></html>';renderX();});
    $("x-clear").addEventListener("click",function(){$("x-input").value="";renderX();});
    [["x-copy-html","x-html"],["x-copy-css","x-css"],["x-copy-js","x-js"],["x-copy-ext","x-ext"]].forEach(function(p){
      $(p[0]).addEventListener("click",function(){copyText($(p[1]).value);});});
    $("x-dl-html").addEventListener("click",function(){download("index.html",res.html,"text/html");});
    $("x-dl-css").addEventListener("click",function(){download("styles.css",res.css,"text/css");});
    $("x-dl-js").addEventListener("click",function(){download("script.js",res.js,"text/javascript");});
    $("x-dl-zip").addEventListener("click",function(){
      var zip=makeZip([{name:"index.html",content:res.html},{name:"styles.css",content:res.css||"/* No embedded CSS found */"},
        {name:"script.js",content:res.js||"// No embedded JavaScript found"},
        {name:"external-references.txt",content:$("x-ext").value}]);
      download("extracted-website.zip",new Blob([zip],{type:"application/zip"}));});
    renderX();
  }
});
})(typeof window!=="undefined"?window:globalThis);
